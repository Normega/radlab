// Y2 of the player fixes: a press that cannot work is answered at once.
// The people are made up (people.js); this says what the controls do with their presses.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createDay, createRound } from '../core/index.js'
import { createBegin } from './begin.js'
import { createBelly } from './belly.js'
import { createFlow } from './flow.js'
import { createTouches } from './marks.js'
import { createThumb } from './thumb.js'
import { tapAt } from './people.js'
import { bench } from './bench.mjs'

const own = (wrap) => wrap(createRound({ spec: { kind: 'own' }, load: createDay() }))
const until = (round, from, to) => { for (let t = from; t < to; t += 16) round.advance(t); round.advance(to) }

for (const id of ['begin', 'flow', 'thumb', 'touches']) {
  test(`${id}: a quick tapper is told at once, and stays told`, () => {
    for (let seed = 1; seed <= 100; seed++) {
      for (const only of id === 'thumb' ? [null] : id === 'touches' ? [null, 'top', 'bottom'] : [null, 'in', 'out']) {
        const { first, tips } = tapAt(id, seed, { only })
        // a quick touch is right by itself: it takes three to show that no breath came between
        const wait = id === 'touches' ? 2400 : 20
        assert.ok(tips[0]?.tip && tips[0].t - first <= wait, `${id} ${only} ${seed}: ${JSON.stringify(tips)}, first let go at ${first}`)
        assert.ok(tips.at(-1).tip, `${id} ${only} ${seed}: ${JSON.stringify(tips)}`)
      }
    }
  })
}
test('nine presses of half a second are told by the second', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const { tips } = tapAt('flow', seed, { holds: [400, 800], gaps: [400, 900], only: 'out' })
    assert.equal(tips[0]?.tip, 'hold')
    assert.ok(tips[0].t < 500 + 2 * 1700)
  }
})

test('flow: "breathe in" held first is answered at 0.3 s, all the way through, until a real out-breath', () => {
  const flow = own(createFlow)
  flow.press('in', 1000)
  until(flow, 1000, 1280); assert.equal(flow.view(1280).tip, null)
  until(flow, 1280, 1310); assert.equal(flow.view(1310).tip, 'outFirst')
  until(flow, 1310, 15000); assert.equal(flow.view(15000).tip, 'outFirst')
  flow.release('in', 15000)
  assert.equal(flow.view(15100).tip, 'outFirst')
  flow.press('out', 16000)
  until(flow, 16000, 16310); assert.equal(flow.view(16310).tip, null)
})
test('begin: any pad before begin is answered, and begin clears it', () => {
  const round = own(createBegin)
  round.press('out', 1000); round.release('out', 1100)
  assert.equal(round.view(1100).tip, 'outFirst')
  round.begin(2000)
  assert.equal(round.view(2000).tip, null)
  round.press('in', 2500); round.release('in', 2600)
  assert.equal(round.view(2700).tip, 'hold')
})
test('it goes with the next press as long as a breath, or at stop, and never shows in a call', () => {
  const flow = own(createFlow)
  const tap = (t) => { flow.press('out', t); flow.release('out', t + 100) }
  tap(1000); assert.equal(flow.view(1200).tip, 'hold')
  flow.press('out', 2000); until(flow, 2000, 2900); assert.equal(flow.view(2900).tip, 'hold')
  until(flow, 2900, 3010); assert.equal(flow.view(3010).tip, null)
  flow.release('out', 4000); until(flow, 4000, 9000)
  tap(9000); flow.letGo('stop', 9200); assert.equal(flow.view(9200).tip, null)

  const hidden = createFlow(createRound({ spec: { kind: 'hidden', row: 'even' }, size: 'small', load: createDay() }))
  for (const [t, what, pad] of [[0, 'press', 'out'], [1500, 'release', 'out'], [2000, 'press', 'in'], [5000, 'release', 'in'], [5500, 'press', 'out'], [8500, 'release', 'out']]) { until(hidden, t - 16, t); hidden[what](pad, t) }
  until(hidden, 8500, 9500)
  hidden.press('in', 9500); hidden.release('in', 9600); hidden.press('in', 9900); until(hidden, 9900, 11000)
  assert.deepEqual([hidden.view(11000).state, hidden.view(11000).tip], ['call', null])
})
test('a stray touch, a short lift and a natural kite bring no tip', () => {
  const flow = own(createFlow)
  const seen = new Set()
  const events = [[0, 'press', 'out'], [1500, 'release', 'out'], [1700, 'press', 'in'], [2500, 'press', 'out'], [2600, 'release', 'out'], [3000, 'release', 'in'], [3100, 'press', 'in'], [3200, 'release', 'in'],
    [3400, 'press', 'out'], [5900, 'release', 'out']]
  let i = 0
  for (let t = 0; t < 7000; t += 10) { while (events[i]?.[0] <= t) { const [, what, pad] = events[i++]; flow[what](pad, t) } flow.advance(t); seen.add(flow.view(t).tip) }
  assert.deepEqual([[...seen], flow.kites.length], [[null], 1])
})
test('two whole out-breaths with no in-breath between are shown how at once', () => {
  const flow = own(createFlow)
  for (const t of [0, 5000]) { until(flow, t, t); flow.press('out', t); until(flow, t, t + 2500); flow.release('out', t + 2500) }
  assert.deepEqual([flow.view(7600).howTo, flow.view(7600).tip], [true, null])
})

test('thumb: a thumb that rests on the track without sliding is told after 3 s; one sliding up first is told where to start', () => {
  const round = own(createThumb)
  round.thumb.down(1000, 200)
  until(round, 1000, 3900); assert.equal(round.view(3900).tip, null)
  until(round, 3900, 4020); assert.equal(round.view(4020).tip, 'hold')
  let t = 4020
  const slide = (by, ms) => { for (let n = 1; n <= ms / 16; n++) { t += 16; round.thumb.move(t, (y += by * 16)); round.advance(t) } }
  let y = 200
  slide(0.06, 1500); assert.equal(round.view(t).tip, null)       // a slide down: the way in
  const up = own(createThumb)
  up.thumb.down(0, 300)
  for (t = 16; t < 1000; t += 16) { up.thumb.move(t, 300 - 0.06 * t); up.advance(t) }
  assert.equal(up.view(t).tip, 'outFirst')
})
test('touches: the top first is told where to start; a finger that comes back too soon is told', () => {
  const round = own((r) => createFlow(r, { lazyIn: true }))
  const to = createTouches(round)
  to.down('top', 1000); assert.equal(round.view(1000).tip, 'outFirst')
  to.up('top', 1200); to.down('bottom', 3000); assert.equal(round.view(3000).tip, null)
  to.up('bottom', 3200); to.down('bottom', 3400); assert.equal(round.view(3400).tip, 'hold')
})
test('belly: a phone that was moved, or feels nothing for 12 s, says so', () => {
  const round = own(createBelly)
  for (let t = 0; t < 11500; t += 16) { round.belly.feel(t, 0); round.advance(t) }
  assert.equal(round.view(11500).tip, null)
  for (let t = 11504; t < 13500; t += 16) { round.belly.feel(t, 0); round.advance(t) }
  assert.equal(round.view(13500).tip, 'hold')
  round.letGo('stop', 13500)
  round.belly.feel(13520, 20)
  assert.equal(round.view(13520).tip, 'hold')
})

test('people who press as asked seldom see a tip', () => {
  for (const id of ['begin', 'flow', 'thumb', 'touches']) {
    const calm = bench(id, 40, { guesses: { forget: 0, stray: 0, lift: 0, stall: 0 } })
    assert.ok(calm.tips <= 0.1, `${id}: ${calm.tips} a round`)
  }
})
