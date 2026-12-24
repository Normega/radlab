// The plan bells. Pitches, slow attack and long fall are the ones Kitewright settled:
// D major pentatonic, 0.12 s up, 2.2 s to fall by two thirds. Added here: quiet upper
// partials, more of them on the low bells, because a phone speaker has almost nothing
// below 400 Hz and the rest bell (165 Hz) would not be heard on one.

import { settle } from './dsp.js'
import { LEVELS } from './levels.js'

export const ATTACK = 0.12
export const FALL = 2.2
const LASTS = 8

// [times the pitch, level, fall in seconds]
const LOW = [[1, 1, FALL], [2.005, 0.34, 1.9], [3.01, 0.22, 1.4], [4.02, 0.1, 1], [5.43, 0.03, 0.6]]
const LOWER = [[1, 0.9, FALL], [2.005, 0.44, 1.9], [3.01, 0.34, 1.4], [4.02, 0.22, 1], [5.43, 0.07, 0.6]]
const HIGH = [[1, 1, FALL], [2.005, 0.18, 1.9], [3.01, 0.06, 1.3], [4.02, 0.02, 0.9]]

export const BELLS = {
  in: { hz: 293.66, partials: HIGH },
  pause: { hz: 369.99, partials: HIGH },
  out: { hz: 220, partials: LOW },
  rest: { hz: 164.81, partials: LOWER },
  stamp: { hz: 146.83, partials: LOWER },
}

export function makeBell(name, fs) {
  const { hz, partials } = BELLS[name]
  const x = new Float32Array(Math.round(LASTS * fs))
  for (const [times, level, fall] of partials) {
    const w = 2 * Math.PI * hz * times / fs
    const c = 2 * Math.cos(w)
    let y1 = 0, y2 = -Math.sin(w)
    const up = Math.round(ATTACK * fs)
    const r = Math.exp(-1 / (fall * fs))
    let g = 0
    for (let i = 0; i < x.length; i++) {
      g = i < up ? i / up : i === up ? 1 : g * r
      x[i] += y1 * g * level
      const y = c * y1 - y2; y2 = y1; y1 = y
    }
  }
  // The last second goes to nothing, so the end of the buffer is silent.
  const out = Math.round(fs)
  for (let i = 0; i < out; i++) x[x.length - 1 - i] *= (i / out) ** 2
  return settle(x, fs, name === 'stamp' ? LEVELS.stampBell : LEVELS.bell, -6)
}

// Kinds of round where a bell may ring. By heart and the last flight are flown from
// memory, and a level 1 shape has no plan to ring.
const RINGS = new Set(['plan', 'wind', 'cell', 'guided', 'flight', 'hidden', 'through', 'listen'])
export const mayRing = (spec) => RINGS.has(spec?.kind)

// The bells of one kite, from guideSchedule(). The plan starts on the player's own
// begin, so nothing rings there: a press never rings a bell. Then in, pause and out each
// ring as they start, and the low bell says the out-breath is over.
//   -> [{ bell, at }]   `at` in ms from begin
export function bellTimes({ turns, ms }) {
  return [...turns.filter((t) => t.at > 0 && t.ms > 0).map((t) => ({ bell: t.part, at: t.at })), { bell: 'rest', at: ms }]
}
