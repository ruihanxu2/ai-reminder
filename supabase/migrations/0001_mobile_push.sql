-- Run this in the Supabase SQL Editor.
-- Adds Expo push support and pg_cron claim bookkeeping ahead of Phase 2/3
-- of MOBILE_PLAN.md. push_subscription (web-push VAPID) is left in place
-- for now in case the web app is still delivering push there.

alter table public.users
  add column if not exists expo_push_token text;

alter table public.reminder_schedules
  add column if not exists status text not null default 'idle';

alter table public.reminder_schedules
  add constraint reminder_schedules_status_check
  check (status in ('idle', 'claimed'));

alter table public.reminder_history
  add column if not exists notified_at timestamptz;

create index if not exists reminder_schedules_due_idx
  on public.reminder_schedules (next_run_at)
  where is_active;

-- status/next_run_at are scheduler-owned: only pg_cron (runs as postgres,
-- bypasses RLS/grants entirely) and runReminder (service_role) should move
-- them. RLS is row-level only, so this blocks the columns directly —
-- without it, the existing "Users can manage their own reminders" policy
-- would let a client PATCH either column and desync the scheduler.
revoke update (status, next_run_at) on public.reminder_schedules from authenticated;
