'use client'

import { useState } from 'react'
import type { ReminderSchedule, ParsedReminder } from '@/lib/types'
import ReminderCard from './ReminderCard'
import ReminderInput from './ReminderInput'
import ParsePreview from './ParsePreview'

interface Props {
  initialReminders: ReminderSchedule[]
}

export default function ReminderList({ initialReminders }: Props) {
  const [reminders, setReminders] = useState(initialReminders)
  const [pending, setPending] = useState<{ raw: string; parsed: ParsedReminder } | null>(null)

  function handleParsed(raw: string, parsed: ParsedReminder) {
    setPending({ raw, parsed })
  }

  function handleConfirm() {
    setPending(null)
    // Reload the list to get the newly saved reminder
    fetch('/api/reminders')
      .then((r) => r.json())
      .then(setReminders)
  }

  function handleUpdate(updated: ReminderSchedule) {
    setReminders((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
  }

  function handleDelete(id: string) {
    setReminders((prev) => prev.filter((r) => r.id !== id))
  }

  return (
    <div className="space-y-6">
      {pending ? (
        <ParsePreview
          rawInput={pending.raw}
          parsed={pending.parsed}
          onConfirm={handleConfirm}
          onCancel={() => setPending(null)}
        />
      ) : (
        <ReminderInput onParsed={handleParsed} />
      )}

      {reminders.length === 0 ? (
        <p className="text-center text-sm text-gray-400 py-8">
          No reminders yet. Create your first one above.
        </p>
      ) : (
        <div className="space-y-3">
          {reminders.map((r) => (
            <ReminderCard
              key={r.id}
              reminder={r}
              onUpdate={handleUpdate}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  )
}
