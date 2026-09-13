import { createClient } from '@/lib/supabase-server'
import { computeNextRunAt } from '@/lib/cron-utils'
import { NextResponse } from 'next/server'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data, error } = await supabase
    .from('reminder_schedules')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const { raw_input, title, prompt_template, cron_expression, user_context_additions } = body

  // Get user timezone
  const { data: userData } = await supabase
    .from('users')
    .select('timezone, user_context')
    .eq('id', user.id)
    .single()

  const timezone = userData?.timezone ?? 'America/Los_Angeles'
  const next_run_at = computeNextRunAt(cron_expression, timezone)

  const { data, error } = await supabase
    .from('reminder_schedules')
    .insert({
      user_id: user.id,
      raw_input,
      title,
      prompt_template,
      cron_expression,
      next_run_at: next_run_at.toISOString(),
      is_active: true,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Append any new user context
  if (user_context_additions?.trim()) {
    const existing = userData?.user_context ?? ''
    const updated = existing
      ? `${existing}; ${user_context_additions}`
      : user_context_additions
    await supabase.from('users').update({ user_context: updated }).eq('id', user.id)
  }

  return NextResponse.json(data, { status: 201 })
}
