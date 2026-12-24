// How a finished kite flies. Everything follows from the kite's own proportions and the
// wind of the day, never from whether it fit a plan. Pure: time and wind are passed in.

import { PARTS, tolFor } from '../core/index.js'
import { seeded } from '../core/breather.js'

const TAU = Math.PI * 2
const clamp01 = (x) => Math.max(0, Math.min(1, x))

export const partsOf = (kite) => Object.fromEntries(PARTS.map((p) => [p, Math.max(0, kite?.[p] ?? 0)]))

// Four characters, one per part, each 0 to 1. They read shares, not seconds, so a small
// kite flies exactly as a full one of the same shape, and nothing grows past the caps.
export function traitsOf(kite) {
  const p = partsOf(kite)
  const whole = p.rest + p.in + p.pause + p.out
  if (!(p.in > 0 && p.out > 0)) return { loose: true, tail: 0.3, climb: 0.15, hang: 0, drift: 0.5, ms: p }
  return {
    loose: false,
    ms: p,                                           // for the word only; flight never reads seconds
    tail: clamp01((p.out / p.in - 0.6) / 1.3),       // a longer out-breath: a longer, slower tail
    climb: clamp01((p.in / p.out - 0.6) / 1.3),      // a longer in-breath: flies higher, nods
    hang: clamp01(p.pause / whole / 0.25),           // a wider pause: hangs nearly still
    drift: clamp01(p.rest / whole / 0.25),           // a wider rest: wanders further
  }
}

// One kite to stand for a round: the middle value of each part across its whole kites.
export function middleKite(kites) {
  const whole = kites.map(partsOf).filter((p) => p.in > 0 && p.out > 0)
  if (!whole.length) return partsOf(kites[0])
  const mid = (key) => { const v = whole.map((p) => p[key]).sort((a, b) => a - b); return v[Math.floor((v.length - 1) / 2)] }
  return { rest: mid('rest'), in: mid('in'), pause: mid('pause'), out: mid('out') }
}

export function meanTraits(list) {
  const out = { loose: false, tail: 0.3, climb: 0.3, hang: 0.2, drift: 0.2 }
  if (!list.length) return out
  for (const k of ['tail', 'climb', 'hang', 'drift']) out[k] = list.reduce((s, t) => s + t[k], 0) / list.length
  return out
}

// The wind of a day: the same for everyone who passes the same day number.
export function windOf(seed) {
  const r = seeded(seed)
  return { dir: r.chance(0.5) ? 1 : -1, strength: r.between(0.35, 1), gust: r.between(0, 1), phase: r.between(0, TAU) }
}
export const dayWind = (dayNumber) => windOf(Math.imul(dayNumber + 1, 2654435761))

// Six places on three arcs (three far, two between them, one near), so each kite has
// sky of its own. Kites made one after another are not neighbours.
export const FAN = [-0.44, 0.2, 0.42, -0.23, -0.02, 0.5]
export const REACH = [1, 0.68, 0.93, 0.7, 0.97, 0.45]

// Where a kite is at t seconds: `a` radians from straight up (downwind is the wind's
// side), `len` as a share of the line's reach, `rot` the kite's own lean.
export function flightPose(traits, wind, t, { slot = 0, amp = 1, pullX = 0, pullY = 0 } = {}) {
  const ph = wind.phase + slot * 2.399
  const period = 5 + 6 * traits.tail + 4 * traits.drift
  const wide = amp * (0.03 + 0.07 * traits.drift + 0.02 * wind.gust) * (1 - 0.75 * traits.hang)
  const swing = (at) => wide * (Math.sin(TAU * at / period + ph) + 0.35 * Math.sin(TAU * at / (period * 0.37) + ph * 1.7))
  const gust = amp * wind.gust * 0.07 * Math.sin(TAU * t / 17 + wind.phase)
  const lean = wind.dir * (0.32 + 0.2 * wind.strength)
  const a = lean + wind.dir * FAN[slot % 6] + wind.dir * gust + swing(t) + pullX * 0.35
  const bob = amp * (0.01 + 0.03 * (1 - traits.hang) * wind.strength) * Math.sin(TAU * t / (3.1 + 2 * traits.tail) + ph * 0.6)
  const len = (REACH[slot % 6] + 0.06 * traits.climb - 0.05 * traits.tail) * (1 + bob) * (1 - pullY * 0.12)
  return { a, len, rot: a + (swing(t) - swing(t - 0.35)) * 1.6 }
}

// The tail as points [along, across], in tail-units; the caller scales and turns them.
export function tailShape(traits, wind, t, { slot = 0, amp = 1, n = 9 } = {}) {
  const length = 0.5 + 1.3 * traits.tail
  const period = 1.6 + 2.8 * traits.tail
  const wide = (0.05 + 0.1 * (1 - traits.hang)) * (0.6 + 0.4 * wind.strength) * (0.35 + 0.65 * amp)
  const ph = wind.phase * 1.3 + slot * 1.7
  const pts = []
  for (let k = 0; k <= n; k++) {
    const s = k / n
    pts.push([s * length, wide * length * s * Math.sin(TAU * t / period - s * (3 + 2 * traits.tail) + ph)])
  }
  return pts
}

// The word for how a kite flies. Shares decide the flight; the word must also be true of
// the breath as a person would say it, so it reads seconds too (PLAYER_FIXES Y10):
//   square    all four parts alike, none under 1.5 s
//   hang      a wide pause: its share, and at least 1.5 s
//   drift     a wide rest: its share, and at least 1.5 s
//   tail      the out-breath the longer of the two breaths, beyond "alike"
//   climb     the in-breath the longer
//   steady    in and out alike. It says nothing about pause or rest.
//   streamer  let go before it was whole
// "alike" is the engine's own: within tolFor of the longer.
export const WIDE_MS = 1500
const alike = (a, b) => Math.abs(a - b) <= tolFor(Math.max(a, b))

export function flightWord(traits) {
  if (traits.loose) return 'streamer'
  const { rest, in: inn, pause, out } = traits.ms
  const all = [rest, inn, pause, out]
  if (Math.min(...all) >= WIDE_MS && alike(Math.max(...all), Math.min(...all))) return 'square'
  const even = alike(inn, out)
  const can = []
  if (traits.hang >= 0.6 && pause >= WIDE_MS) can.push(['hang', traits.hang])
  if (traits.drift >= 0.6 && rest >= WIDE_MS) can.push(['drift', traits.drift])
  if (!even) can.push(out > inn ? ['tail', Math.max(traits.tail, 0.5)] : ['climb', Math.max(traits.climb, 0.5)])
  can.sort((x, y) => y[1] - x[1])
  return can.length ? can[0][0] : 'steady'
}
