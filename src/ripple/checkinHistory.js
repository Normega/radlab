// ── Check-in history helpers ──────────────────────────────────────────────────
// Pure functions over `ripple_checkins` rows, newest first (local_date, then
// created_at). A day can hold several check-ins since 2026-12-24.

import { dayKey, daysAgo } from './days.js'

// Past this, "how did it go?" is a memory test about a forgotten sentence.
export const FOLLOWUP_MAX_DAYS = 14

// The intention still waiting for a "how did it go?", or null.
// Each is asked about once: an outcome recorded on any later check-in settles it.
// Before 2026-12-24 the latest intention was asked about at every check-in until
// a new one was set, however old, under the heading "Yesterday's intention".
export function pendingIntention(rows, today = dayKey()) {
  for (const r of rows) {
    if (r.intention) {
      const age = daysAgo(r.local_date, today)
      if (age < 1 || age > FOLLOWUP_MAX_DAYS) return null   // set today, or long past
      return { text: r.intention, localDate: r.local_date }
    }
    if (r.prev_intention_outcome) return null
  }
  return null
}

// 'yesterday' · 'on Tuesday' (within the week) · 'on December 10'
export function whenPhrase(localDate, today = dayKey()) {
  const age = daysAgo(localDate, today)
  if (age <= 0) return 'earlier today'
  if (age === 1) return 'yesterday'
  const d = new Date(localDate + 'T00:00:00')
  return age < 7
    ? `on ${d.toLocaleDateString('en-CA', { weekday: 'long' })}`
    : `on ${d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`
}
