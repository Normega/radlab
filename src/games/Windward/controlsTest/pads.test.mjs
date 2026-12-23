// The page passes every press straight to createPads, so this is the page's own timing.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRound } from '../core/index.js'
import { createPads, timeOf } from './pads.js'
import { encodeLog, summarize } from './results.js'

const setup = (control = 'two', spec = { kind: 'own' }) => {
  const round = createRound({ control, spec })
  const seen = []
  const pads = createPads(round, (pad, on) => seen.push(`${pad}${on ? '+' : '-'}`))
  return { round, pads, seen, log: () => encodeLog(round.result().log) }
}

test('begin 60 ms and 700 ms after the out-breath is let go, on both controls', () => {
  for (const control of ['two', 'one']) for (const gap of [60, 700]) {
    const { round, pads } = setup(control)
    const [a, b] = control === 'one' ? ['one', 'one'] : ['in', 'out']
    let t = 0
    const frames = (to) => { while (t < to) { t = Math.min(to, t + 17); round.advance(t) } }
    for (let n = 0; n < 6; n++) {
      pads.begin(t); frames(t + 500)
      pads.press(a, 1, 'touch', t); frames(t + 2000); pads.release(1, t); frames(t + 400)
      pads.press(b, 1, 'touch', t); frames(t + 2000); pads.release(1, t); frames(t + gap)
    }
    frames(t + 1000)
    assert.deepEqual([round.result().endedBy, round.result().kites.map((k) => k.rest)], ['flown', Array(6).fill(500)], `${control} ${gap}`)
    assert.equal(pads.by(), 'touch')
  }
})

test('two fingers on a pad: the first press and the last release count, the rest are notes', () => {
  const { round, pads, seen, log } = setup('one')
  pads.begin(0)
  pads.press('one', 1, 'touch', 500)
  pads.press('one', 2, 'touch', 3400)
  pads.release(1, 3500, 'cancelled')
  assert.ok(pads.isHeld('one'))
  pads.release(2, 6000)
  pads.release(2, 6100)
  assert.equal(log(), '0b 500p 3400p2 3500P2* 6000P')
  assert.deepEqual(seen, ['one+', 'one-'])
  const s = summarize(round.result())
  assert.deepEqual([s.second, s.cancelled, s.slides], [1, 1, null])
})

test('a finger and a key on one pad, and a key is what a lost window forgets', () => {
  const { pads, log } = setup()
  pads.begin(0)
  pads.press('in', 1, 'touch', 500)
  assert.equal(pads.heldByKey(), false)
  pads.press('in', 'key:ArrowUp', 'keys', 700)
  pads.press('in', 'key:ArrowUp', 'keys', 800)         // the key repeats
  assert.equal(pads.heldByKey(), true)
  pads.releaseAll(2000)
  assert.equal(log(), '0b 500i 700i2 2000I2! 2000I!')
  assert.equal(pads.by(), 'keys+touch')
})

test('a thumb that slides to the other pad lets go of one and presses the other', () => {
  const { round, pads, seen, log } = setup()
  pads.begin(0)
  pads.press('in', 1, 'touch', 500)
  assert.equal(pads.slide(1, 'in', 1000), false)       // still on it
  assert.equal(pads.slide(9, 'out', 1000), false)      // a finger that is not down
  assert.equal(pads.slide(1, 'out', 3500), true)
  pads.release(1, 6500)
  round.advance(7000)
  assert.equal(log(), '0b 500i 3500I~ 3500o~ 6500O')
  const [k] = round.result().kites
  assert.deepEqual([k.ended, k.in, k.pause, k.out], ['flown', 3000, 0, 3000])
  assert.deepEqual(seen, ['in+', 'in-', 'out+', 'out-'])
  assert.deepEqual(summarize(round.result()).slides, { n: 1 })
})

test('while the bead is being watched, presses only leave a note', () => {
  const { round, pads, seen, log } = setup('two', { kind: 'heart', row: 'even' })
  pads.setLive(false)
  pads.begin(100); pads.press('in', 1, 'touch', 200); pads.release(1, 900)
  pads.setLive(true)
  pads.begin(2000)
  assert.equal(log(), '0b0 100i0 1900b')
  assert.deepEqual([seen, round.kiteOpen], [[], true])
})

test("an event's own time, or the time it reached us", () => {
  const now = performance.now()
  assert.equal(timeOf({ timeStamp: now - 40 }), now - 40)
  for (const odd of [undefined, {}, { timeStamp: 0 }, { timeStamp: Date.now() }]) assert.ok(Math.abs(timeOf(odd) - now) < 1000)
})
