'use client'

import { useState } from 'react'
import type { ReminderSchedule } from '@/lib/types'

function humanizeCron(expr: string): string {
  const map: Record<string, string> = {
    '0 8 * * *': 'Every day at 8:00 AM',
    '0 9 * * 1': 'Every Monday at 9:00 AM',
    '0 9 * * 0': 'Every Sunday at 9:00 AM',
    '0 9 1 * *': 'First of every month',
    '0 9 1 1 *': 'Every January 1st',
    '0 10 * * 0': 'Every Sunday at 10:00 AM',
  }
  return map[expr] ?? expr
}

interface Props {
  reminder: ReminderSchedule
  onUpdate: (updated: ReminderSchedule) => void
  onDelete: (id: string) => void
}

export default function ReminderCard({ reminder, onUpdate, onDelete }: Props) {
  const [loading, setLoading] = useState(false)

  async function toggleActive() {
    setLoading(true)
    const res = await fetch(`/api/reminders/${reminder.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: !reminder.is_active }),
    })
    if (res.ok) {
      const updated = await res.json()
      onUpdate(updated)
    }
    setLoading(false)
  }

  async function handleDelete() {
    if (!confirm(`Delete "${reminder.title}"?`)) return
    setLoading(true)
    const res = await fetch(`/api/reminders/${reminder.id}`, { method: 'DELETE' })
    if (res.ok) onDelete(reminder.id)
    setLoading(false)
  }

  const nextRun = new Date(reminder.next_run_at).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

  return (
    <div className={`rounded-xl border bg-white p-4 shadow-sm transition-opacity ${!reminder.is_active ? 'opacity-50' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-medium text-gray-900 truncate">{reminder.title}</h3>
          <p className="mt-0.5 text-sm text-gray-500">{humanizeCron(reminder.cron_expression)}</p>
          {reminder.is_active && (
            <p className="mt-1 text-xs text-gray-400">Next: {nextRun}</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={toggleActive}
            disabled={loading}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors disabled:opacity-50 ${
              reminder.is_active ? 'bg-indigo-600' : 'bg-gray-200'
            }`}
            title={reminder.is_active ? 'Pause' : 'Resume'}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                reminder.is_active ? 'translate-x-4' : 'translate-x-1'
              }`}
            />
          </button>
          <button
            onClick={handleDelete}
            disabled={loading}
            className="text-gray-300 hover:text-red-400 disabled:opacity-50 transition-colors"
            title="Delete"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}
