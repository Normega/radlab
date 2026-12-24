import test from 'node:test'
import assert from 'node:assert/strict'
import { RULES, planOf, SIZES, tolFor } from '../core/index.js'
import { seeded } from '../core/breather.js'
import { traitsOf, flightPose, tailShape, windOf, dayWind, flightWord, meanTraits, WIDE_MS } from './flight.js'
import { ridgeOf, ridgeUpTo, BASE } from './ridge.js'
import { createTrain, stepTrain, onLine, withinReach } from './train.js'
import { SHAPES, flyOnce, createRun, pastRounds } from './player.js'

const near = (a, b, e = 1e-9) => Math.abs(a - b) < e
const rows = Object.keys(RULES.plans)

test('a small kite flies as a full one of the same shape', () => {
  const full = traitsOf({ rest: 500, in: 4000, pause: 2000, out: 6000 })
  const small = traitsOf({ rest: 250, in: 2000, pause: 1000, out: 3000 })
  for (const k of ['tail', 'climb', 'hang', 'drift']) assert.ok(near(full[k], small[k]))
})

test('traits stay in 0 to 1 for every plan and stop growing past the caps', () => {
  for (const row of rows) for (const size of SIZES) {
    const t = traitsOf(planOf(row, size))
    for (const k of ['tail', 'climb', 'hang', 'drift']) assert.ok(t[k] >= 0 && t[k] <= 1, `${row} ${k}`)
  }
  const long = traitsOf({ rest: 500, in: 2000, pause: 4000, out: 9000 })
  const longer = traitsOf({ rest: 500, in: 2000, pause: 9000, out: 20000 })
  assert.equal(long.tail, 1); assert.equal(longer.tail, 1); assert.equal(longer.hang, 1)
})

test('flight reads the breath and nothing else', () => {
  const parts = { rest: 600, in: 3100, pause: 300, out: 5200 }
  assert.deepEqual(traitsOf({ ...parts, success: true, failed: [] }), traitsOf({ ...parts, success: false, failed: ['out'] }))
})

const word = (k) => flightWord(traitsOf(k))

test('each plan gets the word for its shape, at every size', () => {
  const want = { longTail: 'tail', rightWing: 'hang', tallTop: 'climb', leftWing: 'drift', even: 'steady', square: 'square' }
  for (const [row, w] of Object.entries(want)) for (const size of SIZES) assert.equal(word(planOf(row, size)), w, `${row} ${size}`)
  assert.equal(word({ rest: 500, in: 2000, pause: 0, out: 0 }), 'streamer')
})

test('the word is true of a natural breath (Y10)', () => {
  // the stranger's kite: needle-thin, in and out alike. steady, and nothing about four parts
  assert.equal(word({ rest: 400, in: 4500, pause: 400, out: 4500 }), 'steady')
  assert.equal(word({ rest: 600, in: 2600, pause: 400, out: 3000 }), 'steady')
  // a half-second rest or pause is never called long or wide, whatever its share
  assert.notEqual(word({ rest: 500, in: 1000, pause: 100, out: 1000 }), 'drift')
  assert.notEqual(word({ rest: 100, in: 1000, pause: 600, out: 1100 }), 'hang')
  assert.equal(word({ rest: 1400, in: 2000, pause: 300, out: 2100 }), 'steady')
  assert.equal(word({ rest: 1600, in: 2000, pause: 300, out: 2100 }), 'drift')
  assert.equal(word({ rest: 300, in: 2000, pause: 1700, out: 2100 }), 'hang')
  // in and out not alike: the longer one is named, never "steady"
  assert.equal(word({ rest: 400, in: 3000, pause: 300, out: 3900 }), 'tail')
  assert.equal(word({ rest: 400, in: 3900, pause: 300, out: 3000 }), 'climb')
  // four alike but short is not a square sail
  assert.notEqual(word({ rest: 1000, in: 1200, pause: 1000, out: 1200 }), 'square')
  assert.equal(word({ rest: 1800, in: 2200, pause: 1700, out: 2000 }), 'square')
})

test('over two thousand ordinary breaths, no word says more than the breath did', () => {
  const r = seeded(2412)
  const alike = (a, b) => Math.abs(a - b) <= tolFor(Math.max(a, b))
  const seen = new Set()
  for (let i = 0; i < 2400; i++) {
    const k = { rest: Math.round(r.between(0, 3500)), in: Math.round(r.between(1000, 7000)), pause: Math.round(r.between(0, 3500)), out: Math.round(r.between(1000, 8000)) }
    const w = word(k), id = `${w} ${JSON.stringify(k)}`
    seen.add(w)
    if (w === 'steady') assert.ok(alike(k.in, k.out), id)
    if (w === 'tail') assert.ok(k.out > k.in && !alike(k.in, k.out), id)
    if (w === 'climb') assert.ok(k.in > k.out && !alike(k.in, k.out), id)
    if (w === 'hang') assert.ok(k.pause >= WIDE_MS, id)
    if (w === 'drift') assert.ok(k.rest >= WIDE_MS, id)
    if (w === 'square') assert.ok(Math.min(k.rest, k.in, k.pause, k.out) >= WIDE_MS && alike(Math.max(k.rest, k.in, k.pause, k.out), Math.min(k.rest, k.in, k.pause, k.out)), id)
    if (alike(k.in, k.out)) assert.ok(w !== 'tail' && w !== 'climb', id)
  }
  assert.deepEqual([...seen].sort(), ['climb', 'drift', 'hang', 'square', 'steady', 'tail'])
})

test('the word changes nothing about the flight', () => {
  const k = { rest: 400, in: 4500, pause: 400, out: 4500 }
  const { ms, ...flies } = traitsOf(k)
  assert.deepEqual(ms, k)
  assert.deepEqual(Object.keys(flies).sort(), ['climb', 'drift', 'hang', 'loose', 'tail'])
  assert.deepEqual(flightPose(traitsOf(k), windOf(2), 9, { slot: 3 }), flightPose(flies, windOf(2), 9, { slot: 3 }))
})

test('a kite stays up, within reach and on the same side of the sky', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const wind = windOf(seed)
    for (const row of rows) for (let slot = 0; slot < 6; slot++) for (let t = 0; t < 120; t += 0.37) {
      const p = flightPose(traitsOf(planOf(row, 'medium')), wind, t, { slot })
      assert.ok(p.len > 0.38 && p.len < 1.2, `len ${p.len}`)
      assert.ok(Math.abs(p.a) < 1.4, `angle ${p.a}`)
      assert.ok(Number.isFinite(p.rot))
    }
  }
})

test('each of the six has sky of its own most of the time', () => {
  const winds = [{ dir: 1, strength: 0.4, gust: 0.15, phase: 0.6 }, { dir: 1, strength: 0.95, gust: 1, phase: 4 }, { dir: -1, strength: 0.65, gust: 0.5, phase: 1.2 }, windOf(3)]
  const sets = [...rows.map((r) => Array(6).fill(r)), rows, [...rows].reverse()]
  for (const wind of winds) for (const set of sets) {
    let close = 0, n = 0
    for (let t = 0; t < 120; t += 0.25, n++) {
      const at = set.map((r, slot) => { const p = flightPose(traitsOf(planOf(r, 'medium')), wind, t, { slot }); return [p.len * Math.sin(p.a), p.len * Math.cos(p.a)] })
      if (at.some((a, i) => at.some((b, j) => j > i && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.2))) close++
    }
    assert.ok(close / n < 0.1, `${set.join()} ${(close / n).toFixed(2)}`)
  }
})

test('the same day gives everyone the same wind, and a pose repeats', () => {
  assert.deepEqual(dayWind(41), dayWind(41))
  assert.notDeepEqual(dayWind(41), dayWind(42))
  const tr = traitsOf(planOf('even', 'small'))
  assert.deepEqual(flightPose(tr, dayWind(3), 12.5, { slot: 2 }), flightPose(tr, dayWind(3), 12.5, { slot: 2 }))
})

test('a long out-breath gives a longer, slower tail', () => {
  const wind = windOf(1)
  const end = (row) => tailShape(traitsOf(planOf(row, 'full')), wind, 3).at(-1)[0]
  assert.ok(end('longTail') > end('even') && end('even') > end('tallTop'))
})

test('mean traits of none are a plain kite', () => {
  assert.equal(meanTraits([]).loose, false)
})

test('a ridge runs left to right, edge to edge, inside its strip', () => {
  for (const shape of SHAPES) {
    const { kites } = flyOnce(shape, 5)
    const { pts, spans } = ridgeOf(kites)
    assert.equal(spans.length, 6)
    assert.equal(pts[0][0], 0); assert.equal(pts.at(-1)[0], 1)
    for (let i = 1; i < pts.length; i++) assert.ok(pts[i][0] >= pts[i - 1][0] - 1e-9, shape.id)
    for (const [, y] of pts) assert.ok(y >= 0 && y <= 1)
  }
})

test('a ridge with some kites still to come is level after them, and size makes no bigger hill', () => {
  const two = ridgeOf([planOf('even', 'full'), planOf('tallTop', 'full')])
  const after = two.pts.filter(([x]) => x > two.spans[1][1] + 1e-6)
  assert.ok(after.length && after.every(([, y]) => Math.abs(y - BASE) < 0.02))
  const top = (size) => Math.max(...ridgeOf([planOf('even', size)], { slots: 1 }).pts.map((p) => p[1]))
  assert.ok(Math.abs(top('full') - top('small')) < 0.04)
  assert.ok(near(ridgeUpTo(two.pts, 0.31).at(-1)[0], 0.31))
})

test('the train follows its lead, and a finger cannot pull it to the ground', () => {
  const peg = { x: 100, y: 400 }
  const s = createTrain()
  for (let i = 0; i < 400; i++) stepTrain(s, { peg, auto: { x: 220, y: 150 }, reach: 300, dt: 1 / 60, t: i / 60 })
  const goal = withinReach({ x: 220, y: 150 }, peg, 300)
  assert.ok(Math.hypot(s.lead.x - goal.x, s.lead.y - goal.y) < 2)
  s.held = { x: 500, y: 600 }
  for (let i = 0; i < 400; i++) stepTrain(s, { peg, auto: { x: 220, y: 150 }, reach: 300, dt: 1 / 60, t: 7 + i / 60 })
  assert.ok(s.lead.y <= peg.y - 0.25 * 300 + 1)
  assert.ok(Math.hypot(s.lead.x - peg.x, s.lead.y - peg.y) <= 301)
  assert.ok(s.trace.length <= 90)
  const top = onLine(peg, s.ctrl, s.lead, 1)
  assert.ok(near(top.x, s.lead.x) && near(top.y, s.lead.y))
})

test('play it for me makes the same six kites when its calls are played back', () => {
  for (const shape of SHAPES) {
    const made = flyOnce(shape, 7)
    const run = createRun({ shape, auto: true, speed: 4, seed: 7 })
    const end = made.calls.at(-1).t + 2000
    for (let now = 1000; run.time(now) <= end; now += 16) run.pump(run.time(now))
    assert.ok(run.round.over, shape.id)
    assert.deepEqual(run.round.result().kites.map((k) => [k.rest, k.in, k.pause, k.out]), made.result.kites.map((k) => [k.rest, k.in, k.pause, k.out]), shape.id)
    assert.equal(made.kites.length, 6)
  }
})

test('the mixed round really has six shapes, and past rounds are repeatable', () => {
  const words = new Set(flyOnce(SHAPES.find((s) => s.id === 'mixed'), 3).kites.map((k) => flightWord(traitsOf(k))))
  assert.ok(words.size >= 4, [...words].join())
  assert.deepEqual(pastRounds(4), pastRounds(4))
  assert.equal(pastRounds(30).length, 30)
})
