// Two controls that hold nothing through a breath. Both mark moments, so both tell the
// flow of an in-breath only when it ends: a person who stops marking has not lost a kite.

import { RULES } from '../core/index.js'

const BOUNCE_MS = 80

// ── four taps: dropped ──────────────────────────────────────────────────────
// Not offered to anyone. Kept so that bench.mjs can go on showing why.
// One tap each time the breath stops or starts. The first tap is the end of an
// out-breath, then: in starts, in ends, out starts, out ends and the next kite starts.
// Blind spot: taps all look alike. One left out or one too many and every part after
// it is another part's length, until the person stops for the rest limit.
export function createTaps(flow) {
  let next = 'outEnd'
  let last = -Infinity
  const due = () => (flow.mode === 'away' ? 'outEnd' : next)
  return {
    get next() { return due() },
    tap(t) {
      if (t - last < BOUNCE_MS) return
      last = t
      flow.advance(t)
      const now = due()
      if (now === 'outEnd' && flow.mode !== 'kite') { flow.joinAt(t); next = 'inStart' }
      else if (now === 'inStart') { flow.press('in', t); next = 'inEnd' }
      else if (now === 'inEnd') { flow.release('in', t); next = flow.mode === 'kite' ? 'outStart' : 'inStart' }
      else if (now === 'outStart') { flow.press('out', t); next = 'outEnd' }
      else { flow.release('out', t); next = flow.outDone ? 'inStart' : 'outStart' }
    },
  }
}

// ── a touch at each turn ────────────────────────────────────────────────────
// A finger rests on the glass while the breath is still, and is off it while the breath
// moves: down as the breath stops, up as it goes on. A quick turn is a tap. The top of
// the breath and the bottom have a pad each, so one left out is seen at the next.
// Blind spots: touching the wrong pad; a stray touch, which is a turn like any other.
export function createTouches(flow) {
  let outFrom = null
  let inFrom = null
  let inMs = 0
  const on = new Set()
  let lifted = null                                    // the last touch: { where, t }
  let brief = 0                                        // breaths under a second, in a row

  // A quick touch is right here. What is wrong is touches with no breath between them.
  function look(where, t) {
    if (!lifted || on.size) return
    const gap = t - lifted.t
    const again = lifted.where === where
    if (gap >= RULES.clean.breathMin) {
      brief = 0
      if (!again) flow.tell(null)
    } else if (again || gap < RULES.input.slipHold || ++brief > 1) flow.tell('hold')
  }
  return {
    down(where, t) {
      flow.advance(t)
      look(where, t)
      on.add(where)
      if (where === 'bottom') {
        if (flow.mode === 'kite' && outFrom !== null) { flow.release('out', t); outFrom = null; return }
        if (flow.mode === 'kite') flow.miss(t)
        flow.joinAt(t)
      } else if (flow.inPending) {
        inMs = t - inFrom
        flow.release('in', t)
      } else if (flow.mode === 'kite' && outFrom !== null && t - outFrom > 1.6 * inMs) {
        flow.miss(t)                                   // a whole turn went by unmarked
        outFrom = null
      } else if (flow.mode === 'away') flow.lone(t)
    },
    up(where, t) {
      flow.advance(t)
      on.delete(where)
      lifted = { where, t }
      if (where === 'bottom') {
        if (flow.outDone || (flow.mode === 'rest' && !flow.inPending)) { flow.press('in', t); inFrom = t }
      } else if (flow.mode === 'kite' && outFrom === null) { flow.press('out', t); outFrom = t }
      if (flow.mode !== 'kite') outFrom = null
    },
  }
}
