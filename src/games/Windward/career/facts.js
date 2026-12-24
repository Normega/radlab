// What is stored. A fact says one thing that happened: { id, at, tz, type, ... }. Facts are
// added, never changed or removed; counts, ranks, caps and what is open are worked out from
// them by derive(). Two devices that hold the same facts agree.
//
// Makers take a stamp first: fact.begun(stamp(), { ... }).
//
// A device may meet a type that only a newer version knows. Because it might be about safety,
// it closes planned rounds for the day it was written. A new type that is not about safety
// says so with `safe: true`.

import { RULES } from '../core/index.js'
import { LIMITS } from './limits.js'

// A stamp gives a new fact its id, time and zone. now, tz and newId are functions, because
// nothing in here reads a clock. latest: the newest fact's `at`, so that a clock set back a
// little cannot put a new fact before the old ones. One more than a day ahead was written
// under a wrong clock (F2) and is not followed, nor is any that would push the stamp that far.
export function createStamp({ now, tz, newId, latest = () => 0 }) {
  let last = 0
  return () => {
    const at = now()                                   // as it is: rounded, it could pass the limit by a hair
    const near = (t) => (t + 1 > at + LIMITS.WRONG_CLOCK_S * 1000 ? 0 : t + 1)
    last = Math.max(Math.round(at), near(latest()), near(last))
    return { id: newId(), at: last, tz: tz() }
  }
}

// What a kite fact keeps of a kite from round.result() or round.view().last.
const KITE = ['begin', 'end', 'ms', 'rest', 'in', 'pause', 'out', 'ended', 'scored', 'size', 'flags', 'success']
export const bare = (kite) => Object.fromEntries(KITE.map((k) => [k, kite[k] ?? null]))
const some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
const make = (type, body = (b) => b) => (stamp, data = {}) => ({ ...stamp, type, ...some(body(data)) })

export const fact = Object.freeze({
  // A round. `step` is what nextStep(), roundFor() or flightFor() gave.
  begun: make('begun', ({ round, step, spec = step.spec, size = step.size, control }) => ({
    round, key: step.key, spec, size, control, rules: RULES.version, script: step.script, nine: step.nine, which: step.which,
  })),
  kite: make('kite', ({ round, slot, kite, voice }) => ({ round, slot, kite: bare(kite), voice })),
  // Patterned breathing that no kite covers, in ms: whatever round.time().outside has grown by.
  time: make('time', ({ round, ms }) => ({ round, ms: Math.round(ms) })),
  call: make('call', ({ round, slot, value }) => ({ round, slot, value })),
  answer: make('answer', ({ round, slot, question, choice, right }) => ({ round, slot, question, choice, right })),
  // kites: round.kites. A press just after a kite can put it in doubt once it is stored.
  ended: make('ended', ({ round, how, kites = [] }) => {
    const followed = kites.flatMap((k, slot) => (k.flags?.followed ? [slot] : []))
    return { round, how, followed: followed.length ? followed : undefined }
  }),
  dizzy: make('dizzy', ({ round = null }) => ({ round })),
  // line: 'calm' (tense to relaxed) | 'energy' (drowsy to alert). when: 'before' | 'after'.
  // value: 0 to 100, or null for "prefer not to answer".
  rating: make('rating', ({ round, line, when, value }) => ({ round, line, when, value })),

  // Everything else a player does.
  // F1, F3, F7, F8. F7 keeps its one kite, which counts toward nothing (R15). It sits on this
  // fact, and not on one of its own, so that an older version simply does not see it.
  script: make('script', ({ step, kite }) => ({ step, kite: kite ? bare(kite) : undefined })),
  fly: make('fly', () => ({})),                                // "fly today's kites" was pressed
  skip: make('skip', () => ({ what: 'own' })),
  size: make('size', ({ size, from }) => ({ size, from })),    // from: meeting | smaller | list
  offer: make('offer', ({ level, answer }) => ({ level, answer })),
  open: make('open', ({ level }) => ({ level })),
  pass: make('pass', ({ list }) => ({ list })),                // the nine breaths begin
  aside: make('aside', ({ cell }) => ({ cell })),
  pick: make('pick', ({ which, cell }) => ({ which, cell })),  // which: calm | lively. cell or null
  quickerOn: make('quickerOn', () => ({})),
  seen: make('seen', ({ what }) => ({ what })),
  setting: make('setting', ({ name, value }) => ({ name, value })), // voice, captions, dial, reminder
  account: make('account', () => ({})),
  // F2: write it when state.clock is not null. One settles every fact that is ahead by then.
  // spans: the stretches of time they were written in, [[from, to], ...].
  clock: make('clock', ({ from, past, spans }) => ({ from, past, spans })),
})

// F7. The note a page keeps while someone is breathing, outside the facts:
//   { round, slot, size, at, kind: 'kite' | 'run', run }   at: when it began, on the store's clock
// run: ms of a way in before the kite that is not yet a `time` fact. On the next start this
// makes the facts the page did not live to write. Clear the note once they are added.
export function factsFromAir(stamp, note, state) {
  const r = note && state.rounds.find((x) => x.id === note.round)
  const s = stamp()
  if (!r || !Number.isFinite(note.at) || note.at > s.at || r.ended) return []
  const most = LIMITS.AIR_MAX_S * 1000
  const ms = Math.min(most, s.at - note.at)
  const at = note.at + ms
  const inKite = note.kind !== 'run'
  if (inKite && (note.slot !== r.kites.length || r.kites.length >= r.need)) return []     // it was written after all
  const run = inKite ? (note.run > 0 ? Math.min(most, note.run) : 0) : ms
  const out = run && r.patterned ? [fact.time({ ...s, at }, { round: note.round, ms: run })] : []
  if (!inKite) return out
  const kite = { begin: 0, end: ms, ms, ended: 'gone', scored: false, size: note.size ?? r.size, flags: {} }
  return [...out, fact.kite({ ...(out.length ? stamp() : s), at }, { round: note.round, slot: note.slot, kite })]
}
