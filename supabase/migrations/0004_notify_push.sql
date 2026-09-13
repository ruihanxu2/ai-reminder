-- Run this in the Supabase SQL Editor, after 0003_pg_cron_dispatch.sql.
-- Requires pg_net (enabled in 0003) and the send-expo-push Edge Function
-- deployed with --no-verify-jwt (see supabase/functions/send-expo-push).
--
-- The URL below is specific to this project (erjhcrfefgjvibticppp) — if you
-- ever move projects, this function needs to be re-run with the new URL.

create or replace function public.notify_reminder_sent()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform net.http_post(
    url := 'https://erjhcrfefgjvibticppp.supabase.co/functions/v1/send-expo-push',
    body := jsonb_build_object('historyId', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json'),
    timeout_milliseconds := 10000
  );
  return new;
end;
$$;

drop trigger if exists reminder_history_notify on public.reminder_history;
create trigger reminder_history_notify
  after insert on public.reminder_history
  for each row
  execute function public.notify_reminder_sent();
