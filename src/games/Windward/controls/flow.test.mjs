import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRound, replayRound } from '../core/index.js'
import { createFlow } from './flow.js'
import { createTaps, createTouches } from './marks.js'
import { createFingers, timeOf } from './fingers.js'
import { createThumb } from './thumb.js'

const OWN = { kind: 'own' }
const EVEN = { kind: 'plan', row: 'even' }
const four = (k) => [k.rest, k.in, k.pause, k.out]

// Plays [time, what, pad] with a screen that draws every 16 ms.
function player(play, frame = 16) {
  let t = 0
  const go = (to) => { while (t + frame <= to) { t += frame; play.advance(t) } }
  return {
    go,
    do: (list) => list.forEach(([at, what, pad]) => { go(at); play[what](pad, at) }),
    get t() { return t },
  }
}
const breath = (t, rest, i, pause, o) => [
  [t + rest, 'press', 'in'], [t + rest + i, 'release', 'in'],
  [t + rest + i + pause, 'press', 'out'], [t + rest + i + pause + o, 'release', 'out'],
]
const runIn = (t) => [[t, 'press', 'out'], [t + 2000, 'release', 'out']]

test('an out-breath joins, and each one after it ends a kite and starts the next, exactly', () => {
  const flow = createFlow(createRound({ spec: OWN }))
  const p = player(flow)
  const list = runIn(1000)
  let t = 3000
  const shapes = [[100, 2000, 100, 2500], [250, 2100, 0, 2600], [400, 2200, 300, 2700], [900, 2300, 1000, 2800], [3000, 3000, 3000, 3000], [60, 2000, 90, 2000]]
  for (const s of shapes) { list.push(...breath(t, ...s)); t += s.reduce((a, b) => a + b) }
  p.do(list); p.go(t + 500)
  const got = flow.result()
  assert.deepEqual(got.kites.map(four), shapes)
  assert.equal(got.endedBy, 'flown')
  assert.deepEqual(replayRound(got).kites, got.kites)
})

test('resting for several breaths uses no slot, counts nothing once put away, and an out-breath comes back', () => {
  const flow = createFlow(createRound({ spec: EVEN, size: 'small' }))
  const p = player(flow)
  p.do([...runIn(1000), ...breath(3000, 500, 3000, 500, 3000)])
  p.go(11000)
  assert.equal(flow.view(11000).phase, 'rest')
  p.go(14300)
  assert.deepEqual([flow.view(14300).state, flow.view(14300).used, flow.aside.putAway], ['wait', 1, 1])
  p.go(60000)
  p.do([...runIn(60000), ...breath(62000, 500, 3000, 500, 3000)]); p.go(70000)
  const got = flow.result()
  assert.deepEqual(got.kites.map(four), [[500, 3000, 500, 3000], [500, 3000, 500, 3000]])
  // two kites, two run-ins, one 4 s wait before it was put away, and 1 s of the next
  assert.equal(flow.time(70000).total, 14000 + 4000 + 4000 + 1000)
})

test('an in-breath with no out-breath before it asks for one, and costs nothing', () => {
  const flow = createFlow(createRound({ spec: OWN }))
  const p = player(flow)
  p.do([[1000, 'press', 'in'], [3000, 'release', 'in']])
  assert.deepEqual([flow.view(3000).cue, flow.view(3000).used], ['joinOut', 0])
  p.do([[3300, 'press', 'out'], [6000, 'release', 'out']])
  assert.deepEqual([flow.view(6100).cue, flow.view(6100).phase], [null, 'rest'])
})

test('the blind spot: a quick breath left unpressed, then "breathe in", reads as one long rest', () => {
  const flow = createFlow(createRound({ spec: OWN }))
  player(flow).do([...runIn(1000), ...breath(3000, 3500, 2000, 200, 2000), [11200, 'press', 'out']])
  assert.equal(flow.result().kites[0].rest, 3500)
})

test('a lift under 0.3 s in an out-breath is a slip; so is a tap on "in" in the rest', () => {
  const flow = createFlow(createRound({ spec: OWN }))
  const p = player(flow)
  p.do([...runIn(1000), [3300, 'press', 'in'], [3400, 'release', 'in'], [3900, 'press', 'in'], [6000, 'release', 'in'],
    [6200, 'press', 'out'], [7000, 'release', 'out'], [7250, 'press', 'out'], [9000, 'release', 'out']])
  p.go(9500)
  assert.deepEqual(flow.result().kites.map(four), [[900, 2100, 200, 2800]])
})

test('thumbs that overlap at the bottom of the breath turn there; a stray touch does not', () => {
  const flow = createFlow(createRound({ spec: OWN }))
  const p = player(flow)
  p.do([...runIn(1000), ...breath(3000, 200, 2000, 200, 2000).slice(0, 3),
    [6000, 'press', 'in'], [6100, 'release', 'in'],                    // stray, in the out-breath
    [7400, 'press', 'in'], [7500, 'release', 'out'], [9400, 'release', 'in'], [9600, 'press', 'out'], [11600, 'release', 'out']])
  p.go(12000)
  assert.deepEqual(flow.result().kites.map(four), [[200, 2000, 200, 2000], [0, 2000, 200, 2000]])
})

test('stop in the rest costs nothing, in a kite it lets go, and a finished kite stays finished', () => {
  const flow = createFlow(createRound({ spec: OWN }))
  const p = player(flow)
  p.do(runIn(1000)); p.go(3500); flow.letGo('stop', 3500)
  assert.equal(flow.view(3500).used, 0)
  p.do([...runIn(4000), ...breath(6000, 200, 2000, 200, 2000)])
  flow.letGo('hidden', 10500)                                          // 100 ms after the out-breath
  p.do([...runIn(12000), [14200, 'press', 'in']]); p.go(15000); flow.letGo('stop', 15000); flow.release('in', 15010)
  const got = flow.result()
  assert.deepEqual(got.kites.map((k) => k.ended), ['flown', 'stop'])
  assert.deepEqual(four(got.kites[0]), [200, 2000, 200, 2000])
})

test('the bead starts where the out-breath ended, and the engine keeps every cap', () => {
  const flow = createFlow(createRound({ spec: EVEN }))
  const p = player(flow)
  p.do(runIn(1000)); p.go(3400)
  assert.deepEqual([flow.view(3400).bead.part, Math.round(flow.view(3400).bead.through * 500)], ['rest', 400])
  assert.equal(flow.view(3600).bead.part, 'in')
  p.do([[3500, 'press', 'in']]); p.go(16000)
  assert.deepEqual([flow.result().kites[0].ended, flow.view(16000).state], ['held', 'wait'])
})

test('a kite let go with a pad held does not stand in the way of the next one', () => {
  for (const cut of [(flow, t) => flow.letGo('hidden', t), (flow, t) => flow.setSize('small', t), (flow, t) => flow.advance(t + 13000)]) {
    const flow = createFlow(createRound({ spec: EVEN }))
    const p = player(flow)
    p.do([...runIn(1000), [3500, 'press', 'in']]); p.go(4500); cut(flow, 4500)
    p.go(18000); flow.release('in', 18000)
    p.do([...runIn(19000), ...breath(21000, 500, 3000, 500, 3000)]); p.go(28500)
    assert.deepEqual(flow.result().kites.map((k) => k.ended)[1], 'flown')
  }
})

test('a slow screen changes nothing', () => {
  const list = [...runIn(1000), ...breath(3000, 300, 2000, 300, 2000), ...breath(7600, 300, 2000, 300, 2000)]
  const fly = (frame) => { const flow = createFlow(createRound({ spec: OWN })); const p = player(flow, frame); p.do(list); p.go(13000); return flow.result().kites }
  assert.deepEqual(fly(700), fly(16))
})

test('dizzy ends the round from a rest', () => {
  const flow = createFlow(createRound({ spec: OWN }))
  player(flow).do(runIn(1000))
  flow.end('dizzy', 3200)
  assert.deepEqual([flow.over, flow.view(3300).endedBy], [true, 'dizzy'])
})

// ── marks ──
const lazy = (spec = OWN) => createFlow(createRound({ spec }), { lazyIn: true })
test('touches: a finger down while the breath is still gives all four parts', () => {
  const flow = lazy()
  const touches = createTouches(flow)
  for (const [what, where, t] of [['down', 'bottom', 1000], ['up', 'bottom', 1200], ['down', 'top', 3400], ['up', 'top', 3550], ['down', 'bottom', 6000], ['up', 'bottom', 6150],
    ['down', 'top', 8000], ['up', 'top', 11000], ['down', 'bottom', 13000]]) touches[what](where, t)
  flow.advance(14000)
  assert.deepEqual(flow.result().kites.map(four), [[200, 2200, 150, 2450], [150, 1850, 3000, 2000]])
})
test('touches: a top left out costs no slot, and the next bottom starts afresh', () => {
  const flow = lazy()
  const touches = createTouches(flow)
  for (const [what, where, t] of [['down', 'bottom', 1000], ['up', 'bottom', 1200], ['down', 'bottom', 6000], ['up', 'bottom', 6200], ['down', 'top', 8000], ['up', 'top', 8200], ['down', 'bottom', 10200]]) touches[what](where, t)
  flow.advance(11000)
  assert.deepEqual(flow.result().kites.map(four), [[200, 1800, 200, 2000]])
  flow.advance(30000)
  assert.deepEqual([flow.view(30000).used, flow.view(30000).state], [1, 'wait'])
})
test('taps: one left out turns every later part into another', () => {
  const flow = lazy()
  const taps = createTaps(flow)
  for (const t of [1000, 1200, 3200, /* 3400 left out */ 5400, 5700, 7700, 7900]) taps.tap(t)
  flow.advance(9000)
  assert.deepEqual(four(flow.result().kites[0]).slice(0, 3), [200, 2000, 2200])
})

// ── thumb ──
test('thumb: moves and stops become the four parts, and lifting is the same as stopping', () => {
  const round = createThumb(createRound({ spec: OWN }))
  const { thumb } = round
  const speed = 0.08
  let t = 0
  let y = 200
  let far = 0
  const step = (ms, v) => { for (let n = 0; n < ms / 10; n++) { t += 10; y -= v * 10; far = Math.max(far, y); if (thumb.on && v) thumb.move(t, Math.round(y)); round.advance(t) } }
  thumb.down(t, y)
  step(500, 0); step(2000, -speed)
  for (const [rest, i, pause, o] of [[800, 2000, 200, 2500], [200, 2500, 3000, 2000]]) {
    step(rest, 0); step(i, speed)
    if (pause > 1000) { thumb.up(t); step(pause, 0); y = 300; thumb.down(t, y) } else step(pause, 0)
    step(o, -speed)
  }
  step(1500, 0)
  const kites = round.result().kites.map(four)
  assert.equal(kites.length, 2)
  ;[[800, 2000, 200, 2500], [200, 2500, 3000, 2000]].forEach((want, n) => want.forEach((ms, k) => assert.ok(Math.abs(kites[n][k] - ms) <= 60, `${kites[n]}`)))
})

// ── fingers ──
test('fingers: first press and last release count, a slide changes pads, a stop lets go', () => {
  const said = []
  const to = { press: (p, t) => said.push(`+${p}${t}`), release: (p, t, o) => said.push(`-${p}${t}${o?.how ?? ''}`), note: (w, t) => said.push(`${w}${t}`) }
  const f = createFingers(to)
  f.press('in', 1, 10); f.press('in', 2, 20); f.release(1, 30); f.slide(2, 'out', 40); f.press('in', 3, 50); f.releaseAll(60)
  f.setLive(false); f.press('in', 4, 70)
  assert.deepEqual(said, ['+in10', 'second20', 'secondUp30', '-in40slide', '+out40', '+in50', '-out60forced', '-in60forced'])
  assert.equal(timeOf({ timeStamp: 990 }, 1000), 990)
  assert.equal(timeOf({ timeStamp: 1.7e12 }, 1000), 1000)
})
