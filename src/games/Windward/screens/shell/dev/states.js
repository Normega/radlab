// Places to jump to. Each is played there by the career's own synthetic player, so it is a
// state the game can really be in, never one written by hand. Pure: give it a start time.

import { planFor, wholeOf } from '../../../core/index.js'
import { createPlayer } from '../../../career/player.js'
import { fact, questionStep } from '../../../career/index.js'

const round = (test) => (s, step) => step?.type === 'round' && test(step, s)
const type = (t) => (s, step) => step?.type === t

// until(state, step): stop here. home: a place to look around, not a round about to start. Then `more(player)` may add to it.
export const STATES = [
  { id: 'new', label: 'first visit', until: () => true },
  { id: 'first', label: 'first round (F2)', until: round((r) => r.script === 'F2') },
  { id: 'meeting', label: 'the meeting (F3)', until: type('meeting') },
  { id: 'even', label: 'even kite, first (F4)', until: round((r) => r.script === 'F4') },
  { id: 'slow', label: 'slow kite, first (F5)', until: round((r) => r.script === 'F5') },
  { id: 'guided', label: 'guided round (F6)', until: round((r) => r.script === 'F6') },
  { id: 'lastKite', label: 'one kite on your own (F7)', until: type('lastKite') },
  { id: 'closing', label: 'first closing (F8)', until: type('closing') },
  { id: 'home', label: 'home, first day', home: true, until: (s) => s.script.done },
  { id: 'level1', label: 'level 1, day 2', home: true, until: (s) => s.script.done && s.day.begun === 0 },
  { id: 'offer2', label: 'offer: level 2', until: (s, step) => step?.type === 'offer' && step.level === 2 },
  { id: 'level2', label: 'level 2, first round', until: round((r) => r.level === 2) },
  { id: 'changing', label: 'level 2, changing wind', until: round((r) => r.key === '2.changing') },
  { id: 'nineOffer', label: 'offer: the nine breaths', until: type('nineOffer') },
  { id: 'nine', label: 'nine breaths, own round', until: round((r) => r.nine?.opener) },
  { id: 'cell', label: 'nine breaths, a cell', until: round((r) => r.nine && !r.nine.opener) },
  { id: 'quicker', label: 'nine breaths, a quicker cell', until: round((r) => r.spec.kind === 'cell' && r.row.endsWith('quicker')) },
  { id: 'picks', label: 'the picks', until: type('picks') },
  { id: 'level3', label: 'level 3, first round', until: round((r) => r.level === 3) },
  { id: 'gate', label: 'home with both flights', home: true, until: (s) => s.picks.lively && s.day.begun === 0 },
  { id: 'offerHeart', label: 'offer: by heart', until: (s, step) => step?.type === 'offer' && step.level === 'heart' },
  { id: 'heart', label: 'by heart, first round', until: round((r) => r.level === 'heart') },
  { id: 'lastFlight', label: 'the last flight', until: round((r) => r.row === 'lastFlight') },
  { id: 'ending', label: 'the ending', until: type('ending') },
  { id: 'after', label: 'the day after', home: true, until: (s) => s.ended && s.levels[4].open && s.day.begun === 0 },
  { id: 'wind', label: "today's wind", until: round((r) => r.key === 'day.wind') },
  { id: 'heartDay', label: 'by heart of the day', until: round((r) => r.key === 'day.heartDay') },
  { id: 'level4', label: 'level 4, first round', until: round((r) => r.level === 4) },
  { id: 'offer5', label: 'offer: level 5', until: (s, step) => step?.type === 'offer' && step.level === 5 },
  { id: 'level5', label: 'level 5, first round', until: round((r) => r.level === 5) },
  { id: 'frames', label: 'level 5, six scenes', until: round((r) => r.level === 5 && r.spec.programme === 'frames') },
  { id: 'waiting', label: 'level 5, a question waiting', until: round((r) => r.level === 5), more: leaveAQuestion },
  { id: 'relayed', label: 'the last scene', until: type('relayed') },
  { id: 'cap', label: 'six rounds used', until: type('cap') },
  { id: 'six', label: 'home, after the six', home: true, until: (s) => s.script.done && s.day.sixLeft === 0 && 'cap' in s.seen },
  { id: 'dizzy', label: 'home, after dizzy', home: true, until: (s) => s.script.done && s.day.begun === 1, more: (p) => p.add(fact.dizzy(p.stamp())) },
  { id: 'quickerOff', label: 'quicker breaths off', until: round((r) => r.spec.kind === 'cell' && r.row.endsWith('quicker')), more: dizzyInAQuickerOne },
  { id: 'dailyOnly', label: 'one of the six left', until: (s, step) => step?.type === 'round' && s.daily.open && s.day.sixLeft === 1 },
]

class Here extends Error {}

// -> { facts, now }. start: local midnight of the first day. Every hour below is local.
export function reach(id, { start, tz, seed = 11 }) {
  const target = STATES.find((s) => s.id === id)
  if (!target) throw new Error(`windward dev: no state ${id}`)
  if (id === 'new') return { facts: [], now: start + 9 * 3600000 }
  let last = null
  let there = false
  const player = createPlayer(seed, {
    start,
    traits: { skill: (spec) => (spec.kind === 'own' ? null : 0.9), listens: 0.95 },
    habits: { tz: () => tz, skipsOwn: 0.7 },
    watch: ({ state, step }) => {
      last = step ?? null
      if (!there && state && target.until(state, last)) { there = true; throw new Here() }
    },
  })
  for (let day = 0; day < 200; day++) {
    try { player.playDay() } catch (e) {
      if (!(e instanceof Here)) throw e
      target.more?.(player, last)
      return arrived(player)
    }
    // A new morning, before anything is flown.
    try { player.wait(Math.max(0, start + (day + 1) * 86400000 + 8 * 3600000 - player.now)) } catch (e) { if (!(e instanceof Here)) throw e }
    if (target.until(player.state, null)) { there = true; return arrived(player) }
  }
  throw new Error(`windward dev: ${id} was not reached`)
}

// The player above knows no scenes. Those of levels it has already been through were seen.
function arrived(player) {
  const { state } = player
  const been = (id) => state.rounds.some((r) => r.key === id || r.key.startsWith(`${id}.`))
  const saw = (what) => player.add(fact.seen(player.stamp(), { what }))
  for (const [level, before] of [[2, 1], [3, 2], ['heart', 3], [5, 4]]) if (state.levels[level].open) saw(`close.${before}`)
  for (const level of [2, 3, 'heart', 4, 5]) if (been(level)) saw(`open.${level}`)
  if (been('guided')) saw('open.guided')
  if (state.ended && state.rounds.some((r) => r.day > state.endedDay)) saw('open.after')
  if (state.rounds.some((r) => r.nine)) saw('open.nine')
  if (been('heart.lastFlight')) saw('open.lastFlight')
  return { facts: [...player.facts], now: player.now + 1000 }
}

// Six kites flown and called in a story round, the page gone before the question.
function leaveAQuestion(p, step) {
  const at = p.stamp()
  p.add(fact.begun(at, { round: 'dev-waiting', step, control: 'two' }))
  for (let slot = 0; slot < 6; slot++) {
    const plan = planFor(step.spec, step.size, slot)
    p.wait(12000)
    p.add(fact.kite(p.stamp(), { round: 'dev-waiting', slot, kite: { begin: 0, end: 0, ms: wholeOf(plan), ...plan, ended: 'flown', scored: true, size: step.size, flags: {}, success: true } }))
    p.add(fact.call(p.stamp(), { round: 'dev-waiting', slot, value: 5 }))
  }
  p.add(fact.ended(p.stamp(), { round: 'dev-waiting', how: 'left' }))
  p.wait(60000)
  if (!questionStep(p.state)) throw new Error('windward dev: no question was left')
}
function dizzyInAQuickerOne(p, step) {
  p.add(fact.begun(p.stamp(), { round: 'dev-dizzy', step, control: 'two' }))
  p.wait(9000)
  p.add(fact.ended(p.stamp(), { round: 'dev-dizzy', how: 'dizzy' }))
  p.wait(24 * 3600000)
}
