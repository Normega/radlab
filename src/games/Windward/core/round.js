// A round in play. Feed it presses with their own timestamps and tell it the time;
// ask it what to show. It keeps no clock and reads none, so a person, a test and
// the synthetic breather all use the same calls, and a slow screen cannot change
// a result: deadlines fall at their exact times, however late advance() is called.

import { RULES } from './rules.js'
import { createReader, readLog } from './input.js'
import { KINDS, planFor, rowFor, slotsOf, judgeRound, slotMarks, callsOf, isShort, fitOf, uncleanBy, canStillEarn } from './scoring.js'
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

// The game's allowance: one local day's, worked out from stored facts (R47, R48). A round
// may start while any time is left. The kite that uses it up is flown and scored, and the
// round ends after it ('time').
export function createDay({ patternedMs = 0, dizzy = false, caps = RULES.caps } = {}) {
  return {
    ...createLoad({ patternedMs, dizzy, caps }),
    wholeKites: true,
    blocks(spec) {
      if (!isPatterned(spec)) return null
      if (this.dizzy) return 'dizzy'
      return this.patternedMs >= caps.load ? 'time' : null
    },
  }
}

// An event can reach the page after the frame that follows it. Deadlines wait this
// long before they are acted on, so a press just before one still counts.
const GRACE_MS = 50

// kites: the ones already flown, when a round goes on after the page was closed (R11).
export function createRound({ spec, size = 'full', control = 'two', load = createLoad(), caps = RULES.caps, kites: before = [] }) {
  const rule = LIVE_RULES[control]
  if (!rule) throw new Error(`windward: no control ${control}`)
  planFor(spec, size)                                  // throws if there is no such round
  const blocked = load.blocks(spec)
  if (blocked) throw new Error(`windward: this round may not start (${blocked})`)

  const kind = KINDS[spec.kind]
  const { patterned } = kind
  const slots = slotsOf(spec)
  if (before.length >= slots) throw new Error('windward: this round has been flown')
  const startSize = size
  const log = []
  const reader = createReader(rule, { size, slots, before })
  const down = new Set()
  let clock = -Infinity                                // time already settled
  let spent = 0                                        // patterned ms in kites that have closed
  let spentBefore = 0                                  // ...in the first of two rounds flown together
  let counted = before.length                          // kites already added to it
  let endedBy = null
  let left = false                                     // over, whatever is still unanswered
  const calls = {}                                     // by slot
  const answers = {}                                   // by slot, or 'round'
  let nudge = null                                     // a pad pressed with no kite open

  before.forEach((k, slot) => {
    if (k.call) calls[slot] = k.call
    if (patterned) spent += k.ms
    if (slot === RULES.SLOTS_PER_ROUND - 1) spentBefore = spent
  })

  const write = (e) => { log.push(e); reader.push(e); tally() }
  function tally() {
    const fresh = counted < reader.kites.length
    for (; counted < reader.kites.length; counted++) {
      if (patterned) {
        spent += reader.kites[counted].ms
        load.patternedMs += reader.kites[counted].ms
      }
      if (counted === RULES.SLOTS_PER_ROUND - 1) spentBefore = spent
    }
    if (endedBy || reader.open) return
    if (reader.kites.length >= slots) endedBy = 'flown'
    else if (fresh && patterned && load.wholeKites && load.patternedMs >= caps.load) endedBy = 'time'
    else if (fresh && kind.floor) {
      const recent = reader.kites.slice(-RULES.cell.quickRun)
      if (recent.length === RULES.cell.quickRun && recent.every(isShort)) endedBy = 'quick'
    }
  }

  const known = () => reader.kites.map((k, slot) => ({ ...k, ...(calls[slot] && { call: calls[slot] }) }))
  // The slot whose kite is waiting to be called, or null. Only the last one can be.
  function toCall() {
    const slot = reader.kites.length - 1
    return kind.hidden && !reader.open && !left && endedBy !== 'stop' && reader.kites[slot]?.scored && !calls[slot] ? slot : null
  }
  // What is still to be asked: slots, or 'round' for the one question of a story. Asked when
  // the kites are done or the player ends the round, never after a cap or dizzy (L26).
  function toAnswer() {
    if (!kind.asks || left || !['flown', 'stop'].includes(endedBy) || toCall() !== null) return []
    if (spec.programme === 'serial') return answers.round ? [] : ['round']
    return reader.kites.flatMap((k, slot) => (k.scored && !answers[slot] ? [slot] : []))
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
      const flown = spec.rounds > 1 && reader.kites.length >= RULES.SLOTS_PER_ROUND ? spent - spentBefore : spent
      const room = Math.min(caps.round - flown, load.wholeKites ? Infinity : caps.load - load.patternedMs)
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
    if (endedBy || down.size || toCall() !== null) return null
    const phase = reader.open ? reader.read(t).phase : 'done'
    if (reader.open && phase === 'done' && kind.hidden) return null   // it is called first
    return phase === 'done' ? 'begin' : phase === 'rest' ? 'over' : null
  }

  const round = {
    spec,
    control,
    // Nothing more to do: the kites are flown, called and, in listening rounds, answered.
    get over() { return endedBy !== null && toCall() === null && toAnswer().length === 0 },
    get kiteOpen() { return !!reader.open },
    // The kites that have closed, judged: what to store as each one lands. result() is for
    // a round that is over; during one it counts the kite in the air as unfinished.
    get kites() { return judgeRound(spec, known(), answers).kites },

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
    // Cells and flights have a pace instead of a size: nothing changes there.
    setSize(to, t) {
      if (!kind.sized) { round.note('ignored', t); return }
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
      // Ending a listening round goes on to its questions. Ending it there leaves them.
      left = why !== 'stop' || !kind.asks || !!endedBy
      if (endedBy && why !== 'dizzy') return
      write({ ...at, type: 'close', why })
      endedBy = why
    },

    // Hidden rounds: how close the last kite felt, 1 to 6. It must come before the next begin.
    call(value, t) {
      const at = stamp(t)
      const slot = toCall()
      if (slot === null || !Number.isInteger(value) || value < 1 || value > 6) return
      calls[slot] = value
      write({ ...at, type: 'call', slot, value })
    },
    // Listening rounds: was the question on this slot's passage, or on the 'round', right?
    answer(slot, right, t, { choice } = {}) {
      const at = stamp(t)
      if (!toAnswer().includes(slot)) return
      answers[slot] = { right: !!right, ...(choice !== undefined && { choice }) }
      write({ ...at, type: 'answer', slot, ...answers[slot] })
    },

    view(t) {
      const kite = reader.open
      const at = Math.max(Math.floor(t), log.at(-1)?.t ?? -Infinity)
      const r = kite && reader.read(at)
      // A kite not called yet has closed and used its slot, but nothing is said about it.
      const waiting = toCall()
      const asks = toAnswer()
      const flown = waiting === null ? known() : known().slice(0, waiting)
      const { marks: all, hopes, earned, earnedSlot, heldSlot, kites } = judgeRound(spec, flown, answers)
      const sameSize = !reader.kites.length || reader.kites.at(-1).size === size
      const marks = sameSize ? all : []
      const left = Math.max(0, slots - flown.length)
      const slot = Math.min(waiting ?? reader.kites.length, slots - 1)
      const plan = planFor(spec, size, slot)
      return {
        state: waiting !== null ? 'call' : asks.length ? 'ask' : endedBy ? 'over' : kite ? 'kite' : 'wait',
        endedBy,
        phase: r ? r.phase : null,                     // rest | in | pause | out | done
        parts: r ? r.parts : null,                     // ms so far
        slot,                                          // the kite in hand or next, from 0
        row: rowFor(spec, slot),                       // and the name of its plan
        plan,                                          // its four numbers, or null
        show: {                                        // what may be drawn (R1)
          kite: !kind.hidden || (!kite && waiting === null),
          ghost: !!plan && (kind.ghost === 'always' || (kind.ghost === 'after' && !kite && waiting === null && flown.length > 0)),
        },
        watch: kind.watch && !endedBy ? `${rowFor(spec, slot)}:${size}` : null,  // run the bead once when this changes (R38)
        toCall: waiting,                               // slot, from 0, or null
        toAnswer: asks,                                // slots, or ['round']
        bead: kite && kind.bead ? guideAt(guideSchedule(plan), at - kite.begin) : null,
        cue: cueFor(r, kites),
        beginIs: beginIs(at),
        last: kites[kites.length - 1] ?? null,
        used: Math.min(slots, reader.kites.length),    // kites closed so far, of six
        size, marks, earned,
        cannotEarn: earned === false && heldSlot === null && !canStillEarn(sameSize ? hopes : [], left),
        slots: slotMarks(spec, kites),                 // one mark for each of the six (R68)
        earnedSlot,                                    // where the stamp lands, or null
        heldSlot,                                      // where it waits for the answers (L21)
        calls: callsOf(spec, kites),
      }
    },
    result: () => ({
      ...replayRound({ spec, size: startSize, control, log, endedBy, before }), log: [...log], patternedMs: spent,
      ...(before.length && { before }),
    }),
  }

  function cueFor(r, kites) {
    const { clean } = RULES
    const plan = planFor(spec, size, Math.min(reader.kites.length, slots - 1))
    const past = (part, limit) => r.parts[part] >= (plan ? Math.min(plan[part] + caps.cueAfter, limit) : limit)
    if (r?.phase === 'pause' && past('pause', caps.still)) return 'breatheOut'
    if (r?.phase === 'rest' && past('rest', caps.still)) return 'breatheIn'
    if ((r?.phase === 'in' || r?.phase === 'out') && past(r.phase, clean.breathMax)) return 'letGo'
    if (!r && !endedBy && nudge) return nudge
    const quick = (k, slot) => k.ended === 'flown' && patterned &&
      (plan ? fitOf(k, planFor(spec, k.size, slot)).fast || (kind.floor && isShort(k)) : uncleanBy(k).includes('wholeShort'))
    if (kites.length >= 2 && [-2, -1].every((n) => quick(kites.at(n), kites.length + n))) return 'slower'
    if (!r && ['idle', 'held'].includes(kites.at(-1)?.ended)) return 'kiteLetGo'
    return null
  }
  return round
}

// Read a saved round again, under its own input rule or any other.
export function replayRound({ spec, size, control, log, endedBy, before = [] }, rule = LIVE_RULES[control]) {
  const { kites: read, outside } = readLog(log, rule, { size, slots: slotsOf(spec), before })
  const said = (type, slot) => log.find((e) => e.type === type && e.slot === slot)
  const told = read.map((k, slot) => {
    const call = said('call', slot)
    return call ? { ...k, call: call.value } : k
  })
  const answers = Object.fromEntries(log.filter((e) => e.type === 'answer').map(({ slot, right, choice }) => [slot, { right, ...(choice !== undefined && { choice }) }]))
  const { kites, marks, earned, earnedSlot, heldSlot } = judgeRound(spec, told, answers)
  const calls = callsOf(spec, kites)
  return {
    spec, size, control, rule, endedBy, kites, marks, earned, earnedSlot, outside,
    ...(calls && { calls }), ...(KINDS[spec.kind].asks && { answers, heldSlot }),
  }
}
