// ── What a check-in gives back ────────────────────────────────────────────────
// Pure functions over the person's own earlier check-ins (newest first) and the
// one just made. Shown only after they have answered, so nothing here can steer
// the answer.
//
// House rules, all enforced by lookBack.test.mjs:
//   - Counts of real check-ins only. No averages, no trends, no advice.
//   - A guess is set beside what happened, never scored as right or wrong.
//   - Tense, Bad and Sad are never counted up at someone ("your third Bad").
//     They appear only in the plain comparison with last time.

import { dayKey, daysAgo } from './days.js'
import { whenPhrase } from './checkinHistory.js'

const HARD = new Set(['Tense', 'Bad', 'Sad'])
const name = label => (label === 'neutral' ? 'Neutral' : label)

export const NOTICED = [
  { key: 'body',     label: 'In my body',            past: 'in your body' },
  { key: 'thoughts', label: 'In my thoughts',        past: 'in your thoughts' },
  { key: 'around',   label: 'In what’s around me',   past: 'in what’s around you' },
  { key: 'unsure',   label: 'Hard to say',           past: null },
]

// The ring (0 mild, 1 moderate, 2 strong) an earlier check-in lit on the wheel,
// from its two ratings: the same sum CheckinFlow does from the two taps.
export function zoneOf(row) {
  const ring = r => Math.max(0, Math.abs(r - 4) - 1)
  return row.pos_rating == null || row.neg_rating == null
    ? null
    : Math.round((ring(row.pos_rating) + ring(row.neg_rating)) / 2)
}

// 'Earlier today' · 'Yesterday' · 'Monday' · 'December 10'
function whenLabel(localDate, today) {
  const s = whenPhrase(localDate, today).replace(/^on /, '')
  return s[0].toUpperCase() + s.slice(1)
}

// Last time, the guess made last time, and now. Empty on a first check-in.
export function comparison(rows, label, today = dayKey()) {
  const prev = rows[0]
  if (!prev?.composite_label) return []
  const out = [{
    kind: 'last', when: whenLabel(prev.local_date, today),
    mood: name(prev.composite_label), label: prev.composite_label, zone: zoneOf(prev),
  }]
  if (prev.guess_next_label) out.push({
    kind: 'guess', when: 'Your guess',
    mood: name(prev.guess_next_label), label: prev.guess_next_label, zone: prev.guess_next_zone,
  })
  out.push({
    kind: 'now', when: daysAgo(prev.local_date, today) <= 0 ? 'Now' : 'Today',
    mood: name(label), label,
  })
  return out
}

// The one most frequent key, or null when it is tied.
function top(values) {
  const n = {}
  for (const v of values) if (v) n[v] = (n[v] ?? 0) + 1
  const [a, b] = Object.entries(n).sort((x, y) => y[1] - x[1])
  return a && a[1] !== b?.[1] ? { key: a[0], count: a[1] } : null
}

// At most one sentence. `rows` must be the full history: pass null when it could
// not be read, and nothing is claimed.
export function oneTrueThing(rows, label, noticedIn) {
  if (!rows) return null
  if (rows.length === 0) return 'This is your first check-in. Next time, you’ll see the two side by side.'

  const labels = [label, ...rows.map(r => r.composite_label)]
  const total  = labels.length
  if (total < 6) return null

  if (!HARD.has(label) && label !== 'neutral' && !labels.slice(1).includes(label))
    return `This is the first time you’ve landed on ${label}, in ${total} check-ins.`

  const facts = []

  const mood = top(labels)
  if (mood && mood.count >= 3 && !HARD.has(mood.key) && mood.key !== 'neutral')
    facts.push(`You’ve landed on ${mood.key} more than anywhere else: ${mood.count} of your ${total} check-ins.`)

  const places = [noticedIn, ...rows.map(r => r.noticed_in)].filter(p => p && p !== 'unsure')
  const place  = top(places)
  if (places.length >= 5 && place?.count >= 3)
    facts.push(`You’ve noticed it ${NOTICED.find(p => p.key === place.key).past} most: ${place.count} of ${places.length} times.`)

  // Each guess sits on the check-in before the one it was about.
  const pairs = rows.map((r, i) => [r.guess_next_label, labels[i]]).filter(([g]) => g)
  if (pairs.length >= 5)
    facts.push(`You’ve guessed ${pairs.length} times. ${pairs.filter(([g, l]) => g === l).length} landed on the same feeling.`)

  return facts.length ? facts[total % facts.length] : null
}
