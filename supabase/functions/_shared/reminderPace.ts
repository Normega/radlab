// How often a Ripple check-in reminder may go to one person.
//
// Two rules, both about people who have gone quiet:
//   1. Never more often than the cadence they chose. The old filter only asked
//      whether the last CHECK-IN was old enough, never when the last EMAIL went,
//      so "weekly" and "every other week" became daily once someone was overdue.
//   2. After QUIET_AFTER days without a check-in, at most one a week; after
//      STOP_AFTER days, none. Checking in, or choosing reminders again on
//      /account (reminder_set_on), starts the clock over.
//
// On 2026-12-24, 61 of the 74 people emailed in two days had not checked in for
// over a month.

export const QUIET_AFTER = 7
export const STOP_AFTER  = 30

const CADENCE_DAYS: Record<string, number> = {
  every_login: 1, daily: 1, every_other_day: 2, weekly: 7, every_other_week: 14,
}

export interface PaceRow {
  prompt_cadence: string
  last_checkin_on: string | null
  last_reminder_sent_on: string | null
  reminder_set_on?: string | null
  created_on: string            // 'YYYY-MM-DD', the day the Ripple was made
}

function daysBetween(earlier: string, later: string): number {
  return Math.round((Date.parse(later) - Date.parse(earlier)) / 86_400_000)
}

export function reminderDecision(row: PaceRow, today: string): { send: boolean; last: boolean } {
  const no = { send: false, last: false }
  const cadence = CADENCE_DAYS[row.prompt_cadence]
  if (!cadence) return no

  // Their chosen gap since the last check-in.
  if (row.last_checkin_on && daysBetween(row.last_checkin_on, today) < cadence) return no

  // Quiet since the latest sign that they want this.
  const since = [row.last_checkin_on, row.reminder_set_on, row.created_on]
    .filter((d): d is string => !!d).sort().at(-1)!
  const quiet = daysBetween(since, today)
  if (quiet > STOP_AFTER) return no

  const gap = quiet > QUIET_AFTER ? Math.max(cadence, 7) : cadence
  if (row.last_reminder_sent_on && daysBetween(row.last_reminder_sent_on, today) < gap) return no

  // From today the next one would be at least a week off (or their longer cadence).
  const nextGap = quiet + gap > QUIET_AFTER ? Math.max(cadence, 7) : cadence
  return { send: true, last: quiet + nextGap > STOP_AFTER }
}
