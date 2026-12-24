// The kinds of round the whole game needs, beyond the four of the controls test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRound, createDay, replayRound } from './round.js'
import { KINDS, judgeRound, followOf, planFor, callsOf, slotMarks, preselectSize, answersOf, typicalOf, numbersOf } from './scoring.js'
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
  assert.deepEqual([round.over, round.view(t).endedBy, k.scored, k.success, day.patternedMs], [true, 'time', true, false, 724000])   // over 15 s: flown, not a slow kite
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
  // Y18: a kite that fit stays filled; what was answered is a row of its own. The stamp needs both.
  assert.deepEqual([round.over, v.slots, v.earned], [true, ['yes', 'yes', 'yes', 'yes', 'no', 'yes'], false])
  assert.deepEqual(v.answers, { each: ['right', 'missed', 'right', 'right', 'right', 'right'], round: null, right: 5, of: 6 })
  assert.deepEqual(round.kites.map((k) => k.success), [true, false, true, true, false, true])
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
  assert.equal(RULES.version, 'windward-3')
})

test('E6: the size from the first round', () => {
  const wholes = [3900, 5200, 4800, 5000, 4600, 5400].map((w) => kite(500, 1500, 500, w - 2500))
  assert.deepEqual(preselectSize(wholes), { size: 'medium', c0: 5000, kites: 5 })
})

// ── the safety changes and the rule fixes of 23 December ────────────────────

const at = (parts) => parts                              // rest, in, pause, out
const cues = (spec, kites, more) => {
  const round = createRound({ spec, ...more })
  const t = flyAll(round, kites, 0, (n, now) => round.call(3, now))
  return round.view(t).cue
}
test('S5: two breaths in a row under 3 s bring "slow down", in own rounds too', () => {
  const fast = at([300, 1100, 300, 1200])                // 2.9 s
  assert.equal(cues({ kind: 'own' }, [fast]), null)
  for (const spec of [{ kind: 'own' }, { kind: 'rule', row: 'even' }, { kind: 'plan', row: 'even' }, { kind: 'hidden', row: 'even' }, { kind: 'heart', row: 'even' }, cell(quick)]) {
    assert.equal(cues(spec, [fast, fast]), 'slowDown', spec.kind)
  }
  assert.equal(cues({ kind: 'own' }, [fast, at([300, 1100, 300, 1300])]), null)   // 3.0 s
  assert.equal(cues({ kind: 'own' }, [fast, even, fast]), null)                    // not in a row
  assert.equal(cues({ kind: 'plan', row: 'even' }, [at([500, 2500, 500, 2500]), at([500, 2500, 500, 2500])]), 'slower')
})
test('S6: a pause or rest under half of a planned 1.5 s or more, twice running, brings the line about air', () => {
  const square = { kind: 'plan', row: 'square' }
  assert.equal(cues(square, [at([3000, 3000, 1499, 3000]), at([3000, 3000, 1400, 3000])]), 'air')
  assert.equal(cues(square, [at([1400, 3000, 3000, 3000]), at([3000, 3000, 1400, 3000])]), 'air')
  assert.equal(cues(square, [at([3000, 3000, 1500, 3000]), at([3000, 3000, 1500, 3000])]), null)
  assert.equal(cues(square, [at([3000, 3000, 1400, 3000])]), null)
  assert.equal(cues({ kind: 'plan', row: 'rightWing' }, [at([500, 2400, 700, 2400]), at([500, 2400, 700, 2400])], { size: 'small' }), 'air')
  assert.equal(cues({ kind: 'plan', row: 'even' }, [at([200, 5000, 0, 5000]), at([200, 5000, 0, 5000])]), null)   // a planned 0.5 s
  // The plan of the kite's own slot, when every kite has another.
  const plans = ['even', 'square', 'square', 'even', 'square', 'even']
  assert.equal(cues({ kind: 'wind', plans }, [even, at([3000, 3000, 1000, 3000]), at([3000, 3000, 1000, 3000])]), 'air')
  assert.equal(cues({ kind: 'wind', plans }, [at([500, 5000, 200, 5000]), at([3000, 3000, 1000, 3000])]), null)
})
test('S9: the slow kite has a top of 15 s, and says to let go there', () => {
  const slow = { kind: 'rule', row: 'slow' }
  const judged = (parts, rules) => judgeRound(slow, [kite(...parts)], {}, rules).kites[0]
  assert.equal(judged([1000, 6500, 1000, 6500]).success, true)    // 15.0 s
  assert.equal(judged([1000, 6500, 1000, 6501]).success, false)
  assert.equal(judged([1000, 6500, 1000, 6501], 'windward-1').success, true)
  const round = createRound({ spec: slow })
  round.begin(0); round.press('in', 1000); round.release('in', 8000); round.press('out', 9000)
  assert.equal(round.view(15000).cue, null)
  assert.equal(round.view(15001).cue, 'letGo')
  const other = createRound({ spec: { kind: 'rule', row: 'even' } })
  other.begin(0); other.press('in', 1000); other.release('in', 8000); other.press('out', 9000)
  assert.equal(other.view(16000).cue, null)
})
test('an old record names no rules, or the old ones, and still earns what it earned', () => {
  const round = createRound({ spec: { kind: 'rule', row: 'slow' } })
  flyAll(round, Array(6).fill(at([1000, 7000, 1000, 8000])))
  const now = round.result()
  assert.deepEqual([now.rules, now.earned], ['windward-3', false])
  const { rules: _, ...old } = now
  assert.equal(replayRound(old).earned, true)
  assert.equal(replayRound({ ...old, rules: 'windward-1' }).earned, true)
  assert.equal(replayRound({ ...old, rules: 'windward-2' }).earned, false)
  assert.equal(replayRound(now).earned, false)
})
test('S3: while resting nothing may start, own rounds included', () => {
  const day = createDay({ dizzy: true, resting: true })
  assert.equal(day.blocks({ kind: 'own' }), 'resting')
  assert.throws(() => createRound({ spec: { kind: 'own' }, load: day }))
  assert.equal(createDay({ dizzy: true }).blocks({ kind: 'own' }), null)
})

const plan = { kind: 'plan', row: 'even' }
test('F3: a run is counted, the kites in it once', () => {
  const day = createDay()
  const round = createRound({ spec: plan, load: day })
  assert.deepEqual([round.begun, round.view(0).begun], [false, false])
  round.run(0)
  assert.equal(round.begun, true)                        // F4
  assert.deepEqual(round.time(2000), { total: 2000, outside: 0, pending: 2000 })
  // The rest began when the breath was out, at 3 s. The engine hears of it at 3.8 s.
  assert.equal(round.time(3800).pending, 3800)
  round.begin(3000); round.press('in', 3500)
  assert.deepEqual(round.time(4000), { total: 4000, outside: 3000, pending: 0 })
  round.release('in', 8500); round.press('out', 9000); round.release('out', 14000); round.letGo('flown', 14000)
  assert.deepEqual(round.time(15000), { total: 15000, outside: 3000, pending: 1000 })
  round.runEnd(18000)                                    // put away after 4 s of rest
  assert.deepEqual([round.time(99000), day.patternedMs, round.result().patternedMs], [{ total: 18000, outside: 7000, pending: 0 }, 18000, 18000])
  assert.equal(round.view(20000).used, 1)
  assert.deepEqual(round.result().kites.map((k) => k.success), [true])
})
test('F3: breathing out and never making a kite ends at 180 s, and at the day’s 720', () => {
  const breathe = (day) => {
    const round = createRound({ spec: plan, load: day })
    let t = 0
    while (!round.over && t < 900000) { round.run(t); round.advance(t + 5000); round.runEnd(t + 9000); t += 11000; round.advance(t) }
    return round
  }
  const day = createDay()
  const a = breathe(day)
  assert.deepEqual([a.view(1e6).endedBy, a.kites.length, day.patternedMs], ['cap', 0, 180000])
  const late = createDay({ patternedMs: 700000 })
  const b = breathe(late)
  assert.deepEqual([b.view(1e6).endedBy, late.patternedMs], ['time', 720000])
  const own = createDay()
  const c = createRound({ spec: { kind: 'own' }, load: own })
  c.run(0); c.runEnd(9000)
  assert.deepEqual([c.begun, own.patternedMs, c.time(9000).total], [true, 0, 0])
})
test('F3: a kite open when the day runs out is let close first; the way in was part of the day', () => {
  const day = createDay({ patternedMs: 715000 })
  const round = createRound({ spec: plan, load: day })
  round.run(0)
  round.begin(3000)
  round.press('in', 3500); round.release('in', 8500); round.press('out', 9000); round.release('out', 14000)
  round.advance(15000)
  assert.deepEqual([round.over, round.view(15000).endedBy, round.kites[0].success, day.patternedMs], [true, 'time', true, 729000])
})
test('F3: a hidden kite ends the run, so choosing a call is not breathing time', () => {
  const round = createRound({ spec: { kind: 'hidden', row: 'even' } })
  round.run(0); round.begin(3000)
  round.press('in', 3500); round.release('in', 8500); round.press('out', 9000); round.release('out', 14000); round.letGo('flown', 14000)
  assert.deepEqual(round.time(30000), { total: 14000, outside: 3000, pending: 0 })
  round.run(20000)                                       // not before it is called
  round.call(4, 25000); round.run(26000)
  assert.equal(round.time(27000).total, 15000)
})
test('F3: the second of two rounds has its own 180 s, runs included', () => {
  const round = createRound({ spec: cell({ rest: 500, in: 4000, pause: 500, out: 6000 }, 'flight', { rounds: 2 }) })
  round.run(0); round.advance(100000); round.runEnd(100000)
  flyAll(round, Array(12).fill(at([500, 4000, 500, 6000])), 100000)
  assert.deepEqual([round.result().endedBy, round.result().patternedMs], ['flown', 232000])
  const again = createRound({ spec: plan, kites: [], outsideMs: 170000 })
  again.run(0); again.advance(20000)
  assert.deepEqual([again.view(20000).endedBy, again.time(20000).total], ['cap', 180000])
})
test('F4: a begin with no run is begun when it is accepted', () => {
  const round = createRound({ spec: plan })
  round.press('in', 100); round.release('in', 900)
  assert.equal(round.begun, false)
  round.begin(1000)
  assert.equal(round.begun, true)
})

test('Y18: every question missed leaves the kites that fit filled, and earns nothing', () => {
  const { round, t } = listened({ programme: 'frames' }, [even, even, even, even, bad, even])
  assert.deepEqual(round.view(t).answers, { each: Array(6).fill('waiting'), round: null, right: 0, of: 0 })
  for (const slot of [0, 1, 2, 3, 4, 5]) round.answer(slot, false, t)
  const v = round.view(t)
  assert.deepEqual([v.slots, v.answers.each, v.earned, v.earnedSlot, v.heldSlot], [['yes', 'yes', 'yes', 'yes', 'no', 'yes'], Array(6).fill('missed'), false, null, null])
  assert.deepEqual(round.kites.map((k) => k.fit), [true, true, true, true, false, true])
})
test('Y18: a story has one answer; a kite let go is not asked about; other rounds have none', () => {
  const { round, t } = listened({ programme: 'serial', gated: true }, Array(6).fill(even))
  assert.deepEqual(round.view(t).answers, { each: null, round: 'waiting', right: 0, of: 0 })
  round.answer('round', false, t)
  assert.deepEqual([round.view(t).answers, round.view(t).slots], [{ each: null, round: 'missed', right: 0, of: 1 }, Array(6).fill('yes')])
  const cut = createRound({ spec: { kind: 'listen', row: 'even', programme: 'frames' } })
  cut.begin(0); cut.letGo('stop', 900)
  const later = fly(cut, 2000, even)
  assert.deepEqual([cut.view(later).slots.slice(0, 2), cut.view(later).answers.each], [['dash', null], Array(6).fill(null)])   // not called yet
  cut.call(4, later)
  assert.deepEqual([cut.view(later).slots.slice(0, 2), cut.view(later).answers.each.slice(0, 3)], [['dash', 'held'], [null, 'waiting', null]])
  assert.equal(createRound({ spec: { kind: 'hidden', row: 'even' } }).view(0).answers, null)
  assert.equal(answersOf({ kind: 'through', row: 'even' }, []), null)
})
test('Y3: the typical kite, and the numbers of its rule', () => {
  const kites = [kite(500, 3000, 400, 4400), kite(700, 3300, 600, 4500), kite(600, 3600, 500, 4800), kite(500, 900, 0, 0, { ended: 'stop', scored: false, pause: null, out: null })]
  const typical = typicalOf(kites)
  assert.deepEqual(typical, { rest: 600, in: 3300, pause: 500, out: 4500, whole: 9100, kites: 3 })
  assert.equal(typicalOf(kites.slice(3)), null)
  const of = (row, size = 'medium', t = typical) => numbersOf({ kind: 'rule', row }, size, t)
  assert.deepEqual(of('even'), { row: 'even', allowed: 900 })
  assert.deepEqual([of('slow').least, of('slow', 'small').least, of('slow').most], [8000, 6000, 15000])
  assert.deepEqual(of('longTail'), { row: 'longTail', long: 'out', short: 'in', ratio: 1.5, gap: 1000 })
  assert.deepEqual([of('leftWing').long, of('rightWing').long, of('tallTop').long], ['rest', 'pause', 'in'])
  assert.deepEqual(of('square'), { row: 'square', min: 2000, max: 4000, allowed: 900 })
  assert.deepEqual(of('matched').allowed, { rest: 600, in: 660, pause: 600, out: 900 })
  assert.equal(of('even', 'medium', null).allowed, null)
  assert.deepEqual(numbersOf({ kind: 'plan', row: 'longTail' }, 'small'), { row: 'longTail', plan: planOf('longTail', 'small'), allowed: { rest: 600, in: 600, pause: 600, out: 720 } })
  assert.deepEqual(numbersOf(cell(quick), 'full').plan, quick)
  assert.equal(numbersOf({ kind: 'wind', plans: Array(6).fill('even') }, 'full'), null)
  assert.deepEqual(numbersOf({ kind: 'own' }, 'full'), { row: 'own', least: 3000 })
})
