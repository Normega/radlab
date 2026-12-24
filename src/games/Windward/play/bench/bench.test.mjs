import test from 'node:test'
import assert from 'node:assert/strict'
import { RULES, createRound, uncleanBy } from '../../core/index.js'
import { BENCH, PARTS, START, allowed, outside, move, roomFor, everyKite, nearest, tidyName, wholeOf } from './limits.js'
import { flyOnce } from '../player.js'

const all = [...everyKite()]

test('the editor makes a fixed, countable set of kites, and the first sheet is one of them', () => {
  assert.equal(all.length, 1423)
  assert.ok(allowed(START))
})

test('every kite the editor can make is inside every limit the engine has', () => {
  const { clean, caps, SLOTS_PER_ROUND } = RULES
  for (const k of all) {
    const id = JSON.stringify(k)
    for (const p of ['in', 'out']) assert.ok(k[p] >= clean.breathMin && k[p] <= clean.breathMax, id)
    for (const p of ['pause', 'rest']) assert.ok(k[p] >= clean.partMin && k[p] <= clean.stillMax && k[p] <= caps.still, id)
    assert.ok(wholeOf(k) >= clean.wholeMin, id)
    assert.ok(wholeOf(k) * SLOTS_PER_ROUND <= caps.round, id)       // six of them fit one round's patterned time
    assert.ok(Math.max(k.in, k.out) < caps.heldKey, id)
    assert.ok(Math.max(k.pause, k.rest) < caps.idle, id)
  }
})

test('every kite is narrower than the game: none sits at an edge of the engine', () => {
  const { clean } = RULES
  for (const k of all) {
    assert.ok(Math.max(k.in, k.out) <= clean.breathMax - 3000)
    assert.ok(Math.max(k.pause, k.rest) <= clean.stillMax - 1000)
    assert.ok(wholeOf(k) >= clean.wholeMin + 2500)
  }
})

test('no quicker kite, no retention kite, no 4-7-8', () => {
  for (const k of all) {
    assert.ok(wholeOf(k) >= 6500)                                    // 9.2 breaths a minute at the quickest
    assert.ok(k.pause <= 3000 && k.rest <= 3000 && k.pause + k.rest <= 5000)
    assert.ok(k.in <= 2 * k.out && k.out <= 2 * k.in)
    assert.ok(wholeOf(k) <= 12000)                                   // no longer than the longest built-in plan
  }
  const longest = Math.max(...Object.values(RULES.plans).flatMap((sizes) => Object.values(sizes)).map(wholeOf))
  assert.equal(BENCH.whole.max, longest)
  assert.ok(!allowed({ rest: 500, in: 4000, pause: 7000, out: 8000 }))
  assert.deepEqual(outside({ rest: 500, in: 2000, pause: 500, out: 6000 }), ['ratio'])
})

test('the engine takes every one as a plan round and calls the kite clean', () => {
  for (const k of all) {
    createRound({ spec: { kind: 'wind', plans: Array(6).fill(k) }, size: 'medium', control: 'two' })
    assert.deepEqual(uncleanBy({ ...k, ended: 'flown', scored: true }).filter((x) => x !== 'unfinished'), [], JSON.stringify(k))
  }
})

test('a breather who keeps the plan flies six fitting kites, for a spread of drawn kites', () => {
  for (let i = 0; i < all.length; i += 41) {
    const k = all[i]
    const { result } = flyOnce({ spec: { kind: 'wind', plans: Array(6).fill(k) }, own: [k], traits: { skill: 1 } }, 3 + i)
    assert.equal(result.kites.length, 6)
    for (const made of result.kites) {
      assert.equal(made.success, true, JSON.stringify(k))
      assert.deepEqual(uncleanBy(made), [])
    }
  }
})

test('a spar stops at the last place the table allows, from any kite, either way', () => {
  for (let i = 0; i < all.length; i += 7) for (const p of PARTS) {
    const k = all[i]
    for (const want of [-99999, 0, 99999, k[p] + 500, k[p] - 500, k[p] + 730]) {
      const next = move(k, p, want)
      assert.ok(allowed(next))
      for (const q of PARTS) if (q !== p) assert.equal(next[q], k[q])
    }
    const [least, most] = roomFor(k, p)
    assert.ok(least <= k[p] && k[p] <= most)
    assert.ok(!allowed({ ...k, [p]: most + BENCH.step }) && !allowed({ ...k, [p]: least - BENCH.step }))
  }
})

test('every kite can be reached from the first sheet by dragging spars', () => {
  const key = (k) => PARTS.map((p) => k[p]).join()
  const seen = new Set([key(START)])
  const queue = [START]
  while (queue.length) {
    const k = queue.pop()
    for (const p of PARTS) for (const d of [-BENCH.step, BENCH.step]) {
      const next = move(k, p, k[p] + d)
      if (!seen.has(key(next))) { seen.add(key(next)); queue.push(next) }
    }
  }
  assert.equal(seen.size, all.length)
})

test('any breath is brought inside the table to start from', () => {
  for (const own of [{ rest: 240, in: 1400, pause: 180, out: 1900 }, { rest: 600, in: 2600, pause: 400, out: 3000 }, { rest: 3900, in: 8800, pause: 3900, out: 2100 }, { rest: 3000, in: 6000, pause: 2000, out: 6000 }, {}]) {
    assert.ok(allowed(nearest(own)), JSON.stringify(own))
  }
  assert.deepEqual(nearest(START), START)
})

test('a name is lower case, one line and 24 characters at most', () => {
  assert.equal(tidyName('  Long Tail\nfor  Tuesdays and Thursdays'), 'long tail for tuesdays a')
  assert.equal(tidyName(null), '')
})
