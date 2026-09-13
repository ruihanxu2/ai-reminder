export interface User {
  id: string;
  email: string;
  user_context: string;
  expo_push_token: string | null;
  timezone: string;
  created_at: string;
}

export interface ReminderSchedule {
  id: string;
  user_id: string;
  raw_input: string;
  title: string;
  cron_expression: string;
  next_run_at: string;
  is_active: boolean;
  created_at: string;
}

export interface ReminderHistory {
  id: string;
  schedule_id: string;
  user_id: string;
  generated_content: string;
  sent_at: string;
  delivery_status: 'sent' | 'failed';
  error_message: string | null;
}
