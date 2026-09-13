# ai-reminder: mobile architecture plan

## Goal

Replace the web UI with a React Native (Expo) app. Move reminder execution off
Vercel's hourly cron poll and onto an event-driven pipeline: Supabase owns
scheduling state directly, `pg_cron` fires due reminders into trigger.dev,
and a single agentic task (query understanding + content generation) writes
the result, delivered as a native push notification via Expo.

## Target pipeline

```mermaid
flowchart TD
    subgraph create["1 · Create — plain DB insert, no LLM call"]
        direction TB
        A["Expo app<br/>types raw_input,<br/>picks schedule (date/time/repeat)"] -->|"client computes<br/>cron_expression"| B["Supabase DB<br/>reminder_schedules<br/>raw_input, cron_expression, next_run_at,<br/>title: raw_input, is_active"]
    end

    subgraph execute["2 · Execute — QU + generation, one agentic pass"]
        direction TB
        P["pg_cron (every 1 min)<br/>claim_and_dispatch_reminders()<br/>next_run_at &lt;= now() AND is_active<br/>AND status='idle', FOR UPDATE SKIP LOCKED"] -->|"pg_net POST<br/>tasks/run-reminder/trigger"| E["trigger.dev task<br/>runReminder"]
        E -->|"load raw_input +<br/>user_context (service role)"| B
        E -->|"agent: interpret raw_input<br/>+ generate content,<br/>one continuous flow"| F["Supabase DB<br/>reminder_history insert"]
        E -.->|"writes next_run_at forward,<br/>status back to 'idle'"| B
    end

    subgraph notify["3 · Notify"]
        direction TB
        F -->|"Postgres trigger<br/>+ pg_net POST"| G["Edge Function<br/>send-expo-push"]
        G --> H["Expo Push Service"]
        H --> I["Device notification"]
    end

    subgraph runnow["'Run now' (not yet built)"]
        direction TB
        K["Expo app<br/>'run now' on any reminder"] -->|"sync call, checks ownership"| L["tasks/run-reminder/trigger<br/>same task, doesn't touch<br/>next_run_at/status"]
    end

    create --> execute
    execute --> notify
```

Step by step:

1. **Create / update reminder** — user types natural language in the Expo
   app and picks a schedule (date + time + Daily/Weekly/Monthly/Yearly
   repeat) via native pickers. The client computes `cron_expression` and
   `next_run_at` itself (`buildCronExpression`/`computeNextRunAt` in
   `cron-utils.ts`) and does a plain authenticated
   `supabase.from('reminder_schedules').insert(...)` —
   `title` is just `raw_input` (truncated for display). **No LLM call
   happens at creation time at all** — see "Why QU moved into the agentic
   flow" below.
2. **Poll for due reminders** — `public.claim_and_dispatch_reminders()`
   (SQL function, `supabase/migrations/0003_pg_cron_dispatch.sql`) runs
   every minute via `cron.schedule(...)` and atomically claims due rows:
   ```sql
   update reminder_schedules
   set status = 'claimed'
   where id in (
     select id from reminder_schedules
     where next_run_at <= now() and is_active and status = 'idle'
     for update skip locked
   )
   returning id;
   ```
   `<=` (not `=`) means a delayed or missed tick still catches up next poll.
   `for update skip locked` stops two *simultaneous* polls claiming the same
   row. `status = 'idle'` in the filter is what stops a row already claimed
   by an earlier, still-in-flight run from being claimed *again* on a later
   tick — SKIP LOCKED alone doesn't cover that case, since the earlier
   claim's transaction already committed and released its lock.
3. **Hand off to trigger.dev** — for each claimed row, the same function
   uses `pg_net.http_post` to call trigger.dev's plain REST API (no SDK,
   avoids the documented Deno/SDK incompatibility since this is a raw HTTP
   call from Postgres):
   ```
   POST https://api.trigger.dev/api/v1/tasks/run-reminder/trigger
   Authorization: Bearer <trigger.dev secret key>
   body: { "payload": { "reminderId": "<uuid>" } }
   ```
   The secret key is read from Supabase Vault
   (`vault.decrypted_secrets`, name `trigger_dev_secret_key`) inside the
   function, never hardcoded in SQL.
4. **Execute** — `runReminder` (`trigger/runReminder.ts`, a plain task —
   trigger.dev is pure compute/worker, not scheduler) loads `raw_input` +
   `user_context` from Supabase (service role key, set as a trigger.dev env
   var), runs **one agentic pass that both interprets `raw_input` and
   generates the content** (no separate stored "parsed instruction" —
   see below), inserts a row into `reminder_history`, and writes back the
   next `next_run_at` (via `computeNextRunAt`, reusing the same
   `lib/cron-utils.ts` the original web app used) plus resets `status` to
   `'idle'`. The agent itself is built on **Google ADK**
   (`@google/adk`'s `LlmAgent` + `InMemoryRunner`, not a raw
   `@google/genai` `generateContent` call) specifically for real tool
   access — it's given the built-in `GOOGLE_SEARCH` tool, so a reminder
   like "give me today's news" can actually search instead of a plain
   single-shot call hallucinating plausible-sounding but fake current
   events. `lib/gemini.ts`/`@google/genai` remain in place for the old web
   dashboard's own separate flow — untouched, not part of this pipeline.
5. **Notify** — an `after insert` trigger on `reminder_history`
   (`supabase/migrations/0004_notify_push.sql`) uses `pg_net.http_post` to
   call the `send-expo-push` Edge Function (deployed with
   `--no-verify-jwt`, since the caller is a DB trigger with no user JWT to
   forward — it uses its own service role key for DB access instead). That
   function reads the user's Expo push token and posts to the
   [Expo Push API](https://docs.expo.dev/push-notifications/sending-notifications/).
   It atomically claims via `reminder_history.notified_at` first (webhook-
   style retries can't double-send) and clears `users.expo_push_token` on a
   `DeviceNotRegistered` response.
6. **Manual "run now"** (not yet built) — a small authenticated Edge
   Function, same auth pattern the old `parse-reminder` used, takes a
   `reminder_id`, checks ownership, and calls the exact same
   `tasks/run-reminder/trigger` endpoint the `pg_cron` job calls. Doesn't
   touch `next_run_at`/`status` — fully decoupled from the schedule, so it
   can't race the next scheduled claim.

**Vercel/Next.js drops out of this pipeline entirely.** It may still be kept
around for the existing web dashboard UI, but nothing in the mobile pipeline
depends on it.

### Why QU moved into the agentic flow (not a separate step)

Two earlier versions of this plan put "query understanding" (turning
`raw_input` into a structured `{title, prompt_template}`) in its own step —
first synchronous (an Edge Function called from the client before saving),
then async (a Database Webhook running it right after the row was
inserted). Both add a moving part for a step that `runReminder` can just do
inline: since nothing consumes the parsed result until the reminder
actually fires, there's no reason to precompute and store it. `runReminder`
now interprets `raw_input` fresh every time it runs, as the first part of
the same agentic pass that generates the content.

**Trade-off, deliberately accepted for now:** the agent redoes "what does
this mean" reasoning on every firing instead of once at creation — extra
tokens/latency per run for a recurring reminder. Worth revisiting if a
reminder fires often; explicitly deferred ("agent optimization is a later
problem") in favor of getting the pipeline working end to end first.

### Why not trigger.dev-as-scheduler (rejected)

Earlier version of this plan had the app call trigger.dev's dynamic schedule
API (`schedules.create/update/deactivate/del()`) directly, keyed by a
`trigger_dev_schedule_id` column, synced via a Next.js relay behind a
Database Webhook. That works, but it means two systems (Postgres row +
trigger.dev schedule registry) both hold "when does this fire," glued
together by webhook + relay + id bookkeeping — an extra distributed system
for something that's fundamentally just a timestamp. Keeping scheduling
state in Postgres only (this plan) removes that whole sync problem;
trigger.dev is used only for what it's actually good at — retries,
concurrency limits, and run observability on the *compute* step.

## Future hardening (not yet implemented)

- **Stuck-claim recovery** — if `runReminder` fails after claiming (status
  set to `'claimed'`) but before it finishes, the row currently stays
  `'claimed'` forever with nothing to un-stick it. Needs a timeout/reclaim
  rule (e.g. also reclaim rows `'claimed'` past some age) before this is
  production-safe.
- **Batch the per-tick fan-out to trigger.dev.** If a single `pg_cron` tick
  claims many due reminders, firing one `tasks/trigger` call per row risks
  bursting past Gemini's rate limit. Agreed direction: batch rather than
  fire N parallel single-reminder triggers. Needs a decision between
  trigger.dev's per-task concurrency limit (throttles execution, simplest,
  doesn't reduce Agent-call count), a real batch-trigger REST call if one
  exists (not confirmed — verify before committing), or having
  `runReminder` accept a batch of ids and loop internally.
- **Agent cost/latency optimization** — see "Why QU moved into the agentic
  flow" above; re-parsing `raw_input` on every firing is the accepted
  short-term cost.
- **`send-expo-push`'s `--no-verify-jwt` deploy** means anyone who
  discovers its URL can call it (no gateway-level auth at all — mitigated
  only by the URL being unguessable and the payload requiring a valid
  `historyId`). Fine for a personal-scale app; would want a shared-secret
  header check inside the function before this is more widely used.

## Schema changes (all applied via migrations 0001–0004)

- `users.expo_push_token text`.
- `reminder_schedules.status text` (`'idle' | 'claimed'`, `check` constraint
  not a native enum — see below).
- `reminder_schedules.prompt_template` — **dropped** (0002): no longer
  stored, `runReminder` works from `raw_input` directly every time.
- `reminder_history.notified_at timestamptz` — idempotency guard for
  `send-expo-push`.
- Partial index `reminder_schedules_due_idx on (next_run_at) where
  is_active` — keeps the per-minute claim query cheap as the table grows.
- `status`/`next_run_at` are **not client-writable** —
  `revoke update (status, next_run_at) on reminder_schedules from
  authenticated` (0001). RLS is row-level only, so this blocks the columns
  directly; only `pg_cron` (runs as `postgres`, bypasses grants) and
  `runReminder` (service role) can move them.
- `status` uses a `check (status in ('idle', 'claimed'))` constraint rather
  than a Postgres `enum` type — enums are painful to evolve (adding a value
  is a schema migration with quirks), and this column is still an open
  design surface (see "Stuck-claim recovery" above, which likely adds a
  third state).

## Migration phases

- **Phase 1 (done)** — Expo app scaffolded, auth + reminder CRUD screens
  built, old Vercel cron poll + `resend` email path removed entirely (the
  web app isn't a priority; nothing ran reminders in the gap, which was
  fine since Phase 2 replaces it).
- **Phase 2 (in progress)** — `pg_cron` claim function + `runReminder`
  trigger.dev task + `reminder_history` notify trigger are all written.
  Remaining: create the trigger.dev project, deploy the task, store the
  secret in Vault, run migrations 0002–0004, deploy `send-expo-push`.
- **Phase 3** — Expo push token capture already stubbed in the app; needs
  a real EAS `projectId` and on-device testing.
- **Phase 4** — decide fate of the remaining Next.js app (auth callback +
  `/api/reminders/*` CRUD, still used by the web dashboard) — likely trims
  further or retires outright once mobile is the primary client.

## Open decisions

1. **Multi-device push** — one `expo_push_token` per user, or a
   `push_tokens` table if a user can have multiple devices?
2. **Batching trigger.dev dispatch** — see "Future hardening" above.
3. **Stuck-claim timeout** — see "Future hardening" above.

Resolved: agent provider is Gemini via Google ADK (`LlmAgent` +
`GOOGLE_SEARCH`, not raw `@google/genai`) — gives `runReminder` real search
grounding instead of a single-shot call that would hallucinate on
current-info requests; "parse step location" is moot now that there's no
separate parse step.

## Status

- [x] Plan written (this file)
- [x] Expo app scaffolded in `mobile/`; auth, reminder list/create/history
      screens built
- [x] Old Vercel cron poll + `resend` email path removed
- [x] Native date/time/repeat picker in `create.tsx` (`@expo/ui` on
      native, plain `<input>` on web via `schedule-picker.web.tsx`)
- [x] `parse-reminder` Edge Function — **removed**; QU folded into
      `runReminder`
- [x] Migrations 0001–0004 written (push token/status/index/RLS lockdown,
      `prompt_template` drop, `pg_cron` dispatch function, notify trigger)
      — **need to be run against the Supabase project** (0001 already
      applied; 0002–0004 are new)
- [x] `trigger/runReminder.ts` (agent built on Google ADK — `LlmAgent` +
      `GOOGLE_SEARCH`) + `trigger.config.ts` (real project ref filled in);
      task registered and visible via `npx trigger.dev dev` — still needs
      `GEMINI_API_KEY`/`SUPABASE_SERVICE_ROLE_KEY`/`SUPABASE_URL` in local
      `.env.local` (dev mode reads these directly, no dashboard config
      needed yet) before a run will actually succeed
- [x] `send-expo-push` Edge Function written — needs
      `supabase functions deploy send-expo-push --no-verify-jwt`
- [ ] Trigger.dev secret stored in Supabase Vault (manual, one-off SQL —
      see comment at the top of `0003_pg_cron_dispatch.sql`)
- [ ] EAS `projectId` for real push tokens (Phase 3)
- [ ] "Run now" Edge Function (not yet built)
