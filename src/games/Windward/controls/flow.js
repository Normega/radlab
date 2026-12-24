// Kites without a begin press. createFlow wraps a round and offers the same calls, so
// a page cannot tell the difference. An out-breath is the way in: the first one held
// is a run-in, and the moment it ends is where the first kite starts. From then on the
// end of each out-breath closes one kite and starts the next.
//
// Resting between kites costs nothing. The engine is told of a kite only once the next
// in-breath has begun, with its true start time. If none comes within restMax the
// kite is put away: no slot is used and no time is counted, however many ordinary
// breaths follow. The way back is the way in: an out-breath.
// Blind spot: an ordinary breath that is over inside restMax, followed by a press of
// "breathe in" instead of "breathe out", is read as one long rest.
//
// Presses may be told late, as movement needs a moment to be sure of a turn. They
// count at the time given, as long as they come in order.
//
// In rounds that ask something after a kite, nothing starts until it is answered; then
// the way in is an out-breath again.
//
// mode: 'away'   nothing under way: waiting for an out-breath
//       'runIn'  that out-breath
//       'rest'   the breath is out; the kite is drawn, the engine does not know yet
//       'kite'   the engine has the kite

import { KINDS, RULES, guideAt, guideSchedule, planFor } from '../core/index.js'

const { slipGap, slipHold } = RULES.input

// lag: how late an in-breath may be told. lazyIn: wait for the end of the in-breath
// before telling the engine, for controls that cannot see a person stop.
export function createFlow(round, { restMax = RULES.caps.still, lag = 0, lazyIn = false } = {}) {
  let mode = 'away'
  let lastOut = null                                   // when the last out-breath ended
  let runFrom = null
  let inAt = null                                      // an in-breath the engine has not heard of
  let doneAt = null                                    // the out-breath was let go; a slip may still take it back
  let crossed = null                                   // "in" pressed while "out" is still held
  let outHeld = false
  let nudge = false
  const aside = { runIns: 0, putAway: 0, inFirst: 0, notes: 0 }

  const kind = KINDS[round.spec.kind]
  const mayStart = (t) => round.view(t).state === 'wait'
  const reset = () => { mode = 'away'; inAt = doneAt = crossed = lastOut = null }
  // The engine keeps its own count of what is held, and refuses a kite while anything is.
  const held = new Set()
  const tell = (type, pad, t, opt) => { if (type === 'press') held.add(pad); else held.delete(pad); round[type](pad, t, opt) }
  const free = (t) => { for (const pad of [...held]) tell('release', pad, t, { how: 'forced' }) }
  const restFrom = (t) => { lastOut = t; inAt = null; mode = 'rest'; nudge = false }

  // An out-breath already let go is a whole kite, and closing it at that moment keeps
  // the engine's clock there, so the next kite can start where this one ended.
  function close() {
    const at = doneAt
    doneAt = null
    round.letGo('flown', at)
    if (mayStart(at)) restFrom(at); else reset()
  }
  function commit() {
    round.begin(lastOut)
    tell('press', 'in', inAt)
    inAt = null
    mode = 'kite'
  }
  function turnAt(at) {                                // the thumb on "in" meant it
    crossed = null
    outHeld = false
    tell('release', 'out', at)
    doneAt = at
    close()
    if (mode === 'rest') inAt = at
  }
  const phase = (t) => round.view(t).phase

  function tick(t) {
    if (mode === 'kite') {
      if (!round.kiteOpen) { free(t); reset() }        // the engine let it go: a cap
      else if (crossed !== null && t - crossed >= slipHold) turnAt(crossed)
      else if (doneAt !== null && t - doneAt >= slipGap) close()
    }
    if (mode !== 'rest') return
    if (inAt !== null) {
      if (!lazyIn && t - inAt >= slipHold) commit()
      else if (t - inAt > RULES.clean.breathMax) { reset(); aside.putAway++ }
    } else if (t - lastOut > restMax + lag) { reset(); aside.putAway++ }
  }

  const beadAt = (plan, ms) => (kind.bead && plan ? guideAt(guideSchedule(plan), ms) : null)
  // The kite after this one, while the engine still has this one open.
  const nextBead = (v, ms) => (kind.hidden || v.used + 1 >= v.slots.length ? null : beadAt(planFor(round.spec, v.size, v.slot + 1), ms))

  const flow = {
    before: null,                                      // called with the time, ahead of every advance
    aside,
    get spec() { return round.spec },
    get control() { return round.control },
    get mode() { return mode },
    get inPending() { return mode === 'rest' && inAt !== null },
    get outDone() { return doneAt !== null },
    get over() { return round.over },
    get kiteOpen() { return mode === 'rest' || round.kiteOpen },

    advance(t) { flow.before?.(t); tick(t); round.advance(t) },
    begin() {},

    press(pad, t, opt) {
      tick(t)
      if (round.over) return
      if (pad === 'out') {
        outHeld = true
        if (mode === 'kite') { doneAt = null; tell('press', 'out', t, opt); return }
        inAt = null
        runFrom = t
        mode = 'runIn'
      } else if (mode === 'kite') {
        if (doneAt !== null) { close(); if (mode === 'rest') inAt = t }
        else if (outHeld && phase(t) === 'out') crossed = t
        else tell('press', 'in', t, opt)
      } else if (mode === 'rest') inAt ??= t
      else if (mode === 'runIn') { restFrom(t); inAt = t }
      else { aside.inFirst++; nudge = mayStart(t) }
    },
    release(pad, t, opt) {
      tick(t)
      if (pad === 'out') {
        const was = outHeld
        outHeld = false
        if (mode === 'kite' && crossed !== null) turnAt(crossed)
        else if (mode === 'kite') {
          tell('release', 'out', t, opt)
          if (was && phase(t) === 'done') doneAt = t
        } else if (mode === 'runIn') {
          if (!mayStart(t)) reset()
          else if (t - runFrom >= slipHold) { restFrom(t); aside.runIns++ }
          else if (lastOut !== null && t - lastOut <= restMax) mode = 'rest'   // a tap
          else reset()
        }
      } else if (mode === 'kite') {
        if (crossed !== null) crossed = null           // a stray touch, or a tap
        else tell('release', 'in', t, opt)
      } else if (mode === 'rest' && inAt !== null) {
        if (t - inAt >= slipHold) { commit(); tell('release', 'in', t, opt) }
        else { inAt = null; if (outHeld) mode = 'runIn' }
      }
    },
    // The breath is out at t, and the next kite starts there: for controls that mark it.
    joinAt(t) {
      tick(t)
      if (!mayStart(t)) return
      restFrom(t)
      aside.runIns++
    },
    // A note later than the moment a kite starts would push that start along, so in
    // the rest it is only counted.
    note(what, t, opt) {
      if (mode === 'kite' && doneAt === null) round.note(what, t, opt)
      else aside.notes++
    },
    letGo(why, t) {
      tick(t)
      if (doneAt !== null) close()
      if (round.kiteOpen) round.letGo(why, t)
      free(t)
      reset()
      nudge = false
    },
    call(value, t) { tick(t); round.call(value, t) },
    answer(slot, right, t, opt) { tick(t); round.answer(slot, right, t, opt) },
    setSize(to, t) {
      tick(t)
      if (doneAt !== null) close()
      round.setSize(to, t)
      if (mode === 'kite' && !round.kiteOpen) { free(t); reset() }
    },
    end(why, t) {
      tick(t)
      if (doneAt !== null) close()
      round.end(why, t)
      reset()
    },

    view(t) {
      const v = { ...round.view(t), beginIs: null, joining: mode === 'runIn' }
      if (v.state !== 'wait' && v.state !== 'kite') return v
      if (mode === 'kite') return doneAt === null ? v : { ...v, bead: nextBead(v, t - doneAt) }
      if (mode !== 'rest') return { ...v, cue: nudge ? 'joinOut' : v.cue }
      const at = Math.floor(t)
      const rest = Math.max(0, (inAt ?? at) - lastOut)
      const planned = v.plan?.rest ?? Infinity
      return {
        ...v,
        state: 'kite',
        phase: inAt === null ? 'rest' : 'in',
        parts: { rest, in: inAt === null ? 0 : Math.max(0, at - inAt), pause: 0, out: 0 },
        bead: beadAt(v.plan, at - lastOut),
        show: { kite: !kind.hidden, ghost: !!v.plan && kind.ghost === 'always' },
        cue: inAt === null && rest >= Math.min(planned + RULES.caps.cueAfter, restMax) ? 'breatheIn' : null,
      }
    },
    result: () => ({ ...round.result(), aside: { ...aside } }),
  }
  return flow
}
