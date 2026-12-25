// ── An offer of support after repeated low check-ins ──────────────────────────
// ripple_spec.md §5, guardrail 5. A plain rule, not a prediction: after the third
// very low check-in in a row, the flow says it sounds like a challenging time,
// asks whether the person wants to talk to someone, and shows who only if they
// say yes (Norm, 2026-12-25).
//
// Nothing about it is stored: not that it was shown, and not the answer. When to
// offer again is worked out from the check-ins themselves.

import { daysAgo, dayKey } from './days.js'

export const LOW_RUN       = 3    // this many very low check-ins in a row...
export const RUN_MAX_DAYS  = 30   // ...the first and last at most this far apart
export const OFFER_GAP_DAYS = 7   // at most one offer a week while it stays low

// Nobody was offered anything before this shipped, so an earlier run of low
// check-ins must not count as "already offered this week".
export const OFFERED_SINCE = '2026-12-25'

// Very low = at or below the halfway point to the wheel's most unpleasant edge.
// (pos - neg) / 6 is composite_x: the 1-7 good/energised rating minus the 1-7
// on-edge rating. Someone sad and tense scores low; tense but excited does not.
export function isVeryLow(row) {
  return row.pos_rating != null && row.neg_rating != null && row.pos_rating - row.neg_rating <= -3
}

// `rows`: earlier check-ins, newest first, or null when they could not be read
// (then no offer: "a challenging time" is not something one check-in shows).
// `now`: { pos_rating, neg_rating } for the check-in just made.
export function shouldOfferSupport(rows, now, today = dayKey()) {
  if (!rows) return false
  const all = [...rows].reverse().concat({ ...now, local_date: today })
  let run = []
  let lastOffer = null
  let offer = false
  for (const r of all) {
    run = isVeryLow(r) ? [...run, r] : []
    const first = run[run.length - LOW_RUN]
    offer = !!first
      && daysAgo(first.local_date, r.local_date) <= RUN_MAX_DAYS
      && (lastOffer === null || daysAgo(lastOffer, r.local_date) >= OFFER_GAP_DAYS)
    if (offer && r.local_date >= OFFERED_SINCE) lastOffer = r.local_date
  }
  return offer
}

// All free, confidential and open 24 hours. Checked 2026-12-25 against 988.ca,
// good2talk.ca, and the U of T Student Life and UTM urgent-help pages.
export const SUPPORT_LINES = [
  {
    name: '9-8-8 Suicide Crisis Helpline',
    who:  'If you’re thinking about suicide, or worried about someone who is. Anyone in Canada.',
    links: [
      { label: 'Call 9-8-8', href: 'tel:988' },
      { label: 'Text 9-8-8', href: 'sms:988' },
    ],
  },
  {
    name: 'Good2Talk',
    who:  'For anything on your mind. College and university students in Ontario.',
    links: [
      { label: 'Call 1-866-925-5454', href: 'tel:+18669255454' },
      { label: 'Text GOOD2TALKON to 686868', href: 'sms:686868' },
    ],
  },
  {
    name: 'U of T Telus Health Student Support',
    who:  'Counselling in 146 languages. All U of T students.',
    links: [
      { label: 'Call 1-844-451-9700', href: 'tel:+18444519700' },
    ],
  },
]
