# ai-reminder mobile

Expo (React Native) client for ai-reminder. See `../MOBILE_PLAN.md` for the
full architecture this fits into.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env` and fill in your Supabase project URL/anon
   key (same values as the web app's `NEXT_PUBLIC_SUPABASE_*`).
3. Run the DB migration in `../supabase/migrations/0001_mobile_push.sql`
   (Supabase SQL Editor) — adds `users.expo_push_token`.
4. Deploy the `parse-reminder` edge function (`../supabase/functions/parse-reminder`)
   with `supabase functions deploy parse-reminder` and set its
   `GEMINI_API_KEY` secret — needed for the create-reminder flow to parse
   natural language input.
5. `npx expo start`

## What's here

- `src/lib/supabase.ts` — RN Supabase client (AsyncStorage-backed session).
- `src/contexts/auth-context.tsx` — session state + sign in/up/out.
- `src/app/(auth)` — sign-in / sign-up screens, shown when signed out.
- `src/app/(app)` — reminder list, create (parse preview), detail/history,
  shown when signed in (see `Stack.Protected` guards in `src/app/_layout.tsx`).
- `src/lib/notifications.ts` — Expo push token registration (best-effort;
  requires a physical device and an EAS `projectId` in `app.json`).

## Known gaps (see MOBILE_PLAN.md "Status")

- Push notifications aren't actually *sent* yet — that's the trigger.dev +
  Database Webhook + Expo Push API piece (Phase 2/3), not built here.
- Reminder execution still runs on the old Vercel cron in the Next.js app
  until Phase 2 lands.
