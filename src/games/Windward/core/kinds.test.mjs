// The kinds of round the whole game needs, beyond the four of the controls test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRound, createDay, replayRound } from './round.js'
import { KINDS, judgeRound, followOf, planFor, callsOf, slotMarks, preselectSize } from './scoring.js'
import { RULES, planOf } from './rules.js'

const even = [500, 5000, 500, 5000]
const bad = [500, 1200, 500, 9000]                     // finished, and nothing like the plan
const kite = (rest, i, pause, out, more) => ({ rest, in: i, pause, out, ended: 'flown', scored: true, size: 'full', flags: {}, ...more })

function fly(round, t, [rest, i, pause, out]) {
  round.begin(t); round.press('in', t += rest); round.release('in', t += i)
  round.press('out', t += pause); round.release('out', t += out)
  round.advance(t + 400)
  return t + 1000
}
const flyAll = (round, kites, t = 0, after = () => {}) => {
  kites.forEach((k, n) => { t = fly(round, t, k); after(n, t) })
  return t
}

test('hidden: nothing is said about a kite, and none can begin, until it is called', () => {
  const round = createRound({ spec: { kind: 'hidden', row: 'even' } })
  round.begin(0)
  assert.deepEqual(round.view(100).show, { kite: false, ghost: true })
  assert.ok(round.view(100).bead)
  round.press('in', 500); round.release('in', 5500); round.press('out', 6000); round.release('out', 11000)
  assert.equal(round.view(11050).beginIs, null)        // breathed out, and not called
  round.begin(11100)
  round.advance(12000)
  let v = round.view(12000)
  assert.deepEqual([v.state, v.toCall, v.used, v.last, v.marks, v.slots[0], v.beginIs], ['call', 0, 1, null, [], null, null])
  for (const wrong of [0, 7, 2.5, null]) round.call(wrong, 12050)
  assert.equal(round.view(12060).state, 'call')
  round.call(5, 12100)
  round.call(1, 12200)                                 // the first call stands
  v = round.view(12300)
  assert.deepEqual([v.state, v.last.call, v.slots[0], v.show.kite, v.beginIs], ['wait', 5, 'yes', true, 'begin'])
  assert.equal(round.result().log.filter((e) => e.what === 'ignored').length, 1)
})

test('hidden: the round is over only when the sixth kite is called; a kite let go is not called', () => {
  const round = createRound({ spec: { kind: 'hidden', row: 'even' } })
  let t = flyAll(round, Array(5).fill(even), 0, (n, at) => round.call(4, at))
  t = fly(round, t, even)
  assert.deepEqual([round.over, round.view(t).endedBy, round.view(t).state], [false, 'flown', 'call'])
  round.call(2, t)
  assert.equal(round.over, true)
  assert.deepEqual(round.result().calls, { matched: 5, of: 6, slots: [0, 1, 2, 3, 4] })

  const other = createRound({ spec: { kind: 'hidden', row: 'even' } })
  other.begin(0); other.letGo('stop', 700)
  assert.equal(other.view(800).state, 'wait')
  t = fly(other, 1000, even)
  other.end('stop', t)                                 // and ending the round asks nothing more
  assert.deepEqual([other.over, other.view(t).slots.slice(0, 2)], [true, ['dash', 'yes']])
})

test('E27: a call matches when it says what the kite did', () => {
  const spec = { kind: 'hidden', row: 'even' }
  const calls = [5, 3, 2, 6, 4, 1]
  const kites = calls.map((call, n) => kite(...(n === 2 ? bad : even), { call }))
  assert.deepEqual(callsOf(spec, judgeRound(spec, kites).kites), { matched: 4, of: 6, slots: [0, 2, 3, 4] })
  assert.equal(callsOf({ kind: 'plan', row: 'even' }, kites), null)
})

test('from memory: no bead, the outline only after a kite, and a watch that repeats only for a new size', () => {
  for (const kind of ['heart', 'lastflight']) {
    const round = createRound({ spec: { kind, row: 'longTail' } })
    assert.deepEqual([round.view(0).watch, round.view(0).show.ghost], ['longTail:full', false])
    round.begin(0)
    assert.deepEqual([round.view(600).bead, round.view(600).show], [null, { kite: kind === 'heart', ghost: false }])
    round.letGo('stop', 700)
    const t = fly(round, 1000, [500, 4000, 500, 6000])
    if (kind === 'lastflight') { assert.equal(round.view(t).show.ghost, false); round.call(6, t) }
    assert.deepEqual([round.view(t).show, round.view(t).watch], [{ kite: true, ghost: true }, 'longTail:full'])
    round.setSize('medium', t)
    assert.equal(round.view(t).watch, 'longTail:medium')
  }
})

test('a plan for every kite: today’s wind and the changing wind', () => {
  const plans = ['square', 'even', 'longTail', 'square', 'even', 'longTail']
  const parts = (id) => ['rest', 'in', 'pause', 'out'].map((p) => planOf(id, 'medium')[p])
  for (const kind of ['wind', 'hidden']) {
    const round = createRound({ spec: { kind, plans }, size: 'medium' })
    let t = 0
    plans.forEach((id, n) => {
      assert.deepEqual([round.view(t).slot, round.view(t).row, round.view(t).plan], [n, id, planOf(id, 'medium')])
      round.begin(t)
      assert.equal(round.view(t + 100).bead.left, planOf(id, 'medium').rest - 100)
      t = fly(round, t + 200, parts(id))               // begin again: the rest starts over
      if (kind === 'hidden') round.call(6, t)
    })
    const r = round.result()
    assert.deepEqual([r.earned, r.earnedSlot, r.marks], [true, 3, Array(6).fill(true)])
    assert.deepEqual(replayRound(r).marks, r.marks)
  }
  assert.throws(() => createRound({ spec: { kind: 'wind', plans: ['even'] } }))
})

const cell = (plan, kind = 'cell', more) => ({ kind, cell: 'longTail.quicker', plan, ...more })
const quick = { rest: 500, in: 1400, pause: 500, out: 2400 }

test('following a cell: it fits, it has the shape, and it lasts 3.5 s', () => {
  assert.equal(followOf(kite(500, 1400, 500, 2400), quick).fit, true)
  assert.deepEqual(followOf(kite(500, 1900, 500, 1900), quick).off, ['shape'])   // fits, but it is an even kite
  const least = { rest: 500, in: 1000, pause: 500, out: 2000 }
  assert.ok(followOf(kite(300, 700, 300, 1500), least).off.includes('short'))
  assert.equal(followOf(kite(500, 1500, 500, 1500), { rest: 500, in: 1500, pause: 500, out: 1500 }).fit, true)
  assert.equal(followOf(kite(500, 2400, 500, 1400), quick).fit, false)           // turned over
})

test('kites under 3.5 s: two bring "slower", the third ends the round', () => {
  const short = [300, 1100, 300, 1500]
  const round = createRound({ spec: cell(quick) })
  let t = flyAll(round, [short, short])
  assert.equal(round.view(t).cue, 'slower')
  t = fly(round, t, short)
  assert.deepEqual([round.over, round.view(t).endedBy, round.view(t).used], [true, 'quick', 3])
  const other = createRound({ spec: cell(quick) })     // in a row, not three in all
  t = flyAll(other, [short, short, [500, 1400, 500, 2400], short, short])
  assert.equal(other.over, false)
})

test('cells and flights have a pace, not a size', () => {
  const round = createRound({ spec: cell(quick) })
  round.begin(0); round.setSize('small', 300)
  assert.deepEqual([round.kiteOpen, round.view(400).plan], [true, quick])
})

test('a flight of two rounds is twelve kites, never earned, and quicker or not it is only a flight that may', () => {
  const plan = { rest: 500, in: 3200, pause: 500, out: 4800 }
  const round = createRound({ spec: cell(plan, 'flight', { rounds: 2 }) })
  const t = flyAll(round, Array(12).fill([500, 3200, 500, 4800]))
  const r = round.result()
  assert.deepEqual([round.over, r.kites.length, r.earned, r.earnedSlot, r.patternedMs], [true, 12, null, null, 108000])
  assert.deepEqual(round.view(t).slots, Array(12).fill('yes'))
  assert.throws(() => createRound({ spec: cell(plan, 'cell', { rounds: 2 }) }))
})

test('each half of a two-round flight has its own 180 s', () => {
  const slow = [3900, 8000, 3900, 8000]                // 23.8 s: six are 142.8 s, eight pass 180
  const plan = { rest: 500, in: 4000, pause: 500, out: 6000 }
  const round = createRound({ spec: cell(plan, 'flight', { rounds: 2 }) })
  flyAll(round, Array(12).fill(slow))
  assert.deepEqual([round.result().endedBy, round.result().kites.length], ['flown', 12])
})

test('the guided round shows its marks and can never be earned', () => {
  const round = createRound({ spec: { kind: 'guided', row: 'even' } })
  const t = flyAll(round, Array(6).fill(even))
  const v = round.view(t)
  assert.deepEqual([v.earned, v.earnedSlot, v.cannotEarn, v.slots], [null, null, false, Array(6).fill('yes')])
})

test('E20: the kite that uses up the day is flown and scored, and the round ends after it', () => {
  const day = createDay({ patternedMs: 700000 })
  const spec = { kind: 'rule', row: 'slow' }
  assert.equal(day.blocks(spec), null)
  const round = createRound({ spec, load: day })
  const t = fly(round, 0, [3500, 8500, 3500, 8500])
  const [k] = round.result().kites
  assert.deepEqual([round.over, round.view(t).endedBy, k.scored, k.success, day.patternedMs], [true, 'time', true, true, 724000])
  assert.equal(day.blocks(spec), 'time')
  assert.equal(day.blocks({ kind: 'own' }), null)
  assert.throws(() => createRound({ spec, load: day }))
  assert.equal(createDay({ dizzy: true }).blocks(spec), 'dizzy')
})

test('a round goes on after the page was closed: its kites, its window, its time', () => {
  const first = createRound({ spec: { kind: 'rule', row: 'matched' } })
  let t = flyAll(first, [even, even, even])
  first.begin(t); first.letGo('hidden', t + 700)
  const kept = first.result().kites
  // A new page: event times start again from nothing.
  const day = createDay({ patternedMs: first.result().patternedMs })
  const round = createRound({ spec: first.spec, load: day, kites: kept })
  assert.deepEqual(round.view(0).slots, ['first', 'yes', 'yes', 'dash', null, null])
  t = flyAll(round, [even, even])
  const r = round.result()
  assert.deepEqual([round.over, r.kites.length, r.earned, r.earnedSlot, r.patternedMs], [true, 6, true, 5, 55700])
  assert.equal(day.patternedMs, 55700)
  assert.deepEqual(replayRound(r).marks, r.marks)
  assert.throws(() => createRound({ spec: first.spec, kites: r.kites }))
})

test('one own kite is a round of one slot', () => {
  const round = createRound({ spec: { kind: 'own', slots: 1 } })
  fly(round, 0, [400, 2500, 300, 3000])
  assert.deepEqual([round.over, round.result().earned, round.result().earnedSlot], [true, null, null])
})

test('through: scored exactly as a hidden round', () => {
  const [a, b] = ['hidden', 'through'].map((kind) => {
    const round = createRound({ spec: { kind, row: 'even' } })
    flyAll(round, [even, bad, even, even, even, bad], 0, (n, t) => round.call(3, t))
    const { spec: _, log: __, ...r } = round.result()
    return r
  })
  assert.deepEqual(a, b)
  assert.equal(a.earnedSlot, 4)
})

function listened(spec, kites) {
  const round = createRound({ spec: { kind: 'listen', row: 'even', ...spec } })
  const t = flyAll(round, kites, 0, (n, at) => round.call(4, at))
  return { round, t }
}

test('LE7: a question on every kite, and a kite needs its answer', () => {
  const { round, t } = listened({ programme: 'frames' }, [even, even, even, even, bad, even])
  let v = round.view(t)
  assert.deepEqual([v.state, v.toAnswer, v.slots, v.heldSlot, v.earned], ['ask', [0, 1, 2, 3, 4, 5], ['held', 'held', 'held', 'held', 'no', 'held'], 3, false])
  for (const slot of [0, 1, 2, 3, 4, 5]) round.answer(slot, slot !== 1, t)
  v = round.view(t)
  assert.deepEqual([round.over, v.slots, v.earned], [true, ['yes', 'no', 'yes', 'yes', 'no', 'yes'], false])
  const again = listened({ programme: 'frames' }, [even, even, even, even, bad, even])
  for (const slot of [0, 1, 2, 3, 4, 5]) again.round.answer(slot, true, again.t)
  assert.equal(again.round.view(again.t).earnedSlot, 3)
})

test('LE5, LE6, LE8: one question on the story holds the stamp', () => {
  const story = { programme: 'serial', gated: true }
  const { round, t } = listened(story, [even, even, bad, even, even, even])
  assert.deepEqual([round.view(t).toAnswer, round.view(t).heldSlot, round.view(t).earnedSlot], [['round'], 4, null])
  round.answer('round', true, t, { choice: 'milk' })
  assert.deepEqual([round.over, round.view(t).earnedSlot, round.result().earned], [true, 4, true])

  const wrong = listened(story, [even, even, bad, even, even, even])
  wrong.round.answer('round', false, wrong.t)
  assert.deepEqual([wrong.round.view(wrong.t).earned, wrong.round.view(wrong.t).heldSlot], [false, null])
  assert.deepEqual(wrong.round.view(wrong.t).slots, ['yes', 'yes', 'no', 'yes', 'yes', 'yes'])

  const early = listened(story, [even, even, even, even])
  early.round.end('stop', early.t)
  assert.deepEqual([early.round.over, early.round.view(early.t).toAnswer], [false, ['round']])
  early.round.answer('round', true, early.t)
  assert.deepEqual([early.round.over, early.round.result().earned], [true, true])

  const left = listened(story, [even, even, even, even])
  left.round.end('stop', left.t); left.round.end('stop', left.t)     // no question could be asked
  assert.deepEqual([left.round.over, left.round.result().heldSlot], [true, 3])

  const ungated = listened({ programme: 'serial' }, Array(6).fill(even))
  ungated.round.answer('round', false, ungated.t)
  assert.equal(ungated.round.result().earned, true)
})

test('LE9: dizzy asks nothing, and the stamp waits', () => {
  const { round, t } = listened({ programme: 'serial', gated: true }, [even, even, even, even])
  round.end('dizzy', t)
  const r = round.result()
  assert.deepEqual([round.over, r.earned, r.heldSlot], [true, false, 3])
  assert.equal(judgeRound(r.spec, r.kites, { round: { right: true } }).earnedSlot, 3)
})

test('every kind can be flown, and its marks are one of six', () => {
  const spec = (kind) => kind === 'cell' || kind === 'flight' ? cell(quick, kind) : { kind, row: 'longTail' }
  for (const kind of Object.keys(KINDS)) {
    const p = planFor(spec(kind), 'full') ?? planOf('longTail', 'full')
    const round = createRound({ spec: spec(kind) })
    const t = flyAll(round, Array(6).fill([p.rest, p.in, p.pause, p.out]), 0, (n, at) => round.call(6, at))
    for (const slot of [...round.view(t).toAnswer]) round.answer(slot, true, t)
    assert.equal(round.over, true, kind)
    assert.deepEqual(round.view(t).slots, Array(6).fill('yes'), kind)
    assert.equal(round.result().earned, KINDS[kind].earns ? true : null, kind)
  }
  assert.deepEqual(slotMarks({ kind: 'rule', row: 'matched' }, []), Array(6).fill(null))
  assert.equal(RULES.version, 'windward-1')
})

test('E6: the size from the first round', () => {
  const wholes = [3900, 5200, 4800, 5000, 4600, 5400].map((w) => kite(500, 1500, 500, w - 2500))
  assert.deepEqual(preselectSize(wholes), { size: 'medium', c0: 5000, kites: 5 })
})
