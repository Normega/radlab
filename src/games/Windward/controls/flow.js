// Kites without a begin press. createFlow wraps a round and offers the same calls, so
// a page cannot tell the difference. An out-breath is the way in: the first one held
// is a run-in, and the moment it ends is where the first kite starts. From then on the
// end of each out-breath closes one kite and starts the next.
//
// Resting between kites uses no slot. The engine is told of a kite only once the next
// in-breath has begun, with its true start time. If none comes within restMax the
// kite is put away, and however many ordinary breaths follow, nothing is counted. The
// way back is the way in: an out-breath. The time from the first press of a run until
// it is put away does count, whether or not a kite came of it (tries.js).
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
import { aboutBreath, createTries } from './tries.js'
import { createTips } from './tips.js'

const { slipGap, slipHold } = RULES.input

// lag: how late an in-breath may be told. lazyIn: wait for the end of the in-breath
// before telling the engine, for controls that cannot see a person stop. Such a control
// marks the breath and holds nothing, so it gives its own tips.
export function createFlow(round, { restMax = RULES.caps.still, lag = 0, lazyIn = false } = {}) {
  let mode = 'away'
  let lastOut = null                                   // when the last out-breath ended
  let runFrom = null
  let inAt = null                                      // an in-breath the engine has not heard of
  let doneAt = null                                    // the out-breath was let go; a slip may still take it back
  let crossed = null                                   // "in" pressed while "out" is still held
  let outHeld = false
  let nudge = null                                     // a cue about pressing
  let fresh = false                                    // no kite has come of this run yet
  let stray = null                                     // "in" with nothing under way: { from, to }
  const tries = createTries(round)
  const tips = createTips()
  // Marks are far apart, so a control made of them waits a whole breath for the next.
  const quietMax = (lazyIn ? RULES.clean.breathMax : restMax) + lag
  const aside = { runIns: 0, putAway: 0, inFirst: 0, notes: 0 }

  const kind = KINDS[round.spec.kind]
  const mayStart = (t) => round.view(t).state === 'wait'
  // The engine keeps its own count of what is held, and refuses a kite while anything is.
  const held = new Set()
  const tell = (type, pad, t, opt) => { if (type === 'press') held.add(pad); else held.delete(pad); round[type](pad, t, opt) }
  const free = (t) => { for (const pad of [...held]) tell('release', pad, t, { how: 'forced' }) }
  const restFrom = (t) => { lastOut = t; inAt = null; mode = 'rest'; nudge = null }
  // Nothing is under way any more, and the run is over.
  const reset = (t) => { mode = 'away'; inAt = doneAt = crossed = lastOut = stray = null; free(t); tries.end(t) }
  const putAway = (t, missed) => { aside.putAway++; if (missed) tries.miss(); reset(t) }

  // An out-breath already let go is a whole kite, and closing it at that moment keeps
  // the engine's clock there, so the next kite can start where this one ended.
  function close() {
    const at = doneAt
    doneAt = null
    round.letGo('flown', at)
    tries.clear()
    if (!lazyIn) tips.flown(round.kites.at(-1))
    fresh = false
    free(at)                                           // a thumb still on "in" has nothing more to say
    if (mayStart(at)) restFrom(at); else reset(at)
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
  // A whole in-breath with no kite to it. The run waits a little for what comes next.
  function strayDone(from, t, missed) {
    if (missed) tries.miss()
    stray = { from, to: t }
    if (tries.paused) reset(t)
  }
  const phase = (t) => round.view(t).phase

  function tick(t) {
    tips.tick(t)
    if (mode !== 'kite' && tries.running && round.over) { reset(t); return }
    if (mode === 'kite') {
      if (!round.kiteOpen) {                           // the engine let it go: a cap
        if (!round.over) tries.miss()
        reset(round.kites.at(-1)?.end ?? t)
      }
      else if (crossed !== null && t - crossed >= slipHold) turnAt(crossed)
      else if (doneAt !== null && t - doneAt >= slipGap) close()
    }
    if (mode === 'rest') {
      if (inAt === null) { if (t - lastOut > restMax + lag) putAway(lastOut + restMax + lag, fresh) }
      else if (!lazyIn && t - inAt >= slipHold) commit()
      else if (t - inAt > RULES.clean.breathMax) putAway(inAt + RULES.clean.breathMax, fresh)
    } else if (mode === 'runIn') {
      const end = runFrom + RULES.caps.heldKey
      if (t >= end) { tries.miss(); reset(end); nudge = 'kiteLetGo' }
    } else if (stray) {
      const end = stray.to === null ? stray.from + RULES.caps.heldKey : stray.to + quietMax
      if (t >= end) { if (stray.to === null) tries.miss(); reset(end) }
    }
  }
  // A cue late in a hold with no kite to it, as the engine gives for one that has.
  const heldLong = (v, from, t) => t - from >= Math.min((v.plan?.out ?? Infinity) + RULES.caps.cueAfter, RULES.clean.breathMax)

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
    get kites() { return round.kites },
    get begun() { return round.begun },
    get tip() { return tips.tip },
    tell(tip) { tips.set(tip) },                       // what only the control can see
    time: (t) => round.time(t),
    get kiteOpen() { return mode === 'rest' || round.kiteOpen },

    advance(t) { flow.before?.(t); tick(t); round.advance(t) },
    begin() {},

    press(pad, t, opt) {
      tick(t)
      if (round.over || tries.paused) return
      if (!lazyIn && (mode !== 'away' || mayStart(t))) tips.press(pad, t, { early: pad === 'in' && mode === 'away' })
      if (pad === 'out') {
        outHeld = true
        if (mode === 'kite') { doneAt = null; tell('press', 'out', t, opt); return }
        if (!mayStart(t)) return
        tries.open(t)
        if (mode === 'away') { fresh = true; lastOut = null }
        inAt = stray = null
        if (lastOut === null || t - lastOut >= slipGap) runFrom = t
        mode = 'runIn'
      } else if (mode === 'kite') {
        if (doneAt !== null) { close(); if (mode === 'rest') inAt = t }
        else if (outHeld && phase(t) === 'out') crossed = t
        else tell('press', 'in', t, opt)
      } else if (mode === 'rest') inAt ??= t
      else if (mode === 'runIn') { if (t - runFrom >= slipHold) { restFrom(t); inAt = t } }
      else if (mayStart(t)) {
        aside.inFirst++
        nudge = 'joinOut'
        tries.open(t)
        stray = { from: t, to: null }
      }
    },
    release(pad, t, opt) {
      tick(t)
      if (opt?.how !== 'forced') tips.release(pad, t)
      if (pad === 'out') {
        const was = outHeld
        outHeld = false
        if (mode === 'kite' && crossed !== null) turnAt(crossed)
        else if (mode === 'kite') {
          tell('release', 'out', t, opt)
          if (was && phase(t) === 'done') doneAt = t
        } else if (mode === 'runIn') {
          if (t - runFrom >= slipHold) {
            // an out-breath straight after another: the kite between them never came
            if (fresh && lastOut !== null && runFrom > lastOut) tries.again()
            restFrom(t)
            aside.runIns++
            if (tries.paused) reset(t)
          }
          else if (lastOut !== null && t - lastOut <= restMax) mode = 'rest'   // a tap
          else reset(t)
        }
      } else if (mode === 'kite') {
        if (crossed !== null) crossed = null           // a stray touch, or a tap
        // a late lift belongs to the kite that is done, and must not push the next one along
        else tell('release', 'in', doneAt ?? t, opt)
      } else if (mode === 'rest' && inAt !== null) {
        if (t - inAt >= slipHold) { commit(); tell('release', 'in', t, opt) }
        else { inAt = null; if (outHeld) mode = 'runIn' }
      } else if (stray?.to === null) strayDone(stray.from, t, t - stray.from >= slipHold)
    },
    // The breath is out at t, and the next kite starts there: for controls that mark it.
    joinAt(t) {
      tick(t)
      if (!mayStart(t) || tries.paused) return
      tries.open(t)
      if (tips.tip === 'outFirst') tips.clear()
      if (mode === 'rest' && fresh) tries.again()
      if (tries.paused) { reset(t); return }
      if (mode === 'away') fresh = true
      stray = null
      restFrom(t)
      aside.runIns++
    },
    // A mark that fits nothing under way: breathing along all the same.
    lone(t) {
      tick(t)
      if (mode !== 'away' || !mayStart(t) || tries.paused) return
      tries.open(t)
      nudge = 'joinOut'
      tips.set('outFirst')
      strayDone(t, t, true)
    },
    // The control saw a turn go by unmarked: the kite cannot be finished.
    miss(t) {
      if (round.kiteOpen) round.letGo('missed', t)
      tries.miss()
      reset(t)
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
      reset(t)
      nudge = null
      tries.clear()
      tips.clear()
    },
    call(value, t) { tick(t); round.call(value, t) },
    answer(slot, right, t, opt) { tick(t); round.answer(slot, right, t, opt) },
    setSize(to, t) {
      tick(t)
      if (doneAt !== null) close()
      round.setSize(to, t)
      if (mode === 'kite' && !round.kiteOpen) reset(t)
    },
    end(why, t) {
      tick(t)
      if (doneAt !== null) close()
      round.end(why, t)
      reset(t)
    },

    view(t) {
      const v = { ...round.view(t), beginIs: null, joining: mode === 'runIn', howTo: tries.howTo, paused: tries.paused, tip: tips.tip }
      if (v.state !== 'wait' && v.state !== 'kite') return { ...v, tip: null }
      if (mode === 'kite') return doneAt === null ? v : { ...v, bead: nextBead(v, t - doneAt) }
      const breath = aboutBreath(v.cue)
      if (mode === 'runIn') return { ...v, cue: heldLong(v, runFrom, t) ? 'letGo' : breath }
      if (mode === 'away') return { ...v, cue: stray?.to === null && heldLong(v, stray.from, t) ? 'letGo' : breath ?? nudge ?? v.cue }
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
        cue: inAt === null && rest >= Math.min(planned + RULES.caps.cueAfter, restMax) ? 'breatheIn' : breath,
      }
    },
    result: () => ({ ...round.result(), aside: { ...aside } }),
  }
  return flow
}
