import { computeNextRunAt } from '@/lib/cron-utils';
import { supabase } from '@/lib/supabase';
import type { ReminderHistory, ReminderSchedule } from '@/lib/types';

export async function listReminders(): Promise<ReminderSchedule[]> {
  const { data, error } = await supabase
    .from('reminder_schedules')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data;
}

export async function getReminder(id: string): Promise<ReminderSchedule> {
  const { data, error } = await supabase.from('reminder_schedules').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

export async function listHistory(scheduleId: string): Promise<ReminderHistory[]> {
  const { data, error } = await supabase
    .from('reminder_history')
    .select('*')
    .eq('schedule_id', scheduleId)
    .order('sent_at', { ascending: false });

  if (error) throw error;
  return data;
}

export async function setReminderActive(id: string, is_active: boolean): Promise<void> {
  const { error } = await supabase.from('reminder_schedules').update({ is_active }).eq('id', id);
  if (error) throw error;
}

export async function deleteReminder(id: string): Promise<void> {
  const { error } = await supabase.from('reminder_schedules').delete().eq('id', id);
  if (error) throw error;
}

export interface CreateReminderInput {
  raw_input: string;
  cron_expression: string;
}

// Query understanding and content generation both happen inside runReminder
// (trigger.dev) when the schedule fires, working from raw_input directly —
// see MOBILE_PLAN.md. Creation is just a row insert, no LLM call.
export async function createReminder(input: CreateReminderInput): Promise<ReminderSchedule> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in');

  const { data: userData } = await supabase
    .from('users')
    .select('timezone')
    .eq('id', user.id)
    .single();

  const timezone = userData?.timezone ?? 'America/Los_Angeles';
  const next_run_at = computeNextRunAt(input.cron_expression, timezone);
  const title = input.raw_input.length > 60 ? `${input.raw_input.slice(0, 57)}...` : input.raw_input;

  const { data, error } = await supabase
    .from('reminder_schedules')
    .insert({
      user_id: user.id,
      raw_input: input.raw_input,
      title,
      cron_expression: input.cron_expression,
      next_run_at: next_run_at.toISOString(),
      is_active: true,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}
