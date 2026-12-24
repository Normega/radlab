import test from 'node:test'
import assert from 'node:assert/strict'
import { frameFor, reachFor, tip, facets, outline, slimness, isWhole, reachOf, inkIn } from './geometry.js'
import { COLOURWAYS, PRINTS } from './colourways.js'

const square = { rest: 2500, in: 2500, pause: 2500, out: 2500 }
const sliver = { rest: 300, in: 4000, pause: 300, out: 4000 }

test('in is up, pause right, out down, rest left; pauses run 1.5 times wider', () => {
  const f = { u: 10, cx: 100, cy: 100 }
  assert.deepEqual(tip('in', 2000, f), [100, 80])
  assert.deepEqual(tip('out', 2000, f), [100, 120])
  assert.deepEqual(tip('pause', 2000, f), [130, 100])
  assert.deepEqual(tip('rest', 2000, f), [70, 100])
  assert.equal(reachOf('rest', 1000), 1.5)
})

test('the frame holds the whole reach inside the margin, for a square and a sliver', () => {
  for (const plan of [square, sliver]) {
    const reach = reachFor({ plan })
    const f = frameFor(reach, 340, 380, 16)
    for (const p of ['in', 'pause', 'out', 'rest']) {
      const [x, y] = tip(p, reach[p], f)
      assert.ok(x >= 15.9 && x <= 324.1 && y >= 15.9 && y <= 364.1, `${p} ${x},${y}`)
    }
  }
})

test('the reach grows when a breath runs past the plan', () => {
  const r = reachFor({ plan: sliver, parts: { in: 9000 } })
  assert.ok(r.in >= 9000)
  assert.ok(reachFor({}).in > 0 && reachFor({}).rest > 0)
})

test('a growing kite gains its quarters in order and never draws a missing one', () => {
  const f = { u: 10, cx: 100, cy: 100 }
  assert.equal(facets({ rest: 500 }, f).length, 0)
  assert.deepEqual(facets({ rest: 500, in: 1000 }, f).map((q) => q.a + q.b), ['restin'])
  assert.deepEqual(facets({ rest: 500, in: 1000, pause: 400 }, f).map((q) => q.a + q.b), ['inpause', 'restin'])
  assert.equal(facets(square, f).length, 4)
  assert.equal(outline(square, f).length, 4)
  assert.deepEqual(outline({ rest: 500, in: 1000, pause: 400 }, f), [[100, 90], [106, 100], [100, 100], [92.5, 100]])
  assert.deepEqual(outline({ rest: 500 }, f), [[100, 100], [92.5, 100]])
  assert.equal(isWhole(square), true)
  assert.equal(isWhole({ rest: 500, in: 10 }), false)
})

test('a short rest and pause make a sliver', () => {
  assert.equal(slimness(square), 1.5)
  assert.ok(slimness(sliver) < 0.12)
})

test('ink thins inside a sail only a few px across, so a 0.1 s turn still shows its paper', () => {
  const f = { u: 20, cx: 100, cy: 100 }
  const at = (ms) => inkIn({ rest: ms, in: 3000, pause: ms, out: 3000 }, f)
  assert.equal(at(500), 1)
  assert.ok(at(100) > 0 && at(100) < 0.5 && at(100) < at(200))
  assert.equal(at(0), 1)                               // no sail: a bare line, in full ink
})

test('every colourway has its own print', () => {
  const prints = Object.values(COLOURWAYS).map((c) => c.print)
  assert.equal(new Set(prints).size, prints.length)
  for (const p of prints) assert.ok(PRINTS[p])
})
