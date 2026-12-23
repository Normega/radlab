// A round in play. Feed it presses with their own timestamps and tell it the time;
// ask it what to show. It keeps no clock and reads none, so a person, a test and
// the synthetic breather all use the same calls, and a slow screen cannot change
// a result: deadlines fall at their exact times, however late advance() is called.

import { RULES } from './rules.js'
import { createReader, readLog } from './input.js'
import { KINDS, planFor, judgeRound, fitOf, uncleanBy, canStillEarn } from './scoring.js'
import { guideSchedule, guideAt } from './guide.js'

export const LIVE_RULES = { two: 'twoPads', one: 'oneButtonOrder' }

// Own kites are free breathing. Everything with a plan or a rule is patterned.
export const isPatterned = (spec) => KINDS[spec.kind].patterned

// `caps` can be changed only so that tests can show what the real ones prevent.

// One page load's allowance. Rounds add their patterned time to it as they go.
// To carry on after a reload, pass the saved patternedMs back in.
export function createLoad({ patternedMs = 0, dizzy = false, caps = RULES.caps } = {}) {
  return {
    patternedMs,
    dizzy,
    endForDizzy() { this.dizzy = true },
    // null, or why a round may not start: a full-length one has to fit (D59).
    blocks(spec) {
      if (!isPatterned(spec)) return null
      if (this.dizzy) return 'dizzy'
      return this.patternedMs + caps.round > caps.load ? 'load' : null
    },
  }
}

// An event can reach the page after the frame that follows it. Deadlines wait this
// long before they are acted on, so a press just before one still counts.
const GRACE_MS = 50

export function createRound({ spec, size = 'full', control = 'two', load = createLoad(), caps = RULES.caps }) {
  const rule = LIVE_RULES[control]
  if (!rule) throw new Error(`windward: no control ${control}`)
  planFor(spec, size)                                  // throws if there is no such round
  const blocked = load.blocks(spec)
  if (blocked) throw new Error(`windward: this round may not start (${blocked})`)

  const patterned = isPatterned(spec)
  const slots = RULES.SLOTS_PER_ROUND
  const startSize = size
  const log = []
  const reader = createReader(rule, { size })
  const down = new Set()
  let clock = -Infinity                                // time already settled
  let spent = 0                                        // patterned ms in kites that have closed
  let counted = 0                                      // kites already added to it
  let endedBy = null
  let nudge = null                                     // a pad pressed with no kite open

  const write = (e) => { log.push(e); reader.push(e); tally() }
  function tally() {
    for (; counted < reader.kites.length; counted++) {
      if (!patterned) continue
      spent += reader.kites[counted].ms
      load.patternedMs += reader.kites[counted].ms
    }
    if (!endedBy && !reader.open && reader.kites.length >= slots) endedBy = 'flown'
  }

  // The next moment something happens by itself, or null.
  function nextDue(t) {
    const kite = reader.open
    if (!kite) return null
    const r = reader.read(t)
    const due = []
    if (r.outEnd !== null) due.push({ t: r.outEnd + RULES.input.slipGap, settle: true })
    if (r.held) {
      const part = r.phase === 'in' || r.phase === 'out' ? r.parts[r.phase] : 0
      due.push({ t: Math.min(t + caps.heldKey - part, r.heldSince + caps.heldKey), why: 'held' })
    } else due.push({ t: r.quietSince + caps.idle, why: 'idle' })
    if (patterned) {
      const room = Math.min(caps.round - spent, caps.load - load.patternedMs)
      due.push({ t: kite.first + room, why: 'cap' })
    }
    return due.reduce((a, b) => (b.t < a.t ? b : a))
  }
  function settleTo(t) {
    while (!endedBy) {
      const due = nextDue(Math.max(clock, reader.open?.begin ?? -Infinity, log.at(-1)?.t ?? -Infinity))
      if (!due || due.t > t) break
      clock = Math.max(clock, due.t)
      if (due.settle) { reader.settle(due.t); tally() }
      else {
        write({ t: Math.max(due.t, log.at(-1).t), type: 'close', why: due.why })
        if (due.why === 'cap') endedBy = 'cap'
      }
    }
  }
  // Late events are moved up to the last thing already decided, and say by how much.
  function stamp(t) {
    const at = Math.round(t)
    settleTo(at)
    const from = Math.max(at, clock, log.at(-1)?.t ?? -Infinity)
    return from > at ? { t: from, late: from - at } : { t: from }
  }

  // After the sixth kite presses are still written down: with one button, the breath
  // that shows a kite was split comes after it.
  const closedToInput = () => endedBy && endedBy !== 'flown'

  // What a begin press would do now: 'begin' a kite, start it 'over', or nothing (null).
  function beginIs(t) {
    if (endedBy || down.size) return null
    const phase = reader.open ? reader.read(t).phase : 'done'
    return phase === 'done' ? 'begin' : phase === 'rest' ? 'over' : null
  }

  const round = {
    spec,
    control,
    get over() { return endedBy !== null },
    get kiteOpen() { return !!reader.open },

    advance(t) { settleTo(Math.floor(t) - GRACE_MS) },

    // Starts a kite, or in the rest starts the open one over at no cost. The moment the
    // out-breath is let go is early enough. Anywhere else it does nothing, and says so.
    begin(t) {
      const at = stamp(t)
      if (beginIs(at.t) === null) { round.note('ignored', t); return }
      nudge = null
      write({ ...at, type: 'begin' })
    },
    press(pad, t, { how } = {}) {
      if (down.has(pad)) return
      const at = stamp(t)
      down.add(pad)
      if (closedToInput()) return
      if (!reader.open) nudge = 'beginFirst'
      write({ ...at, type: 'press', pad, ...(how && { how }) })
    },
    release(pad, t, { how } = {}) {
      if (!down.delete(pad)) return
      const at = stamp(t)
      if (closedToInput()) return
      write({ ...at, type: 'release', pad, ...(how && { how }) })
    },
    // Something the person did that changes nothing but should be on record.
    note(what, t, { pad, how } = {}) {
      const at = stamp(t)
      if (!closedToInput()) write({ ...at, type: 'note', what, ...(pad && { pad }), ...(how && { how }) })
    },
    // Let the open kite go, unscored; the round waits for the next begin.
    letGo(why, t) {
      const at = stamp(t)
      if (!endedBy) write({ ...at, type: 'close', why })
    },
    setSize(to, t) {
      planFor(spec, to)
      const at = stamp(t)
      if (endedBy || to === size) return
      size = to
      write({ ...at, type: 'size', size })
    },
    // End the round now. 'dizzy' also ends patterned play for this load, and is
    // recorded even when it comes just after the last kite.
    end(why, t) {
      if (why === 'dizzy') load.endForDizzy()
      const at = stamp(t)
      if (endedBy && why !== 'dizzy') return
      write({ ...at, type: 'close', why })
      endedBy = why
    },

    view(t) {
      const kite = reader.open
      const at = Math.max(Math.floor(t), log.at(-1)?.t ?? -Infinity)
      const r = kite && reader.read(at)
      const { marks: all, earned, kites } = judgeRound(spec, reader.kites)
      const marks = kites.length && kites.at(-1).size !== size ? [] : all
      const left = Math.max(0, slots - reader.kites.length)
      return {
        state: endedBy ? 'over' : kite ? 'kite' : 'wait',
        endedBy,
        phase: r ? r.phase : null,                     // rest | in | pause | out | done
        parts: r ? r.parts : null,                     // ms so far
        bead: kite && KINDS[spec.kind].bead ? guideAt(guideSchedule(spec.row, size), at - kite.begin) : null,
        cue: cueFor(r, kites),
        beginIs: beginIs(at),
        last: kites[kites.length - 1] ?? null,
        used: slots - left,                            // kites closed so far, of six
        size, marks, earned,
        cannotEarn: earned === false && !canStillEarn(marks, left),
      }
    },
    result: () => ({ ...replayRound({ spec, size: startSize, control, log, endedBy }), log: [...log], patternedMs: spent }),
  }

  function cueFor(r, kites) {
    const { clean } = RULES
    const plan = planFor(spec, size)
    const past = (part, limit) => r.parts[part] >= (plan ? Math.min(plan[part] + caps.cueAfter, limit) : limit)
    if (r?.phase === 'pause' && past('pause', caps.still)) return 'breatheOut'
    if (r?.phase === 'rest' && past('rest', caps.still)) return 'breatheIn'
    if ((r?.phase === 'in' || r?.phase === 'out') && past(r.phase, clean.breathMax)) return 'letGo'
    if (!r && !endedBy && nudge) return nudge
    const quick = (k) => k.ended === 'flown' && patterned &&
      (plan ? fitOf(k, planFor(spec, k.size)).fast : uncleanBy(k).includes('wholeShort'))
    if (kites.length >= 2 && kites.slice(-2).every(quick)) return 'slower'
    if (!r && ['idle', 'held'].includes(kites.at(-1)?.ended)) return 'kiteLetGo'
    return null
  }
  return round
}

// Read a saved round again, under its own input rule or any other.
export function replayRound({ spec, size, control, log, endedBy }, rule = LIVE_RULES[control]) {
  const { kites: read, outside } = readLog(log, rule, { size })
  const { kites, marks, earned } = judgeRound(spec, read)
  return { spec, size, control, rule, endedBy, kites, marks, earned, outside }
}
