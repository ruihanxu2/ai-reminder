export interface User {
  id: string
  email: string
  user_context: string
  push_subscription: PushSubscriptionJSON | null
  timezone: string
  created_at: string
}

export interface ReminderSchedule {
  id: string
  user_id: string
  raw_input: string
  title: string
  prompt_template: string
  cron_expression: string
  next_run_at: string
  is_active: boolean
  created_at: string
}

export interface ReminderHistory {
  id: string
  schedule_id: string
  user_id: string
  generated_content: string
  sent_at: string
  delivery_status: 'sent' | 'failed'
  error_message: string | null
}

export interface ParsedReminder {
  title: string
  prompt_template: string
  cron_expression: string
  user_context_additions: string
}

export interface PushSubscriptionJSON {
  endpoint: string
  keys: {
    p256dh: string
    auth: string
  }
}
