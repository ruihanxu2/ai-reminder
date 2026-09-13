import { CronExpressionParser } from 'cron-parser';

export type RepeatFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

// Builds a 5-field cron expression from a single user-picked date/time plus
// a repeat rule, mirroring how Apple's Reminders app works: the picked date
// is just an anchor — which of its fields matter depends on the repeat rule.
export function buildCronExpression(date: Date, repeat: RepeatFrequency): string {
  const minute = date.getMinutes();
  const hour = date.getHours();

  switch (repeat) {
    case 'daily':
      return `${minute} ${hour} * * *`;
    case 'weekly':
      return `${minute} ${hour} * * ${date.getDay()}`;
    case 'monthly':
      return `${minute} ${hour} ${date.getDate()} * *`;
    case 'yearly':
      return `${minute} ${hour} ${date.getDate()} ${date.getMonth() + 1} *`;
  }
}

export function computeNextRunAt(cronExpression: string, timezone: string): Date {
  const interval = CronExpressionParser.parse(cronExpression, { tz: timezone });
  return interval.next().toDate();
}

export function humanizeCron(cronExpression: string): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const cronstrue = require('cronstrue');
    return cronstrue.toString(cronExpression, { use24HourTimeFormat: false });
  } catch {
    return cronExpression;
  }
}
