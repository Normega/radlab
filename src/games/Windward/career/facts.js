// What is stored. A fact says one thing that happened: { id, at, tz, type, ... }. Facts are
// added, never changed or removed; counts, ranks, caps and what is open are worked out from
// them by derive(). Two devices that hold the same facts agree.
//
// Makers take a stamp first: fact.begun(stamp(), { ... }).

// A stamp gives a new fact its id, time and zone. now, tz and newId are functions, because
// nothing in here reads a clock. latest: the state's `latest`, so that a clock set back
// cannot put a new fact before the old ones.
export function createStamp({ now, tz, newId, latest = () => 0 }) {
  let last = 0
  return () => {
    last = Math.max(Math.round(now()), latest() + 1, last + 1)
    return { id: newId(), at: last, tz: tz() }
  }
}

// What a kite fact keeps of a kite from round.result() or round.view().last.
const KITE = ['begin', 'end', 'ms', 'rest', 'in', 'pause', 'out', 'ended', 'scored', 'size', 'flags', 'success']
const bare = (kite) => Object.fromEntries(KITE.map((k) => [k, kite[k] ?? null]))
const some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
const make = (type, body = (b) => b) => (stamp, data = {}) => ({ ...stamp, type, ...some(body(data)) })

export const fact = Object.freeze({
  // A round. `step` is what nextStep(), roundFor() or flightFor() gave.
  begun: make('begun', ({ round, step, spec = step.spec, size = step.size, control }) => ({
    round, key: step.key, spec, size, control, script: step.script, nine: step.nine, which: step.which,
  })),
  kite: make('kite', ({ round, slot, kite, voice }) => ({ round, slot, kite: bare(kite), voice })),
  call: make('call', ({ round, slot, value }) => ({ round, slot, value })),
  answer: make('answer', ({ round, slot, question, choice, right }) => ({ round, slot, question, choice, right })),
  // kites: round.kites. A press just after a kite can put it in doubt once it is stored.
  ended: make('ended', ({ round, how, kites = [], log }) => {
    const followed = kites.flatMap((k, slot) => (k.flags?.followed ? [slot] : []))
    return { round, how, followed: followed.length ? followed : undefined, log }
  }),
  dizzy: make('dizzy', ({ round = null }) => ({ round })),
  // line: 'calm' (tense to relaxed) | 'energy' (drowsy to alert). when: 'before' | 'after'.
  // value: 0 to 100, or null for "prefer not to answer".
  rating: make('rating', ({ round, line, when, value }) => ({ round, line, when, value })),

  // Everything else a player does.
  script: make('script', ({ step }) => ({ step })),            // F1, F3, F7, F8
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
})
