-- Run this in the Supabase SQL Editor, after 0002_agentic_flow.sql.
--
-- Before running this file, store the trigger.dev secret key in Vault
-- (do this once, separately — never commit the actual key value):
--
--   select vault.create_secret(
--     'tr_dev_...',               -- your trigger.dev secret key
--     'trigger_dev_secret_key',   -- name this function looks up below
--     'trigger.dev API key used by the reminder dispatch cron job'
--   );
--
-- Also enable the pg_cron/pg_net extensions first if you haven't already
-- (Database -> Extensions in the dashboard, or the two lines below).

create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

-- Atomically claims due reminders and hands each one to trigger.dev's
-- runReminder task via its REST API. `status = 'idle'` in the claim query
-- (not just FOR UPDATE SKIP LOCKED) matters: SKIP LOCKED only protects
-- against two polls running at the exact same instant. A reminder already
-- claimed by an earlier, still-in-flight run wouldn't be locked anymore
-- (that transaction already committed) but its next_run_at hasn't advanced
-- yet either — status is what stops it being claimed a second time.
create or replace function public.claim_and_dispatch_reminders()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed record;
  trigger_secret text;
begin
  select decrypted_secret into trigger_secret
  from vault.decrypted_secrets
  where name = 'trigger_dev_secret_key';

  if trigger_secret is null then
    raise exception 'trigger_dev_secret_key not found in Vault';
  end if;

  for claimed in
    update public.reminder_schedules
    set status = 'claimed'
    where id in (
      select id from public.reminder_schedules
      where next_run_at <= now() and is_active and status = 'idle'
      for update skip locked
    )
    returning id
  loop
    perform net.http_post(
      url := 'https://api.trigger.dev/api/v1/tasks/run-reminder/trigger',
      body := jsonb_build_object('payload', jsonb_build_object('reminderId', claimed.id)),
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || trigger_secret,
        'Content-Type', 'application/json'
      ),
      timeout_milliseconds := 10000
    );
  end loop;
end;
$$;

-- Re-runnable: replace the job instead of erroring if it already exists.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'claim-and-dispatch-reminders') then
    perform cron.unschedule('claim-and-dispatch-reminders');
  end if;
end $$;

select cron.schedule(
  'claim-and-dispatch-reminders',
  '* * * * *',
  'select public.claim_and_dispatch_reminders();'
);
