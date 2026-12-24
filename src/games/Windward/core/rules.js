// Every number the game decides with, in one place. Times are whole milliseconds.
// Change a value and you change what a past log means, so bump `version` too:
// results carry it, and a log is always re-read under the version it names.
//
// Sources: breath_training_achievements.md draft 8 (§2, §3, §3a, §7), the W
// decisions, kitewright_design.md (D44-D59), and M0_BRIEF.md for the input rules.
// Names in capitals are the ones in RULES_OPEN_PLAY.md's list, in the units they say.

import { MERGE_GAP_MS, MIN_HOLD_MS } from '../../Kite/breathShapes.js'

export const PARTS = ['rest', 'in', 'pause', 'out']

const deepFreeze = (o) => {
  Object.values(o).forEach((v) => { if (v && typeof v === 'object') deepFreeze(v) })
  return Object.freeze(o)
}

export const RULES = deepFreeze({
  // windward-1  also a log that names no version: the slow kite has no top.
  // windward-2  the slow kite has a top (SAFETY_CHANGES.md).
  // windward-3  a pause or rest counts from 0.1 s, not 0.3 s (N6, Norm, 24 December 2026).
  // Nothing else a log is scored by has changed; scoring.js reads each under its own.
  version: 'windward-3',

  input: {
    slipGap: MERGE_GAP_MS,   // a lift shorter than this, on the same side, is a slip
    slipHold: MIN_HOLD_MS,   // a hold shorter than this is a tap, not a breath
    turnGap: 80,             // one button, by order: the shortest gap that can be the turn
    turnHold: 1000,          // ...after a hold at least this long
    followOn: 1500,          // a press this soon after a kite, with no begin, puts the kite in doubt
  },

  // A clean kite. Safety limits: they never scale with size, and nothing with a rule
  // is earned outside them. wholeMin is draft 8's floor, and Norm has not ruled on it:
  // 15 to 20 breaths a minute, which is ordinary, falls below it. So own rounds are
  // not judged by it, or by anything (RULES_OPEN_PLAY.md R26, N3).
  // partMin lets an ordinary turn of 0.2 to 0.3 s count; partMinWas is for older logs.
  clean: { partMin: 100, partMinWas: 300, breathMin: 1000, breathMax: 9000, stillMax: 4000, wholeMin: 4000 },
  OWN_MIN_MEDIAN_S: 3.0,   // proposed for own rounds; only reported so far

  tol: { floor: 600, share: 0.2, zero: 500 },
  longer: { ratio: 1.5, gap: 1000 },
  fast: 0.7,                                          // of the plan, for in + out and the whole
  slowWhole: { full: 10000, medium: 8000, small: 6000 },
  slowTop: 15000,          // a longer whole breath is not a success (S9)
  square: { min: 2000, max: 4000 },

  SLOTS_PER_ROUND: 6,      // any kite that closes uses one, scored or not (R4)
  window: { last: 5, need: 4 },
  // The nine breaths and their flights: a floor under the whole breath, and how many
  // in a row under it end the round (draft 8 §8a).
  cell: { wholeMin: 3500, quickRun: 3 },
  // Two kites in a row bring a line (S5, S6): a whole breath quicker than 20 a minute; or,
  // where a plan holds still this long, a pause or rest under this share of it.
  tooQuick: 3000,
  air: { stillFrom: 1500, share: 0.5 },
  callMin: 4,              // a call from 1 to 6 says "it fit" from here up (R85)
  BREAK_S: 20,
  DAY_TURNS_AT: 4,         // o'clock, local time

  // Preselect from C0, the median whole breath of own kites 2 to 6.
  size: { fullFrom: 5500, mediumFrom: 4500, firstKite: 2, minKites: 3, fallback: 'medium' },

  // rest / in / pause / out. Draft 8 writes plans as in / pause / out / rest.
  plans: {
    even: {
      full: { rest: 500, in: 5000, pause: 500, out: 5000 },
      medium: { rest: 500, in: 4000, pause: 500, out: 4000 },
      small: { rest: 500, in: 3000, pause: 500, out: 3000 },
    },
    longTail: {
      full: { rest: 500, in: 4000, pause: 500, out: 6000 },
      medium: { rest: 500, in: 3200, pause: 500, out: 4800 },
      small: { rest: 500, in: 2400, pause: 500, out: 3600 },
    },
    tallTop: {
      full: { rest: 500, in: 6000, pause: 500, out: 4000 },
      medium: { rest: 500, in: 4800, pause: 500, out: 3200 },
      small: { rest: 500, in: 3600, pause: 500, out: 2400 },
    },
    rightWing: {
      full: { rest: 500, in: 4000, pause: 2500, out: 4000 },
      medium: { rest: 500, in: 3200, pause: 2000, out: 3200 },
      small: { rest: 500, in: 2400, pause: 1500, out: 2400 },
    },
    leftWing: {
      full: { rest: 2500, in: 4000, pause: 500, out: 4000 },
      medium: { rest: 2000, in: 3200, pause: 500, out: 3200 },
      small: { rest: 1500, in: 2400, pause: 500, out: 2400 },
    },
    square: {
      full: { rest: 3000, in: 3000, pause: 3000, out: 3000 },
      medium: { rest: 2500, in: 2500, pause: 2500, out: 2500 },
      small: { rest: 2000, in: 2000, pause: 2000, out: 2000 },
    },
  },

  caps: {
    still: 4000,             // no plan asks for a longer pause or rest; a longer one earns nothing
    heldKey: 12000,          // a key held this long lets the kite go, unscored
    idle: 10000,             // so does this long inside a kite with nothing pressed
    round: 180000,           // patterned breathing in one round
    load: 720000,            // and in one page load
    cueAfter: 2000,          // "whenever you're ready" shows this long past a planned part
  },
})

export const SIZES = ['full', 'medium', 'small']
// Level 1's rows, apart from "your own kite", which has no rule.
export const RULE_ROWS = ['even', 'slow', 'longTail', 'tallTop', 'rightWing', 'leftWing', 'square', 'matched']

export const planOf = (id, size) => {
  const plan = RULES.plans[id]?.[size]
  if (!plan) throw new Error(`windward: no plan ${id} at size ${size}`)
  return plan
}

export const wholeOf = (parts) => PARTS.reduce((sum, p) => sum + (parts[p] ?? 0), 0)
