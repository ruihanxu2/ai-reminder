-- Run this in the Supabase SQL Editor, after 0001_mobile_push.sql.
-- Query understanding is folded into runReminder's agentic flow (trigger.dev)
-- instead of being parsed once at creation time — see MOBILE_PLAN.md. The
-- agent works from raw_input directly on every run, so there's no longer a
-- separate structured prompt to store.

alter table public.reminder_schedules
  drop column if exists prompt_template;
