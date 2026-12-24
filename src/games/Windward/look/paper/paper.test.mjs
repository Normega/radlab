import test from 'node:test'
import assert from 'node:assert/strict'
import { rng, noise1, noise2 } from './rng.js'
import { band, sheet, tear, setBack, stitches, resample, normals, loop, circle, toD } from './edges.js'
import { STOCKS, HOURS, RANKS, CREAM, INK, PENCIL } from './stocks.js'

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

test('the same seed gives the same paper, a different seed a different one', () => {
  const a = rng('x'), b = rng('x'), c = rng('y')
  const [p, q, s] = [a(), b(), c()]
  assert.equal(p, q)
  assert.notEqual(p, s)
  assert.deepEqual(tear([[0, 0], [200, 0]], { seed: 'k' }), tear([[0, 0], [200, 0]], { seed: 'k' }))
  assert.notDeepEqual(tear([[0, 0], [200, 0]], { seed: 'k' }), tear([[0, 0], [200, 0]], { seed: 'j' }))
})

test('noise stays in range and the tiling kind repeats', () => {
  const n = noise1('n'), m = noise2('m', 8)
  for (let x = -20; x < 20; x += 0.37) assert.ok(Math.abs(n(x)) <= 1)
  assert.ok(Math.abs(m(1.3, 2.6) - m(9.3, 10.6)) < 1e-9)
})

test('resample keeps both ends; normals of a left-to-right line point up the screen', () => {
  const line = resample([[0, 0], [100, 0]], 3)
  assert.deepEqual(line[0], [0, 0])
  assert.deepEqual(line.at(-1), [100, 0])
  assert.deepEqual(normals(line)[5].map(Math.round), [0, -1])
  const out = normals(circle(0, 0, 10, 12), true)[0]
  assert.ok(out[0] > 0.9, 'outward on a loop')
})

test('a sheet stays inside its box, whatever the edge', () => {
  for (const edge of ['torn', 'deckle', 'cut']) {
    const { outer, inner } = sheet(300, 120, { seed: edge, edge })
    for (const [x, y] of [...outer, ...inner]) {
      assert.ok(x >= -1 && x <= 301 && y >= -1 && y <= 121, `${edge} ${x},${y}`)
    }
  }
  assert.equal(sheet(10, 10, { edge: 'cut' }).outer.length, 8)
})

test('the printed face sits inside the cream core on a torn edge', () => {
  const top = tear([[0, 50], [400, 50]], { seed: 'a', rough: 5 })
  const face = setBack(top, { seed: 'a', width: 6 })
  top.forEach((p, i) => assert.ok(face[i][1] > p[1], 'set back downward'))
  const b = band({ x1: 400, top: 50, bottom: 200, seed: 'b' })
  assert.equal(b.outer.length, b.inner.length)
  const l = loop(circle(50, 50, 30), { seed: 'l' })
  assert.ok(toD(l.outer).startsWith('M') && toD(l.outer).endsWith('Z'))
})

test('stitches cross the seam, and a short seam still gets one', () => {
  assert.equal(stitches([0, 0], [100, 0]).length, 9)
  assert.equal(stitches([0, 0], [12, 0]).length, 1)
  assert.equal(stitches([0, 0], [3, 0]).length, 0)
  const [x1, y1, x2, y2] = stitches([0, 0], [100, 0])[0]
  assert.ok(y1 < 0 && y2 > 0 && x1 !== x2)
})

test('every hour has the same papers, and ink or cream reads on its page', () => {
  for (const hour of HOURS) {
    const st = STOCKS[hour]
    assert.equal(st.sky.length, 3); assert.equal(st.land.length, 4)
    assert.ok(contrast(st.onPage, st.page) >= 4.5, `${hour} page`)
  }
  assert.ok(contrast(INK, CREAM) >= 7)
  assert.ok(contrast(PENCIL, CREAM) >= 4.5)
  for (const [name, r] of Object.entries(RANKS)) assert.ok(contrast(r.text, r.fill) >= 4.5, name)
})
