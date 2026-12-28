// Whole rounds of every kind on a virtual clock, by the breather, with the facts read back
// by the career.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createFlow } from '../../controls/flow.js'
import { derive, fact, factsFromAir, loadFor, nextStep, roundFor, flightFor, recapView } from '../../career/index.js'
import { reach } from '../shell/dev/states.js'
import { createPilot } from '../shell/dev/pilot.js'
import { say, has } from '../../words/index.js'
import { createSession, canShrink } from './session.js'
import { cardFor } from '../places/parts/card.js'
import { lastBreath } from '../shell/breath.js'
import { cueKind, cueNow, noteNow, earnLine, breakLine, recapOf, fellOf } from './model.js'

const tz = 'UTC'
const start = Date.UTC(2027, 0, 4)
const FRAME = 16

function table(id) {
  const { facts, now } = reach(id, { start, tz })
  let t = 1000
  let n = 0
  const wall = () => now + Math.round(t)
  const book = {
    facts, log: [], notes: [],
    get t() { return t }, set t(x) { t = x },
    look: () => derive(facts, { now: wall(), tz }),
    write(name, data) { const f = fact[name]({ id: `t${String(n++).padStart(6, '0')}`, at: Math.max(wall(), facts.at(-1)?.at + 1 || 0), tz }, data); facts.push(f); book.log.push(name) },
  }
  return book
}
const radioOf = (said) => ({ ready: () => true, speak: (cue, at) => { said.push([cue.clip, at]); return true }, fade: (ms) => said.push(['fade', ms]), preload: () => {}, get speaking() { return false } })

function fly(book, step, { until = () => false, usesBegin = false, wrap = (r) => createFlow(r), said = [], kites, pace, single, id = 'r1' } = {}) {
  const state = book.look()
  const voiced = step.spec.passages
  const session = createSession({
    step, size: state.size, wrap, load: loadFor(state), id, kites, single, write: book.write, air: (n) => book.notes.push(n),
    voice: voiced ? { radio: radioOf(said), voice: 'a', captions: 'off', soundOn: () => true, level: step.level } : null,
  })
  const pilot = createPilot({ clock: { frame: () => book.t }, seed: 3, skill: 1, pace })
  const looks = new Set()
  const cues = new Set()
  for (let i = 0; i < 40000; i++) {
    session.frame(book.t)
    const l = session.look(book.t)
    looks.add(l.state)
    session.draw(book.t)
    const cue = cueNow(l, { way: usesBegin ? 'begin' : 'flow', novice: true, has, spec: step.spec })
    if (cue) { assert.ok(has(cue[0]), cue[0]); cues.add(cue[0]) }
    if (l.state === 'watch') session.watchFrom(book.t)
    if (until(l, session)) break
    if (l.state === 'over') break
    if (l.state === 'ask') { const q = session.questions(book.t)[0]; if (q) session.answer(q, 0, book.t) }
    pilot.tick({ round: session.round, spec: step.spec, usesBegin, call: (v) => session.call(v, book.t), paused: () => ['watch', 'watching', 'ending', 'ask'].includes(l.state) })
    book.t += FRAME
  }
  return { session, looks, cues, said }
}

const KINDS = { first: 'own', even: 'rule', guided: 'guided', level2: 'plan', changing: 'wind', cell: 'cell', level3: 'hidden', heart: 'heart', lastFlight: 'lastflight', wind: 'wind', heartDay: 'heart', level4: 'through', level5: 'listen' }
for (const [id, kind] of Object.entries(KINDS)) {
  for (const usesBegin of [false, true]) {
    test(`${id}: a whole ${kind} round, ${usesBegin ? 'with begin' : 'two pads'}`, () => {
      const book = table(id)
      const step = nextStep(book.look())
      assert.equal(step.spec.kind, kind)
      const { session, looks, said } = fly(book, step, usesBegin ? { usesBegin, wrap: (r) => r } : {})
      assert.equal(session.look(book.t).state, 'over')
      const count = (name) => book.log.filter((x) => x === name).length
      assert.deepEqual([count('begun'), count('kite'), count('ended')], [1, 6, 1])
      const round = book.look().rounds.at(-1)
      assert.equal(round.id, 'r1')
      assert.equal(round.completed, true)
      assert.equal(round.endedBy, 'flown')
      if (['hidden', 'lastflight', 'through', 'listen'].includes(kind)) { assert.equal(count('call'), 6); assert.ok(looks.has('call')) }
      if (['heart', 'lastflight'].includes(kind)) assert.ok(looks.has('watching'))
      if (kind === 'through' || kind === 'listen') { assert.equal(said.filter(([c]) => c !== 'fade').length, 6); assert.ok(book.facts.some((f) => f.type === 'kite' && f.voice?.given === 'voice')) }
      if (kind === 'listen') assert.equal(count('answer'), 1)
      if (kind !== 'own' && kind !== 'guided') assert.equal(round.earned, true)
      const view = recapView(book.look(), 'r1')
      const { lines, chips, small } = recapOf(view, step)
      for (const [line] of [...lines, ...chips, ...small]) assert.ok(has(line), line)
    })
  }
}

test('the practice round uses one of the six, never says it does not, and says kites are saved only when they are', () => {
  const book = table('guided')
  const before = book.look().day.sixLeft
  const step = nextStep(book.look())
  assert.deepEqual(cardFor(book.look(), step).lines[0], ['s1.guided.card'])
  assert.doesNotMatch(say('s1.guided.card') + say('recap.noStamp'), /count/)
  fly(book, step)
  assert.equal(book.look().day.sixLeft, before - 1)
  const view = recapView(book.look(), 'r1')
  assert.deepEqual(recapOf(view, step, { saved: true }).small, [['recap.noStamp'], ['recap.saved']])
  assert.deepEqual(recapOf(view, step).small, [['recap.noStamp']])
})

test('every step has a card, a break line and a stamp line with words', () => {
  for (const id of ['first', 'even', 'slow', 'guided', 'lastKite', 'level1', 'level2', 'changing', 'nine', 'cell', 'quicker', 'level3', 'heart', 'lastFlight', 'wind', 'heartDay', 'level4', 'level5', 'frames']) {
    const state = table(id).look()
    const step = nextStep(state)
    const c = cardFor(state, step)
    const all = [c.title, c.chip, c.skill, c.numbers, ...c.speech, ...c.lines, ...c.small].filter(Boolean)
    for (const [line] of all) assert.ok(has(line), `${id}: ${line}`)
    if (step.type === 'round') { assert.ok(has(breakLine(step))); if (earnLine(step)) assert.ok(has(earnLine(step))) }
  }
})

test('a round stopped before its first kite uses nothing', () => {
  const book = table('level2')
  const { session } = fly(book, nextStep(book.look()), { until: (l) => l.state === 'wait' })
  session.stop('stop', book.t)
  session.end(book.t)
  assert.deepEqual(book.log, [])
})
test('stop in a kite uses its place; go on flies the next', () => {
  const book = table('level2')
  const step = nextStep(book.look())
  const { session } = fly(book, step, { until: (l) => l.state === 'kite' && l.phase === 'pause' && l.used === 2 })
  const { kiteLost } = session.stop('stop', book.t)
  assert.ok(kiteLost)
  assert.equal(session.look(book.t).used, 3)
  assert.equal(session.look(book.t).slots[2], 'dash')
  assert.ok(canShrink(step.spec, 'medium'))
  session.end(book.t)
  assert.equal(book.look().rounds.at(-1).endedBy, 'stop')
})
test('dizzy ends the round and closes the day', () => {
  const book = table('level2')
  const { session } = fly(book, nextStep(book.look()), { until: (l) => l.phase === 'out' })
  session.dizzy(book.t)
  assert.equal(book.look().day.dizzy, true)
  assert.equal(book.look().rounds.at(-1).endedBy, 'dizzy')
})
test('a round cut off by a reload goes on at the next kite', () => {
  const book = table('level2')
  fly(book, nextStep(book.look()), { until: (l) => l.used === 2 && l.phase === 'pause' })
  book.t += 60000
  const step = nextStep(book.look())
  assert.equal(step.type, 'resume')
  const { session } = fly(book, step.step, { kites: step.kites, id: step.round })
  assert.equal(session.look(book.t).state, 'over')
  const round = book.look().rounds.at(-1)
  assert.deepEqual([round.kites.length, round.completed, book.log.filter((x) => x === 'begun').length], [6, true, 1])
})
test('a calm flight of two rounds is twelve kites and one fact of beginning', () => {
  const book = table('gate')
  const step = flightFor(book.look(), 'calm', { rounds: 2 })
  fly(book, step)
  const round = book.look().rounds.at(-1)
  assert.deepEqual([round.kites.length, book.look().day.flights], [12, 2])
})
test('level 4: a voice with long to go fades, and the call waits for it', () => {
  const book = table('level4')
  const said = []
  const step = nextStep(book.look())
  assert.equal(step.spec.kind, 'through')
  const { looks } = fly(book, step, { said, pace: 0.25 })
  assert.ok(looks.has('ending'))
  assert.ok(said.some(([what]) => what === 'fade'))
  assert.ok(book.facts.filter((f) => f.type === 'kite' && f.round === 'r1').every((f) => ['finished', 'faded'].includes(f.voice.how)))
})
test('level 5: dizzy with the kites flown leaves its question for another time', () => {
  const book = table('level5')
  const { session } = fly(book, nextStep(book.look()), { until: (l) => l.state === 'ask' })
  session.dizzy(book.t)
  assert.equal(book.look().hut.waiting, 'r1')
})
test('where a voice fell always has a line, or none', () => {
  for (const turns of [[], ['in'], ['pause'], ['in', 'pause', 'out']]) {
    const line = fellOf({ startedIn: 'rest', endedIn: 'out', turns }, 'finished')
    if (line) assert.ok(has(line[0]))
  }
  assert.equal(fellOf(null, 'cut'), null)
})
test('a row picked from the list flies like any other', () => {
  const book = table('level2')
  fly(book, roundFor(book.look(), '1.slow'))
  assert.equal(book.look().rounds.at(-1).key, '1.slow')
})

test('the way in counts as time breathed, and the air is noted until a kite closes', () => {
  const book = table('level2')
  fly(book, nextStep(book.look()))
  assert.ok(book.facts.some((f) => f.type === 'time' && f.round === 'r1' && f.ms >= 800))
  assert.ok(book.notes.some((n) => n?.kind === 'kite' && n.slot === 3))
  assert.equal(book.notes.at(-1), null)
})
test('a page that dies in a kite: the kite is counted, unscored, at the next start', () => {
  const book = table('level2')
  fly(book, nextStep(book.look()), { until: (l) => l.used === 2 && l.phase === 'pause' })
  const note = book.notes.at(-1)
  assert.equal(note.kind, 'kite')
  const state = book.look()
  let n = 0
  const stamp = () => ({ id: `air${n++}`, at: state.now + 20000, tz })
  const made = factsFromAir(stamp, { ...note, at: state.now - 5000 }, state)
  book.facts.push(...made)
  book.t += 21000
  const step = nextStep(book.look())
  assert.equal(step.type, 'resume')
  assert.deepEqual(step.kites.map((k) => k.ended), ['flown', 'flown', 'gone'])
})

test('dizzy in the one kite of F7 closes the day, and nothing else of it is kept', () => {
  const book = table('lastKite')
  const step = nextStep(book.look())
  assert.equal(step.type, 'lastKite')
  const { session } = fly(book, step, { single: true, until: (l) => l.phase === 'out' })
  assert.deepEqual(book.log, [])
  session.dizzy(book.t)
  assert.deepEqual(book.log, ['dizzy'])
  assert.equal(book.look().day.dizzy, true)
  assert.equal(nextStep(book.look()).why, 'dizzy')
})
test('dizzy in a run-in, before any kite, is on record too', () => {
  const book = table('level2')
  const { session } = fly(book, nextStep(book.look()), { until: (l) => l.joining })
  session.dizzy(book.t)
  assert.equal(book.look().day.dizzy, true)
})

test('of the lines under the kite, a screen reader is told safety always and the four phases never', () => {
  const kind = (more) => { const l = { state: 'kite', phase: 'in', size: 'medium', used: 3, cue: null, ...more }; return [cueNow(l, { way: 'flow', novice: true, has }), noteNow(l, { way: 'flow', spec: { kind: 'plan', row: 'even' } })].map(cueKind) }
  for (const phase of ['rest', 'in', 'pause', 'out', 'done']) assert.deepEqual(kind({ phase }), ['phase', null], phase)
  for (const cue of ['letGo', 'breatheOut', 'breatheIn']) assert.equal(kind({ cue })[0], 'safety', cue)
  // Y9: these stand under what to do now, and never in its place.
  for (const cue of ['slowDown', 'air', 'slower']) assert.deepEqual(kind({ cue }), ['phase', 'safety'], cue)
  assert.deepEqual(kind({ used: 1 }), ['phase', 'say'])
  assert.deepEqual(kind({ state: 'wait' }), ['say', null])
  assert.equal(kind({ tip: 'hold' })[0], 'phase')        // in a kite the tip stands under it too
  assert.deepEqual(cueNow({ state: 'wait', cue: null, tip: 'hold' }, { way: 'flow', novice: true, has }), ['press.flow.tip.hold'])
})
test('the last breath: a kite, a way in, or the first session\'s one kite; and whether dizzy was said since', () => {
  const f = (type, at, more) => ({ type, at, ...more })
  assert.equal(lastBreath([f('fly', 1)]), null)
  const book = [f('kite', 5, { round: 'a' }), f('ended', 6, { round: 'a', how: 'flown' }), f('seen', 9)]
  assert.deepEqual(lastBreath(book), { at: 5, round: 'a', pressed: false })
  assert.equal(lastBreath([...book, f('dizzy', 10)]).pressed, true)
  assert.equal(lastBreath([...book, f('dizzy', 10), f('kite', 20, { round: 'b' })]).pressed, false)
  assert.equal(lastBreath([f('script', 7, { step: 'F7', kite: {} })]).at, 7)
  assert.equal(lastBreath([f('script', 7, { step: 'F7' })]), null)
})
