import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readLog, inDoubt, INPUT_RULES } from './input.js'
import { normalizeSegments } from '../../Kite/breathShapes.js'
import { seeded } from './breather.js'

// 'begin', a number (a wait), or [pad, wait before the press, how long it is held]
function log(...steps) {
  const out = []
  let t = 1000
  for (const s of steps) {
    if (s === 'begin') { out.push({ t, type: 'begin' }); continue }
    if (typeof s === 'number') { t += s; continue }
    const [pad, wait, ms] = s
    out.push({ t: (t += wait), type: 'press', pad }, { t: (t += ms), type: 'release', pad })
  }
  return out
}
const kitesOf = (l, rule) => readLog(l, rule).kites
const parts = (k) => [k.rest, k.in, k.pause, k.out]
const oneOf = (l) => l.map((e) => (e.pad ? { ...e, pad: 'one' } : e))

test('a 200 ms pause under all three input rules', () => {
  const two = log('begin', ['in', 500, 3000], ['out', 200, 3000])
  const [a] = kitesOf(two, 'twoPads')
  assert.deepEqual(parts(a), [500, 3000, 200, 3000])
  assert.deepEqual(a.flags, {})
  // By order the turn survives, from a two-pad log or a one-button one.
  for (const l of [two, oneOf(two)]) {
    const [b] = kitesOf(l, 'oneButtonOrder')
    assert.deepEqual(parts(b), [500, 3000, 200, 3000])
    assert.deepEqual(b.flags, {})
  }
  // Under W15 the two breaths fuse into one 6.2 s hold, and the kite has no out-breath.
  for (const l of [two, oneOf(two)]) {
    const [c, ...more] = kitesOf(l, 'oneButton300')
    assert.equal(more.length, 0)
    assert.equal(c.ended, 'unfinished')
    assert.equal(c.in, 6200)
    assert.equal(c.out, null)
    assert.deepEqual(c.flags, { pauseLost: 1, unfinished: 1 })
  }
})

test('a lost pause is one lost kite: begin stops the next one being read backwards', () => {
  const l = oneOf(log('begin', ['in', 500, 3000], ['out', 200, 3000], 900, 'begin', ['in', 500, 3000], ['out', 600, 3000]))
  const kites = kitesOf(l, 'oneButton300')
  assert.deepEqual(kites.map((k) => k.ended), ['unfinished', 'flown'])
  assert.deepEqual(parts(kites[1]), [500, 3000, 600, 3000])
})

test('the limits of oneButtonOrder: a finger lifted for 150 ms mid-breath splits it', () => {
  // in for 3.15 s with a 150 ms lift in the middle, a 0.5 s pause, out for 3 s
  const l = log('begin', ['in', 500, 1500], ['in', 150, 1500], ['out', 500, 3000], 900, 'begin')
  const [split] = kitesOf(oneOf(l), 'oneButtonOrder')
  assert.deepEqual(parts(split), [500, 1500, 150, 1500])
  assert.deepEqual(split.flags, { followed: 1 })     // the out-breath came with no kite open
  assert.equal(readLog(oneOf(l), 'oneButtonOrder').outside, 1)
  const [known] = kitesOf(l, 'oneButtonOrder')
  assert.deepEqual(known.flags, { splitBreath: 1, followed: 1 })
  // With a quick turn after it, the kite looks whole. Two pads would know; one button can only doubt.
  const quick = log('begin', ['in', 500, 1500], ['in', 150, 1500], ['out', 200, 3000])
  assert.deepEqual(parts(kitesOf(oneOf(quick), 'oneButtonOrder')[0]), [500, 1500, 150, 4700])
  assert.deepEqual(kitesOf(oneOf(quick), 'oneButtonOrder')[0].flags, { turnUnsure: 1 })
  assert.equal(kitesOf(quick, 'oneButtonOrder')[0].flags.splitBreath, 1)
  // The other two rules heal it.
  // One button cannot be sure that it healed a lift and not a turn.
  for (const [ll, rule, flags] of [[l, 'twoPads', { slip: 1 }], [l, 'oneButton300', { slip: 1 }], [oneOf(l), 'oneButton300', { pauseLost: 1 }]]) {
    const [k] = kitesOf(ll, rule)
    assert.deepEqual(parts(k), [500, 3150, 500, 3000], rule)
    assert.deepEqual(k.flags, flags, rule)
  }
})

test('oneButtonOrder: where the turn begins', () => {
  const turn = (inMs, gap) => kitesOf(log('begin', ['one', 500, inMs], ['one', gap, 2000]), 'oneButtonOrder')[0]
  assert.deepEqual(parts(turn(1000, 80)), [500, 1000, 80, 2000])
  assert.deepEqual(turn(1000, 79).flags, { pauseLost: 1, unfinished: 1 }) // too quick to be a turn
  assert.equal(turn(999, 299).ended, 'unfinished')                         // too short a hold for a quick turn
  assert.deepEqual(parts(turn(999, 300)), [500, 999, 300, 2000])           // W15's gap still turns it
  const tap = turn(299, 400)                                               // a tap in the rest is ignored
  assert.deepEqual([tap.rest, tap.in, tap.out], [1199, 2000, null])
})

test('two pads: slips heal on one side, a turn never does', () => {
  const one = (...steps) => kitesOf(log('begin', ...steps), 'twoPads')[0]
  assert.deepEqual(parts(one(['in', 500, 1500], ['in', 299, 1500], ['out', 400, 3000])), [500, 3299, 400, 3000])
  assert.deepEqual(parts(one(['in', 500, 3000], ['out', 1, 3000])), [500, 3000, 1, 3000])
  // a tap on the wrong pad during the in-breath
  assert.deepEqual(parts(one(['in', 500, 1500], ['out', 50, 100], ['in', 50, 1500], ['out', 400, 3000])), [500, 3200, 400, 3000])
  // a lift of 300 ms or more is a real pause, and says the breath was split
  const split = one(['in', 500, 1500], ['in', 300, 1500], ['out', 400, 3000])
  assert.deepEqual(parts(split), [500, 3000, 700, 3000])
  assert.deepEqual(split.flags, { splitBreath: 1 })
  // the out-breath broken in two: the kite ended at the first half
  const cut = one(['in', 500, 3000], ['out', 400, 1500], ['out', 400, 1500])
  assert.deepEqual(parts(cut), [500, 3000, 400, 1500])
  assert.deepEqual(cut.flags, { followed: 1 })
  assert.equal(one(['out', 500, 3000], ['in', 400, 3000], ['out', 400, 3000]).flags.reversed, 1)
})

test('two pads: rollover (D60)', () => {
  const first = (rule, ...list) =>
    kitesOf([{ t: 0, type: 'begin' }, ...list.map(([t, type, pad]) => ({ t, type, pad }))], rule)[0]
  // out pressed before in is let go: a turn with no pause, and the old hold is dead
  const overlap = [[500, 'press', 'in'], [3500, 'press', 'out'], [3600, 'release', 'in'], [6500, 'release', 'out']]
  assert.deepEqual(parts(first('twoPads', ...overlap)), [500, 3000, 0, 3000])
  assert.deepEqual(parts(first('twoPads', [500, 'press', 'in'], [3500, 'press', 'out'], [6500, 'release', 'out'], [8000, 'release', 'in'])), [500, 3000, 0, 3000])
  // a brush of the other pad falls back to the one still held
  assert.deepEqual(parts(first('twoPads', [500, 'press', 'in'], [2000, 'press', 'out'], [2200, 'release', 'out'],
    [3500, 'release', 'in'], [4000, 'press', 'out'], [7000, 'release', 'out'])), [500, 3000, 500, 3000])
  // one button sees the overlap as a single hold
  assert.equal(first('oneButtonOrder', ...overlap).flags.pauseLost, 1)
})

test('begin: quick, repeated, early and forgotten', () => {
  const whole = [['in', 500, 3000], ['out', 400, 3000]]
  // begin 100 ms after the out-breath: the kite is whole
  assert.deepEqual(kitesOf(log('begin', ...whole, 100, 'begin', ...whole), 'twoPads').map((k) => k.ended), ['flown', 'flown'])
  // a second begin before any breath re-times the rest and costs nothing
  const twice = kitesOf(log('begin', 2000, 'begin', ...whole), 'twoPads')
  assert.equal(twice.length, 1)
  assert.equal(twice[0].rest, 500)
  assert.equal(twice[0].ms, 2000 + 6900)               // but its time still counts toward the caps
  // begin after an in-breath: an attempt with no out-breath
  const early = kitesOf(log('begin', ['in', 500, 3000], 500, 'begin', ...whole), 'twoPads')
  assert.deepEqual(early.map((k) => [k.ended, k.scored]), [['unfinished', true], ['flown', true]])
  // the next breath with no begin is not a kite
  for (const [wait, flags] of [[900, { followed: 1 }], [1499, { followed: 1 }], [1500, {}]]) {
    const forgot = readLog(log('begin', ...whole, ['in', wait, 3000], ['out', 400, 3000]), 'twoPads')
    assert.deepEqual([forgot.kites.length, forgot.outside], [1, 2])
    assert.deepEqual(forgot.kites[0].flags, flags)   // later than 1.5 s it says nothing about the kite
  }
  assert.equal(kitesOf(log(...whole), 'twoPads').length, 0)
})

test('a kite the game let go is unscored; one already breathed out is kept', () => {
  const base = log('begin', ['in', 500, 3000], ['out', 400, 1000])
  const cut = kitesOf([...base.slice(0, -1), { t: 5500, type: 'close', why: 'hidden' }], 'twoPads')[0]
  assert.deepEqual([cut.ended, cut.scored], ['hidden', false])
  const kept = kitesOf([...base, { t: base.at(-1).t + 100, type: 'close', why: 'stop' }], 'twoPads')[0]
  assert.deepEqual([kept.ended, kept.scored], ['flown', true])
})

test('a touch the phone took away is a release', () => {
  const l = log('begin', ['in', 500, 3000], ['out', 400, 3000])
  l[2].how = 'cancelled'
  const [k] = kitesOf(l, 'twoPads')
  assert.deepEqual([k.ended, parts(k)], ['flown', [500, 3000, 400, 3000]])
})

test('a one-button log cannot say which side a hold was', () => {
  const [k] = kitesOf(log('begin', ['one', 500, 3000], ['one', 200, 3000]), 'twoPads')
  assert.deepEqual(k.flags, { sidesGuessed: 1 })
})

test('oneButton300 agrees with the Kite parser it stands for', () => {
  const rng = seeded(7)
  for (let n = 0; n < 500; n++) {
    const steps = Array.from({ length: 6 }, () => ['one', Math.round(rng.between(20, 700)), Math.round(rng.between(20, 1500))])
    const l = log('begin', ...steps)
    let at = l[0].t
    const segs = l.slice(1).map((e) => {
      const s = { phase: e.type === 'press' ? 'pause' : 'in', t0: at, t1: e.t }
      at = e.t
      return s
    })
    const holds = normalizeSegments(segs).filter((s) => s.phase === 'in').map((s) => s.t1 - s.t0)
    const [k] = kitesOf(l, 'oneButton300')
    assert.equal(k.in, holds[0] ?? null)
    assert.equal(k.out, holds[1] ?? null)
  }
})

test('every rule keeps every millisecond of a finished kite', () => {
  const rng = seeded(8)
  let flown = 0
  for (let n = 0; n < 500; n++) {
    const steps = Array.from({ length: 5 }, () => [rng.pick(['in', 'out']), Math.round(rng.between(0, 700)), Math.round(rng.between(20, 2500))])
    for (const rule of INPUT_RULES) {
      for (const k of kitesOf(log('begin', ...steps), rule)) {
        if (k.ended !== 'flown') continue
        flown++
        assert.equal(k.rest + k.in + k.pause + k.out, k.end - k.begin, `${rule} ${JSON.stringify(steps)}`)
      }
    }
  }
  assert.ok(flown > 500)
})

test('a turn too quick for one button is flagged however the kite ends', () => {
  const fused = [['one', 500, 3000], ['one', 40, 3000]]
  const ended = (...after) => kitesOf(log('begin', ...fused, ...after), 'oneButtonOrder')[0]
  const closed = (why) => {
    const l = log('begin', ...fused)
    return kitesOf([...l, { t: l.at(-1).t + 10000, type: 'close', why }], 'oneButtonOrder')[0]
  }
  assert.deepEqual([ended().ended, ended().flags.pauseLost], ['unfinished', 1])
  for (const why of ['idle', 'held', 'cap', 'stop', 'hidden']) assert.deepEqual([closed(why).ended, closed(why).flags.pauseLost], [why, 1])
  // The next breath is taken for this one's out-breath: a kite is flown, and it is in doubt.
  const flown = ended(['one', 2000, 2500])
  assert.deepEqual([flown.ended, flown.flags.pauseLost, inDoubt(flown)], ['flown', 1, true])
  // A bounce as the finger lands is a slip: nobody breathes in for 50 ms.
  assert.deepEqual(kitesOf(log('begin', ['one', 500, 50], ['one', 40, 3000], ['one', 500, 3000]), 'oneButtonOrder')[0].flags, { slip: 1 })
})

test('two thumbs taking turns on one button: the second finger shows where the turn may have been', () => {
  const l = [{ t: 0, type: 'begin' }, { t: 500, type: 'press', pad: 'one' }, { t: 3500, type: 'note', what: 'second', pad: 'one' },
    { t: 3600, type: 'note', what: 'secondUp', pad: 'one' }, { t: 6500, type: 'release', pad: 'one' }]
  assert.equal(kitesOf(l, 'oneButtonOrder')[0].flags.pauseLost, 1)
  assert.equal(kitesOf(l.filter((e) => e.type !== 'note'), 'oneButtonOrder')[0].flags.pauseLost, undefined)
})
