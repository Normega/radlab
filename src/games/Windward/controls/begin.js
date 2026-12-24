// Two pads and a begin press. The engine already knows its kites; this adds what every
// control owes a round (tries.js): presses made with no begin are breathing too, so
// they open a run, and a person who never gets a kite is told how and then paused.

import { RULES } from '../core/index.js'
import { aboutBreath, createTries } from './tries.js'
import { createTips } from './tips.js'

export function createBegin(round) {
  const tries = createTries(round)
  const tips = createTips()
  let stray = null                                     // a press with no kite open: { pad, from, to }
  let before = null                                    // the pad of the one before it
  let wasOpen = false

  function tick(t) {
    tips.tick(t)
    if (wasOpen && !round.kiteOpen) {                  // a kite has closed
      const last = round.kites.at(-1)
      if (last.ended === 'flown') { tries.clear(); tips.flown(last) }
      else if (['idle', 'held'].includes(last.ended)) tries.miss()
      stray = before = null
      tries.end(last.end)
    }
    wasOpen = round.kiteOpen
    if (!stray) return
    const end = stray.to === null ? stray.from + RULES.caps.heldKey : stray.to + RULES.caps.still
    if (t < end && !round.over) return
    if (stray.to === null) tries.miss()
    stray = before = null
    tries.end(Math.min(t, end))
  }
  const own = {
    advance(t) { tick(t); round.advance(t); tick(t) },
    begin(t) {
      tick(t)
      if (tries.paused) return
      round.begin(t)
      if (round.kiteOpen) {
        stray = before = null
        if (tips.tip === 'outFirst') tips.clear()
      }
      tick(t)
    },
    press(pad, t, opt) {
      tick(t)
      if (tries.paused) return
      const waiting = !round.kiteOpen && round.view(t).state === 'wait'
      if (waiting) { tries.open(t); stray = { pad, from: t, to: null } }
      if (waiting || round.kiteOpen) tips.press(pad, t, { early: waiting })
      round.press(pad, t, opt)
    },
    release(pad, t, opt) {
      tick(t)
      round.release(pad, t, opt)
      if (opt?.how !== 'forced') {
        tips.release(pad, t)
        if (stray?.pad === pad && stray.to === null) tips.set('outFirst')   // a tap too: begin is what is missing
      }
      if (stray?.pad !== pad || stray.to !== null) return
      stray.to = t
      if (t - stray.from < RULES.input.slipHold) return
      if (pad === 'in' || before === 'out') tries.miss()   // in and then out is one breath
      before = pad
      if (tries.paused) { stray = before = null; tries.end(t) }
    },
    letGo(why, t) {
      tick(t)
      round.letGo(why, t)
      stray = before = null
      wasOpen = false
      tries.end(t)
      tries.clear()
      tips.clear()
    },
    get tip() { return tips.tip },
    view(t) {
      const v = round.view(t)
      return { ...v, howTo: tries.howTo, paused: tries.paused, tip: ['wait', 'kite'].includes(v.state) ? tips.tip : null, cue: v.state === 'wait' ? aboutBreath(v.cue) ?? v.cue : v.cue }
    },
  }
  return Object.assign(Object.create(round), own)
}
