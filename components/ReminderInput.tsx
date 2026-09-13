'use client'

import { useState } from 'react'
import type { ParsedReminder } from '@/lib/types'

interface Props {
  onParsed: (raw: string, parsed: ParsedReminder) => void
}

export default function ReminderInput({ onParsed }: Props) {
  const [value, setValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!value.trim()) return
    setLoading(true)
    setError('')

    try {
      const res = await fetch('/api/reminders/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw_input: value }),
      })
      if (!res.ok) throw new Error('Failed to parse')
      const parsed: ParsedReminder = await res.json()
      onParsed(value, parsed)
      setValue('')
    } catch {
      setError('Something went wrong. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="e.g. Every morning give me local CA news and stock updates&#10;&#10;Remind me to go grocery shopping — I'm bulking and need clean bulk foods&#10;&#10;Every year remind me of common home maintenance tasks"
        rows={4}
        className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800 placeholder-gray-400 shadow-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 resize-none"
      />
      {error && <p className="text-sm text-red-500">{error}</p>}
      <button
        type="submit"
        disabled={loading || !value.trim()}
        className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {loading ? 'Thinking...' : 'Create reminder'}
      </button>
    </form>
  )
}
