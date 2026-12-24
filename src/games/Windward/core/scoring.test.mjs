import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RULES, SIZES, PARTS, planOf, wholeOf } from './rules.js'
import {
  tolFor, isLonger, isEqual, relationsOf, uncleanBy, fitOf, earnedAt, canStillEarn, judgeRound, ownPace, preselectSize,
} from './scoring.js'

const kite = (rest, i, pause, out, more) => ({ rest, in: i, pause, out, ended: 'flown', scored: true, size: 'full', flags: {}, ...more })
const holds = (k, before) => Object.entries(relationsOf(k, before)).filter(([, v]) => v).map(([id]) => id)

test('tolerance (Kitewright self-test 14)', () => {
  assert.deepEqual([2000, 2500, 3000, 500, 4000, 5000, 6000, 0].map(tolFor), [600, 600, 600, 600, 800, 1000, 1200, 500])
})

test('longer and equal never overlap', () => {
  assert.ok(isLonger(4500, 3000)); assert.ok(!isLonger(4499, 3000)); assert.ok(!isLonger(1900, 1000))
  assert.ok(isEqual(3000, 3600)); assert.ok(!isEqual(3000, 3751)); assert.ok(isEqual(5000, 4000))
  for (let b = 300; b <= 9000; b += 50) for (let a = b; a <= 9000; a += 50) assert.ok(!(isLonger(a, b) && isEqual(a, b)))
})

test('clean-kite limits', () => {
  assert.deepEqual(uncleanBy(kite(100, 1900, 100, 1900)), [])
  assert.deepEqual(uncleanBy(kite(100, 1899, 100, 1900)), ['wholeShort'])
  assert.deepEqual(uncleanBy(kite(99, 999, 4001, 9001)), ['restShort', 'inShort', 'pauseLong', 'outLong'])
  assert.deepEqual(uncleanBy(kite(500, 3000, 0, 3000)), ['pauseShort'])
  assert.deepEqual(uncleanBy(kite(500, 3000, 0, null, { ended: 'unfinished' })), ['unfinished'])
})

test('N6: a turn of 0.1 s counts now, and an older log keeps the 0.3 s it was flown under', () => {
  const quick = kite(100, 3000, 200, 3000)
  assert.equal(relationsOf(quick).even, true)
  for (const old of ['windward-1', 'windward-2']) {
    assert.deepEqual(uncleanBy(quick, old), ['restShort', 'pauseShort'], old)
    assert.equal(relationsOf(quick, null, old).even, false, old)
    assert.equal(judgeRound({ kind: 'rule', row: 'even' }, [quick], {}, old).kites[0].success, false, old)
    assert.deepEqual(uncleanBy(kite(300, 3000, 300, 3000), old), [], old)
  }
  assert.equal(judgeRound({ kind: 'rule', row: 'even' }, [quick]).kites[0].success, true)
})

test('each level 1 relation', () => {
  assert.deepEqual(holds(kite(500, 3000, 500, 3000)), ['clean', 'even'])
  assert.deepEqual(holds(kite(500, 4500, 500, 4500)), ['clean', 'even', 'slow'])
  assert.deepEqual(holds(kite(500, 3000, 500, 4500)), ['clean', 'longTail'])
  assert.deepEqual(holds(kite(500, 4500, 500, 3000)), ['clean', 'tallTop'])
  assert.deepEqual(holds(kite(500, 3000, 1500, 3000)), ['clean', 'even', 'rightWing'])
  assert.deepEqual(holds(kite(1500, 3000, 500, 3000)), ['clean', 'even', 'leftWing'])
  assert.deepEqual(holds(kite(2500, 2400, 2600, 2500)), ['clean', 'even', 'slow', 'square'])
  assert.deepEqual(holds(kite(2000, 2700, 2000, 2000)), ['clean'])
  assert.deepEqual(holds(kite(500, 3000, 500, 3500), kite(500, 3300, 900, 3000)), ['clean', 'even', 'matched'])
  assert.equal(relationsOf(kite(500, 3000, 500, 3000)).matched, null)
  assert.ok(relationsOf(kite(500, 2700, 500, 2700, { size: 'small' })).slow)
})

test('fit and fast', () => {
  const plan = planOf('even', 'full')
  assert.ok(fitOf(kite(1100, 6000, 0, 4000), plan).fit)
  assert.deepEqual(fitOf(kite(1101, 6001, 0, 4000), plan).off, ['rest', 'in'])
  // D47 at small size: fast under 4.2 s of in + out and 4.9 s in all
  const tail = planOf('longTail', 'small')
  assert.ok(fitOf(kite(0, 1800, 0, 2399), tail).fast)
  assert.ok(!fitOf(kite(0, 1800, 0, 2400), tail).fast)
})

test('4 of the last 5, fresh each round and at each size', () => {
  const m = (s) => [...s].map((c) => c === '1')
  assert.equal(earnedAt(m('1111')), 3)
  assert.equal(earnedAt(m('101011')), -1)
  assert.equal(earnedAt(m('010111')), 5)
  assert.equal(earnedAt(m('101110')), 4)
  assert.ok(canStillEarn(m('01'), 4)); assert.ok(!canStillEarn(m('1010'), 2))
  const good = kite(500, 5000, 500, 5000)
  const small = kite(500, 3000, 500, 3000, { size: 'small' })
  const spec = { kind: 'plan', row: 'even' }
  assert.ok(judgeRound(spec, [good, good, good, good]).earned)
  const changed = judgeRound(spec, [good, good, good, small, small])
  assert.deepEqual([changed.earned, changed.marks], [false, [true, true]])
  assert.deepEqual(judgeRound(spec, [good, { ...good, scored: false }]).marks, [true])
})

test('the matched set: its first kite sets the shape and is not in the window', () => {
  const k = kite(500, 3000, 500, 3000)
  const r = judgeRound({ kind: 'rule', row: 'matched' }, [k, k, k, k, kite(500, 5000, 500, 3000), k])
  assert.deepEqual(r.kites.map((x) => x.success), [null, true, true, true, false, false])
})

test('an own round judges nothing, and reports its pace', () => {
  const k = (whole) => kite(500, whole / 2 - 500, 500, whole / 2 - 500)
  const kites = [k(3000), k(2998), k(3600), k(4000), k(3400), kite(500, 3000, 0, null, { ended: 'stop', scored: false })]
  const r = judgeRound({ kind: 'own' }, kites)
  assert.deepEqual(r.kites.map((x) => [x.success, x.failed]), Array(6).fill([null, []]))
  assert.deepEqual([r.earned, r.marks], [null, []])
  assert.deepEqual(ownPace(kites), { kites: 5, leftOut: 0, medianWhole: 3400, underFloor: 4, underOwnMin: 1 })
})

test('kites in doubt are left out of the pace and the size', () => {
  const half = kite(500, 1500, 150, 1500, { flags: { followed: 1 } })
  const whole = kite(500, 3000, 500, 3000)
  const kites = [whole, half, whole, half, whole, whole]
  assert.deepEqual(ownPace(kites), { kites: 4, leftOut: 2, medianWhole: 7000, underFloor: 0, underOwnMin: 0 })
  assert.deepEqual(preselectSize(kites), { size: 'full', c0: 7000, kites: 3 })
  for (const flag of ['pauseLost', 'turnUnsure', 'splitBreath', 'reversed', 'followed']) {
    assert.equal(ownPace([{ ...whole, flags: { [flag]: 1 } }]).leftOut, 1, flag)
  }
  assert.equal(ownPace([{ ...whole, flags: { slip: 1 } }]).leftOut, 0)
})

test('size preselect from kites 2 to 6', () => {
  const own = (whole, n = 6) => [kite(9000, 9000, 9000, 9000), ...Array(n - 1).fill(kite(500, whole / 2 - 500, 500, whole / 2 - 500))]
  assert.equal(preselectSize(own(5500)).size, 'full')
  assert.equal(preselectSize(own(5498)).size, 'medium')
  assert.equal(preselectSize(own(4500)).size, 'medium')
  assert.equal(preselectSize(own(4498)).size, 'small')
  assert.deepEqual(preselectSize(own(9000, 3)), { size: 'medium', c0: 9000, kites: 2 })
  assert.equal(preselectSize([]).size, 'medium')
})

test('no plan asks for more than the limits allow', () => {
  for (const row of Object.keys(RULES.plans)) for (const size of SIZES) {
    const p = planOf(row, size)
    assert.ok(p.rest <= 3000 && p.pause <= 3000 && p.rest <= RULES.caps.still)
    assert.ok(p.in <= 6000 && p.out <= 6000)
    assert.ok(wholeOf(p) >= 6800 && wholeOf(p) <= 12000, `${row} ${size}`)
    assert.ok(PARTS.every((part) => p[part] >= 500))
  }
})
