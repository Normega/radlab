import test from 'node:test'
import assert from 'node:assert/strict'
import { HOUR_OF, PLACES, layoutFor, overlaps } from './layout.js'
import { drawnFor, hillLine, stringsFor } from './hillLine.js'
import { curve } from './curve.js'

const SIZES = [[360, 640], [390, 844], [430, 932], [768, 1024], [740, 360], [1280, 800], [1920, 1080]]
const each = (fn) => { for (const place of PLACES) for (const [w, h] of SIZES) fn(layoutFor(place, w, h), `${place} ${w}x${h}`) }
const inside = (b, l) => b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= l.w + 0.5 && b.y + b.h <= l.h + 0.5

test('the kite sheet, the controls and the speech card all fit, and the first two never meet', () => {
  each((l, name) => {
    for (const k of ['quiet', 'controls', 'talk']) assert.ok(inside(l[k], l), `${name} ${k}`)
    assert.ok(!overlaps(l.quiet, l.controls), name)
    assert.ok(l.quiet.w >= 200, `${name} quiet is ${l.quiet.w} wide`)
    if (!l.wide) assert.ok(!overlaps(l.quiet, l.top), `${name} top`)
    assert.ok(Math.abs(l.quiet.h / l.quiet.w - 1.1) < 0.01, name)
  })
})

test('every place but home has somewhere for a teacher and a tie for a kite', () => {
  each((l, name) => {
    assert.ok(l.ties.length >= 1, name)
    for (const p of [...l.ties, ...l.kiteSpots]) assert.ok(p.x > 0 && p.x < l.w && p.y > 0 && p.y < l.h, `${name} ${JSON.stringify(p)}`)
    if (l.place === 'home') return
    assert.ok(l.teachers.length >= 1, name)
    for (const t of l.teachers) assert.ok(t.x > 0 && t.x < l.w && t.y - t.height > 0 && t.y < l.h, name)
    if (!l.wide) for (const t of l.teachers) assert.ok(t.y <= l.talk.y, `${name}: the card covers the feet`)
  })
})

test('home: every part is 48 px or more, apart from its neighbours, and three at most start a round', () => {
  for (const [w, h] of SIZES.filter(([, y]) => y > 480)) {
    const { spots } = layoutFor('home', w, h)
    const all = Object.entries(spots)
    for (const [id, { box }] of all) assert.ok(box.w >= 48 && box.h >= 48, `${id} at ${w}`)
    all.forEach(([a, p], i) => all.slice(i + 1).forEach(([b, q]) => assert.ok(!overlaps(p.box, q.box, -1), `${a} meets ${b} at ${w}x${h}`)))
    assert.equal(all.filter(([, s]) => s.starts).length, 3)
  }
})

test('each place has its own hour, and the shed looks up to the fence and the hut', () => {
  assert.equal(new Set(PLACES.filter((p) => p !== 'home').map((p) => HOUR_OF[p])).size, 5)
  each((l, name) => {
    if (l.place === 'shed') { assert.ok(l.figures.bellkeeper && l.things.farHut && l.posts.length > 4, name) }
    if (l.place === 'fence') assert.ok(l.figures.forecaster && l.things.farHut && l.things.shed, name)
  })
})

test('the line of kites never shrinks, is one each to 20, and stays in its sky at any total', () => {
  for (let n = 0; n <= 20; n++) assert.equal(drawnFor(n), n)
  let last = 0
  for (let n = 0; n <= 5000; n += 7) { const d = drawnFor(n); assert.ok(d >= last); last = d }
  for (const [w, h] of SIZES) {
    const { line } = layoutFor('home', w, h)
    for (const total of [0, 1, 2, 5, 6, 11, 12, 20, 21, 30, 100, 1000, 99999]) {
      const got = hillLine(total, line.box, line.foot)
      assert.equal(got.kites.length, drawnFor(total))
      assert.equal(got.strings.length, stringsFor(drawnFor(total)))
      for (const k of got.kites) assert.ok(k.x > 0 && k.x < w && k.y - k.size / 2 > 0 && k.y < line.foot[1] + k.size, `${total} at ${w}x${h}`)
    }
  }
})

test('a ground line passes through its points and never beyond them', () => {
  const f = curve([[0, 0.5], [0.4, 0.2], [0.7, 0.2], [1, 0.6]], 100, 100)
  assert.equal(Math.round(f(40)), 20)
  for (let x = 0; x <= 100; x++) assert.ok(f(x) >= 19.99 && f(x) <= 60.01, `${x}: ${f(x)}`)
})
