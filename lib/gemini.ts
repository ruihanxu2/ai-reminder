import { GoogleGenAI } from '@google/genai'
import type { ParsedReminder } from './types'

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! })

const INTAKE_SYSTEM = `You are a reminder scheduling assistant. Parse the user's natural language input and return ONLY valid JSON with exactly these fields:
- title: string (short label, max 6 words)
- prompt_template: string (detailed instruction for what content to generate at reminder time; written to be executed by an AI assistant; include the literal placeholder {user_context} where relevant personal context should be injected)
- cron_expression: string (standard 5-field cron expression)
- user_context_additions: string (any personal facts the user mentioned, e.g. "bulking, lives in CA"; empty string if none)

Cron expression defaults:
- "every morning" / "every day" → "0 8 * * *"
- "every week" / "every Monday" → "0 9 * * 1"
- "every Sunday" → "0 9 * * 0"
- "every month" → "0 9 1 * *"
- "every year" → "0 9 1 1 *"
- Specific time like "10am Sunday" → "0 10 * * 0"

Return ONLY the JSON object, no markdown fences or explanation.`

export async function parseReminderInput(
  rawInput: string,
  userContext: string
): Promise<ParsedReminder> {
  const prompt = userContext
    ? `User context already known: ${userContext}\n\nNew reminder request: ${rawInput}`
    : rawInput

  const response = await ai.models.generateContent({
    model: 'gemini-2.0-flash',
    contents: prompt,
    config: {
      systemInstruction: INTAKE_SYSTEM,
      responseMimeType: 'application/json',
    },
  })

  const text = response.text ?? ''
  return JSON.parse(text) as ParsedReminder
}

const EXECUTION_SYSTEM = `You are a helpful assistant generating personalized reminder content.
Be concise, specific, and useful. Use clear sections if covering multiple topics.
Today's date and the user's timezone will be provided.
You have access to Google Search — use it to fetch current news, prices, or any real-time information when the task requires it.`

export async function generateContent(
  promptTemplate: string,
  userContext: string,
  date: string,
  timezone: string
): Promise<string> {
  const filledPrompt = promptTemplate.replace('{user_context}', userContext || 'no specific context provided')
  const fullPrompt = `Today is ${date}. User timezone: ${timezone}.\n\n${filledPrompt}`

  const response = await ai.models.generateContent({
    model: 'gemini-2.0-flash',
    contents: fullPrompt,
    config: {
      systemInstruction: EXECUTION_SYSTEM,
      tools: [{ googleSearch: {} }],
    },
  })

  return response.text ?? ''
}
