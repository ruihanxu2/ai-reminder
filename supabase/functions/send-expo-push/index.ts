// Supabase Edge Function (Deno). Deploy with:
//   supabase functions deploy send-expo-push --no-verify-jwt
//
// Not meant to be called by clients — invoked by a Postgres trigger on
// reminder_history insert (see supabase/migrations/0004_notify_push.sql).
// --no-verify-jwt because the trigger has no user JWT to forward; this
// function uses its own service role key for DB access instead.

import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const { historyId } = await req.json();
  if (!historyId) {
    return new Response(JSON.stringify({ error: 'historyId required' }), { status: 400 });
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // Atomic claim-and-fetch: if notified_at is already set, this matches no
  // rows, so a retried webhook delivery can't send the same push twice.
  const { data: claimed, error: claimError } = await supabase
    .from('reminder_history')
    .update({ notified_at: new Date().toISOString() })
    .eq('id', historyId)
    .is('notified_at', null)
    .select('user_id, generated_content, schedule_id')
    .single();

  if (claimError || !claimed) {
    return new Response(JSON.stringify({ skipped: true }), { status: 200 });
  }

  const [{ data: user }, { data: schedule }] = await Promise.all([
    supabase.from('users').select('expo_push_token').eq('id', claimed.user_id).single(),
    supabase.from('reminder_schedules').select('title').eq('id', claimed.schedule_id).single(),
  ]);

  if (!user?.expo_push_token) {
    return new Response(JSON.stringify({ skipped: 'no push token' }), { status: 200 });
  }

  const pushResponse = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to: user.expo_push_token,
      title: schedule?.title ?? 'Reminder',
      body: (claimed.generated_content ?? '').slice(0, 200),
    }),
  });

  const pushResult = await pushResponse.json();
  const ticket = pushResult?.data;

  if (ticket?.status === 'error' && ticket?.details?.error === 'DeviceNotRegistered') {
    await supabase.from('users').update({ expo_push_token: null }).eq('id', claimed.user_id);
  }

  return new Response(JSON.stringify({ sent: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
