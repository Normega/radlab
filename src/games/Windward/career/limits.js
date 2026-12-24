// Every number of a career, in one place. A round's own numbers are in core/rules.js.
// Names and values are RULES_OPEN_PLAY.md's; N1 to N5 wait for an answer.

export const LIMITS = Object.freeze({
  version: 'career-2',
  DAILY_SIX: 6,            // R44, N2
  FLIGHT_EXTRA: 2,         // R46, N1
  QUICKER_PER_DAY: 2,      // R45
  QUICKER_GAP_S: 600,
  PATTERNED_S_PER_DAY: 720, // R47, N2: the same number as core's caps.load
  BREAK_S: 20,             // R50
  REST_S: 600,             // S3: after a dizzy press nothing breathes for this long
  RESUME_WINDOW_S: 1800,   // R11
  DAY_GAP_S: 14400,        // F1: a new day waits this long after the last planned round or dizzy press
  WRONG_CLOCK_S: 86400,    // F2: a fact this far ahead was written under a wrong clock
  AIR_MAX_S: 30,           // F7: the most a kite lost with its page is taken to have breathed
  DAY_TURNS_AT: 4,         // R12, local time
  OWN_MIN_MEDIAN_S: 3.0,   // R26, N3
  OWN_MIN_KITES: 4,        // F11: finished kites an own round needs
  OPENER_MIN_KITES: 3,     // F13: and one that opens a half of the nine
  EXPLORE_PER_DAY: 6,      // R52
  DAILY_ROUND_RESERVE: 1,  // R55: step 3 leaves this many for the daily round
  TIRED_ROW_AFTER: 3,      // R22
  N_MIN: 5000,             // R33: the pace the nine breaths are built on, ms
  N_MAX: 7300,
  QUICKER_SAID_TO: 0.3,    // S12: "a little quicker than your own" is said up to this much
  S1_RATING: true,         // R14, N4. Off for testers until the ethics ruling allows it
  ENDING_CLOSES_DAY: true, // R74, N5
})

// Successful rounds on one row (draft 8 §6a).
export const RANKS = Object.freeze([
  ['novice', 1], ['apprentice', 3], ['adept', 10], ['expert', 25], ['veteran', 50], ['master', 100], ['grandmaster', 1000],
].map(([id, at]) => Object.freeze({ id, at })))

// -> { id, next: { id, more } }   id is null at 0, next is null at the top
export function rankOf(count) {
  const next = RANKS.find((r) => count < r.at)
  return { id: RANKS.findLast((r) => count >= r.at)?.id ?? null, next: next ? { id: next.id, more: next.at - count } : null }
}
