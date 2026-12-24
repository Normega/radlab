// How long "dizzy or short of air" stays within reach once a round is over (X13).
export const UNWELL_MS = 10 * 60000

// The last breath flown: { at, round, pressed }, or null. pressed: dizzy was said since.
export function lastBreath(facts) {
  const i = facts.findLastIndex((f) => f.type === 'kite' || f.type === 'time' || (f.type === 'script' && !!f.kite))
  if (i < 0) return null
  const { at, round = null } = facts[i]
  return { at, round, pressed: facts.slice(i + 1).some((f) => f.type === 'dizzy' || (f.type === 'ended' && f.how === 'dizzy')) }
}
