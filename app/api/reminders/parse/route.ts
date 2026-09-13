import { createClient } from '@/lib/supabase-server'
import { parseReminderInput } from '@/lib/gemini'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { raw_input } = await request.json()
  if (!raw_input?.trim()) {
    return NextResponse.json({ error: 'raw_input required' }, { status: 400 })
  }

  const { data: userData } = await supabase
    .from('users')
    .select('user_context')
    .eq('id', user.id)
    .single()

  const parsed = await parseReminderInput(raw_input, userData?.user_context ?? '')
  return NextResponse.json(parsed)
}
