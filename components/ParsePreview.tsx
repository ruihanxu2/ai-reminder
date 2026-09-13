'use client'

import { useState } from 'react'
import type { ParsedReminder } from '@/lib/types'

interface Props {
  rawInput: string
  parsed: ParsedReminder
  onConfirm: () => void
  onCancel: () => void
}

function humanizeCron(expr: string): string {
  const map: Record<string, string> = {
    '0 8 * * *': 'Every day at 8:00 AM',
    '0 9 * * 1': 'Every Monday at 9:00 AM',
    '0 9 * * 0': 'Every Sunday at 9:00 AM',
    '0 9 1 * *': 'First of every month at 9:00 AM',
    '0 9 1 1 *': 'Every January 1st at 9:00 AM',
  }
  return map[expr] ?? expr
}

export default function ParsePreview({ rawInput, parsed, onConfirm, onCancel }: Props) {
  const [saving, setSaving] = useState(false)

  async function handleConfirm() {
    setSaving(true)
    try {
      const res = await fetch('/api/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw_input: rawInput, ...parsed }),
      })
      if (!res.ok) throw new Error('Failed to save')
      onConfirm()
    } catch {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-gray-900">{parsed.title}</h3>
        <span className="shrink-0 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
          Preview
        </span>
      </div>

      <div className="space-y-2 text-sm">
        <div>
          <span className="font-medium text-gray-700">Schedule: </span>
          <span className="text-gray-600">{humanizeCron(parsed.cron_expression)}</span>
          <span className="ml-2 text-gray-400 font-mono text-xs">({parsed.cron_expression})</span>
        </div>
        <div>
          <span className="font-medium text-gray-700">What it will generate: </span>
          <span className="text-gray-600">{parsed.prompt_template.replace('{user_context}', '[your profile]')}</span>
        </div>
        {parsed.user_context_additions && (
          <div>
            <span className="font-medium text-gray-700">Remembered about you: </span>
            <span className="text-gray-600">{parsed.user_context_additions}</span>
          </div>
        )}
      </div>

      <div className="flex gap-2 pt-1">
        <button
          onClick={handleConfirm}
          disabled={saving}
          className="flex-1 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
        >
          {saving ? 'Saving...' : 'Looks good, save it'}
        </button>
        <button
          onClick={onCancel}
          className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
