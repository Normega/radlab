// What to say at once to someone who has just pressed in a way that cannot work (Y2 in
// the player fixes). It sees every press and gives one word:
//
//   'hold'      the last press was too short to be a breath: at once when it was a tap,
//               and at the second in a row when it was under a second
//   'outFirst'  a breath in is being held, and nothing has been started for it to join
//
// What each means to a player differs with the control; the words belong to the page. A
// tip goes with the next good press: one as long as the shortest breath, or for
// 'outFirst' the start of a real way in.

import { RULES } from '../core/index.js'

const { slipGap, slipHold } = RULES.input
const BREATH = RULES.clean.breathMin

export function createTips() {
  let tip = null
  let brief = 0                                        // presses in a row under a second
  const down = {}                                      // pad -> { from, alone, early }
  const last = {}                                      // pad -> its last press { from, to }

  function tick(t) {
    for (const { from, early } of Object.values(down)) {
      if (early && t - from >= slipHold) tip = 'outFirst'
      else if (!early && (t - from >= BREATH || (tip === 'outFirst' && t - from >= slipHold))) tip = null
    }
  }
  return {
    get tip() { return tip },
    tick,
    // early: nothing is under way that this press could be part of
    press(pad, t, { early = false } = {}) {
      tick(t)
      const was = last[pad]
      // a short lift in a real hold is a slip: the hold goes on
      const goesOn = was && t - was.to < slipGap && was.to - was.from >= slipHold
      down[pad] = { from: goesOn ? was.from : t, alone: !Object.keys(down).length, early }
    },
    release(pad, t) {
      tick(t)
      const hold = down[pad]
      if (!hold) return
      delete down[pad]
      last[pad] = { from: hold.from, to: t }
      const ms = t - hold.from
      if (ms < slipHold) { if (hold.alone) tip = 'hold' }   // with the other pad held it is only a stray touch
      else if (!hold.early) {
        brief = ms < BREATH ? brief + 1 : 0
        if (brief > 1) tip = 'hold'
      }
    },
    // For what a control sees by itself, and no press shows.
    set(to) { tip = to },
    clear() { tip = null; brief = 0 },
    // A kite made of taps is no reason to stop saying so.
    flown(kite) { if (kite.in >= BREATH && kite.out >= BREATH) { tip = null; brief = 0 } },
  }
}
