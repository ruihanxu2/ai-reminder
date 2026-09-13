import { supabase } from '@/lib/supabase';
import type { User } from '@/lib/types';

// Mirrors the "ensure user row" check the web dashboard does on load —
// there's no auth.users -> public.users trigger in supabase/schema.sql, so
// callers create the row themselves the first time they see a session.
export async function ensureUserRow(): Promise<User> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in');

  const { data: existing } = await supabase
    .from('users')
    .select('*')
    .eq('id', user.id)
    .single();

  if (existing) return existing;

  const { data: created, error } = await supabase
    .from('users')
    .insert({ id: user.id, email: user.email!, user_context: '', timezone: 'America/Los_Angeles' })
    .select()
    .single();

  if (error) throw error;
  return created;
}
