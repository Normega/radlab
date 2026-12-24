// Calendar-day arithmetic on 'YYYY-MM-DD' strings, in the reader's own timezone.
// Import-free, so both the app and the node tests can load it.

export function dayKey(date = new Date()) {
  const pad = n => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function daysAgo(localDate, today = dayKey()) {
  const a = new Date(today + 'T00:00:00')
  const b = new Date(localDate + 'T00:00:00')
  return Math.round((a - b) / 86_400_000)
}
