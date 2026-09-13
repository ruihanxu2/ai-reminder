import { GOOGLE_SEARCH, InMemoryRunner, LlmAgent, isFinalResponse, stringifyContent } from '@google/adk';
import { createClient } from '@supabase/supabase-js';
import { task } from '@trigger.dev/sdk';

import { computeNextRunAt } from '../lib/cron-utils';

// Query understanding and content generation happen together here, working
// from raw_input directly on every run — see MOBILE_PLAN.md. No separate
// parse step; this is the whole agentic flow for a reminder firing. Built on
// Google ADK (not a raw @google/genai generateContent call) specifically so
// the agent has real tool access (GOOGLE_SEARCH) — a plain single-shot call
// has no way to answer "give me today's news" honestly and would hallucinate.
const AGENT_INSTRUCTION = `You are a personal reminder assistant. The user set up a recurring reminder, described in their own words. Every time this runs:
1. Understand what they're asking for.
2. If it requires current information (news, prices, scores, weather, anything time-sensitive), use search — never guess or make up current facts.
3. Generate the actual content for right now — write the final message to the user directly (e.g. the news digest itself, the encouragement itself), not a description of what you would write.
Use any known context about the user if it's relevant. Return ONLY the final content — no preamble, no markdown fences, no explanation of what you did.`;

interface RunReminderPayload {
  reminderId: string;
}

export const runReminder = task({
  id: 'run-reminder',
  run: async (payload: RunReminderPayload) => {
    const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

    const { data: reminder, error: reminderError } = await supabase
      .from('reminder_schedules')
      .select('id, user_id, raw_input, cron_expression')
      .eq('id', payload.reminderId)
      .single();
    if (reminderError || !reminder) {
      throw new Error(`Reminder not found: ${payload.reminderId}`);
    }

    const { data: user } = await supabase
      .from('users')
      .select('user_context, timezone')
      .eq('id', reminder.user_id)
      .single();

    const prompt = user?.user_context
      ? `What the user asked for (their own words): ${reminder.raw_input}\n\nKnown context about the user: ${user.user_context}`
      : `What the user asked for (their own words): ${reminder.raw_input}`;

    let generatedContent = '';
    let deliveryStatus: 'sent' | 'failed' = 'sent';
    let errorMessage: string | null = null;

    try {
      const agent = new LlmAgent({
        name: 'reminder_agent',
        model: 'gemini-flash-latest',
        instruction: AGENT_INSTRUCTION,
        tools: [GOOGLE_SEARCH],
      });
      const runner = new InMemoryRunner({ agent });

      for await (const event of runner.runEphemeral({
        userId: reminder.user_id,
        newMessage: { parts: [{ text: prompt }] },
      })) {
        if (isFinalResponse(event)) {
          generatedContent = stringifyContent(event);
        }
      }

      if (!generatedContent) {
        throw new Error('Agent produced no final response');
      }
    } catch (err) {
      deliveryStatus = 'failed';
      errorMessage = err instanceof Error ? err.message : String(err);
    }

    await supabase.from('reminder_history').insert({
      schedule_id: reminder.id,
      user_id: reminder.user_id,
      generated_content: generatedContent,
      delivery_status: deliveryStatus,
      error_message: errorMessage,
    });

    // Release the pg_cron claim and advance the schedule so this reminder
    // is eligible to fire again next time it's due.
    const timezone = user?.timezone ?? 'America/Los_Angeles';
    const next_run_at = computeNextRunAt(reminder.cron_expression, timezone);
    await supabase
      .from('reminder_schedules')
      .update({ status: 'idle', next_run_at: next_run_at.toISOString() })
      .eq('id', reminder.id);

    return { deliveryStatus };
  },
});
