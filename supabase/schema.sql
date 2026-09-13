-- Run this in the Supabase SQL Editor

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  user_context text not null default '',
  push_subscription jsonb,
  timezone text not null default 'America/Los_Angeles',
  created_at timestamptz not null default now()
);

create table public.reminder_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  raw_input text not null,
  title text not null,
  prompt_template text not null,
  cron_expression text not null,
  next_run_at timestamptz not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.reminder_history (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.reminder_schedules(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  generated_content text not null default '',
  sent_at timestamptz not null default now(),
  delivery_status text not null default 'sent',
  error_message text
);

-- Row Level Security
alter table public.users enable row level security;
alter table public.reminder_schedules enable row level security;
alter table public.reminder_history enable row level security;

create policy "Users can manage their own row" on public.users
  for all using (auth.uid() = id);

create policy "Users can manage their own reminders" on public.reminder_schedules
  for all using (auth.uid() = user_id);

create policy "Users can view their own history" on public.reminder_history
  for select using (auth.uid() = user_id);

-- Service role bypass (for cron execution)
create policy "Service role full access to reminders" on public.reminder_schedules
  for all using (auth.role() = 'service_role');

create policy "Service role can insert history" on public.reminder_history
  for all using (auth.role() = 'service_role');

create policy "Service role can read users" on public.users
  for select using (auth.role() = 'service_role');
