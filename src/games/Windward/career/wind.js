// The daily round (R56 to R59): drawn from the date, the same for everyone, then fitted to
// the plans a player has earned.

import { calendar } from './days.js'

export const PLAN_ORDER = Object.freeze(['even', 'longTail', 'tallTop', 'rightWing', 'leftWing', 'square'])

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const seedOf = (day) => { const c = calendar(day); return c.year * 10000 + c.month * 100 + c.day }

// Six from a list, never the same twice running.
export function drawSix(plans, seed) {
  const r = mulberry32(seed)
  const out = [plans[Math.floor(r() * plans.length)]]
  while (out.length < 6) {
    const rest = plans.filter((p) => p !== out.at(-1))
    out.push(rest[Math.floor(r() * rest.length)])
  }
  return out
}

export const baseSequence = (day) => drawSix(PLAN_ORDER, seedOf(day))

const walk = (from, ok) => {
  const start = PLAN_ORDER.indexOf(from)
  for (let n = 0; n < PLAN_ORDER.length; n++) {
    const plan = PLAN_ORDER[(start + n) % PLAN_ORDER.length]
    if (ok(plan)) return plan
  }
  return null
}

export function fitSequence(base, earned) {
  const out = []
  for (const plan of base) out.push(walk(plan, (p) => earned.includes(p) && p !== out.at(-1)))
  return out
}

export const windOf = (day, earned) => fitSequence(baseSequence(day), earned)
export const heartPlanOf = (day, earned) => walk(baseSequence(day)[0], (p) => earned.includes(p))
// From the day after the ending, odd days are flown by heart.
export const dailyKind = (day, endedDay) => (endedDay !== null && day > endedDay && day % 2 !== 0 ? 'heartDay' : 'wind')
