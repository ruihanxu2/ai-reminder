import { CronExpressionParser } from 'cron-parser'

export function computeNextRunAt(cronExpression: string, timezone: string): Date {
  const interval = CronExpressionParser.parse(cronExpression, { tz: timezone })
  return interval.next().toDate()
}

export function humanizeCron(cronExpression: string): string {
  try {
    // Dynamic import isn't needed — cronstrue is CJS compatible
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const cronstrue = require('cronstrue')
    return cronstrue.toString(cronExpression, { use24HourTimeFormat: false })
  } catch {
    return cronExpression
  }
}
