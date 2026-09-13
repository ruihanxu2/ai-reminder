import { createClient } from '@/lib/supabase-server'
import { redirect } from 'next/navigation'
import ReminderList from '@/components/ReminderList'
import type { ReminderSchedule } from '@/lib/types'
import SignOutButton from '@/components/SignOutButton'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')

  // Ensure user row exists
  const { data: userData } = await supabase
    .from('users')
    .select('email, user_context, timezone')
    .eq('id', user.id)
    .single()

  if (!userData) {
    await supabase.from('users').insert({
      id: user.id,
      email: user.email!,
      user_context: '',
      timezone: 'America/Los_Angeles',
    })
  }

  const { data: reminders } = await supabase
    .from('reminder_schedules')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-lg px-4 py-10">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-xl font-bold text-gray-900">AI Reminder</h1>
            <p className="text-sm text-gray-500">{user.email}</p>
          </div>
          <SignOutButton />
        </div>

        {userData?.user_context && (
          <div className="mb-6 rounded-xl bg-amber-50 border border-amber-100 px-4 py-3">
            <p className="text-xs text-amber-700">
              <span className="font-medium">Your profile: </span>
              {userData.user_context}
            </p>
          </div>
        )}

        <ReminderList initialReminders={(reminders ?? []) as ReminderSchedule[]} />
      </div>
    </main>
  )
}
