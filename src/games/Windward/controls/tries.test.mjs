// F3 to F6 of the rule fixes, for every control: everything breathed counts, a hold has
// its limit, a person who gets no kites is told how, and a resting thumb costs nothing.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createDay, createRound } from '../core/index.js'
import { seeded } from '../core/breather.js'
import { createBegin } from './begin.js'
import { createFlow } from './flow.js'
import { createTouches } from './marks.js'
import { createThumb } from './thumb.js'

const EVEN = { kind: 'plan', row: 'even' }
const make = (wrap, { spec = EVEN, load = createDay(), size = 'small' } = {}) => {
  const round = wrap(createRound({ spec, size, load }))
  return { round, load }
}
// events: [t, fn]; draws every 16 ms, and notes when a cue or a flag first shows
function play(round, events, end) {
  const first = {}
  let i = 0
  for (let t = 0; t <= end; t += 16) {
    while (i < events.length && events[i][0] <= t) { const [at, fn] = events[i++]; round.advance(at); fn(at) }
    round.advance(t)
    const v = round.view(t)
    for (const k of [v.cue, v.howTo && 'howTo', v.paused && 'paused', v.joining && 'joining']) if (k) first[k] ??= t
  }
  return first
}
const pad = (round, name, from, to) => [[from, (t) => round.press(name, t)], [to, (t) => round.release(name, t)]]
const many = (n, every, of) => Array.from({ length: n }, (_, k) => of(k * every)).flat()

// One wrong way of playing each control: only out-breaths, or only in-breaths.
const ONLY = {
  'flow, out only': (o) => { const r = make(createFlow, o); return { ...r, events: many(60, 11000, (t) => pad(r.round, 'out', t, t + 5000)) } },
  'flow, out only, never resting 4 s': (o) => { const r = make(createFlow, o); return { ...r, events: many(60, 5000, (t) => pad(r.round, 'out', t, t + 2500)) } },
  'flow, in only': (o) => { const r = make(createFlow, o); return { ...r, events: many(60, 11000, (t) => pad(r.round, 'in', t, t + 5000)) } },
  'begin never pressed': (o) => { const r = make(createBegin, o); return { ...r, events: many(60, 11000, (t) => [...pad(r.round, 'in', t, t + 5000), ...pad(r.round, 'out', t + 5500, t + 10500)]) } },
  'thumb, out only': (o) => {
    const r = make(createThumb, o)
    const { thumb } = r.round
    return { ...r, events: many(60, 11000, (t) => [[t, (at) => thumb.down(at, 100)], ...Array.from({ length: 50 }, (_, n) => [t + 100 * (n + 1), (at) => thumb.move(at, 100 + 4 * n)]), [t + 5200, (at) => thumb.up(at)]]) }
  },
  'touches, bottom only': (o) => {
    const r = make((x) => createFlow(x, { lazyIn: true }), o)
    const to = createTouches(r.round)
    return { ...r, events: many(60, 11000, (t) => [[t, (at) => to.down('bottom', at)], [t + 500, (at) => to.up('bottom', at)]]) }
  },
  'touches, top only': (o) => {
    const r = make((x) => createFlow(x, { lazyIn: true }), o)
    const to = createTouches(r.round)
    return { ...r, events: many(60, 11000, (t) => [[t, (at) => to.down('top', at)], [t + 500, (at) => to.up('top', at)]]) }
  },
}
for (const [name, start] of Object.entries(ONLY)) {
  test(`${name}: all of it counts, how to press shows after two, and it pauses after six`, () => {
    const { round, load, events } = start()
    const first = play(round, events, 120000)
    assert.ok(first.howTo && first.paused > first.howTo, JSON.stringify(first))
    assert.ok(first.howTo < 30000 && first.paused < 75000, JSON.stringify(first))
    assert.ok(load.patternedMs > 0.4 * first.paused, `${load.patternedMs} of ${first.paused}`)
    assert.equal(round.view(120000).begun, true)
    const before = load.patternedMs
    round.letGo('stop', 120000)                          // the panel; then go on
    assert.deepEqual([round.view(120000).paused, round.view(120000).howTo], [false, false])
    assert.equal(load.patternedMs, before)
  })
  test(`${name}: twelve minutes is still the end`, () => {
    const { round, events } = start({ load: createDay({ patternedMs: 717000 }) })
    play(round, events, 30000)
    assert.equal(round.view(30000).endedBy, 'time')
  })
}
test('three minutes of run-ins ends a round, pauses and all', () => {
  const { round, events, load } = ONLY['flow, out only, never resting 4 s']()
  let i = 0
  for (let t = 0; t < 400000 && !round.over; t += 16) {
    while (i < events.length && events[i][0] <= t) events[i++][1](t)
    round.advance(t)
    if (round.view(t).paused) round.letGo('stop', t)
  }
  assert.deepEqual([round.view(400000).endedBy, load.patternedMs], ['cap', 180000])
})
test('own rounds count no time, but still say how', () => {
  const { round, load, events } = ONLY['flow, out only']({ spec: { kind: 'own' } })
  assert.ok(play(round, events, 120000).paused)
  assert.equal(load.patternedMs, 0)
})
test('a flown round counts its run-in and its kites, once', () => {
  const { round, load } = make(createFlow)
  const events = pad(round, 'out', 1000, 4000)
  for (let t = 4000, n = 0; n < 6; n++, t += 7000) events.push(...pad(round, 'in', t + 500, t + 3500), ...pad(round, 'out', t + 4000, t + 7000))
  const first = play(round, events, 60000)
  assert.deepEqual([round.over, load.patternedMs, first.howTo], [true, 45000, undefined])
})
test('resting after a kite is not a kite left unfinished, however often', () => {
  const { round } = make(createFlow)
  const events = many(4, 40000, (t) => [...pad(round, 'out', t, t + 3000), ...pad(round, 'in', t + 3500, t + 6500), ...pad(round, 'out', t + 7000, t + 10000)])
  assert.equal(play(round, events, 160000).howTo, undefined)
})

test('a run-in says let go, and ends at 12 s with no slot used', () => {
  const { round, load } = make(createFlow, { size: 'full' })
  const first = play(round, pad(round, 'out', 0, 60000), 62000)
  assert.ok(first.letGo >= 7000 && first.letGo < 7100)   // the plan's 5 s and 2 more
  assert.ok(first.kiteLetGo >= 12000 && first.kiteLetGo < 12100)
  assert.deepEqual([load.patternedMs, round.view(62000).used], [12000, 0])
})

test('a thumb left on "in" through the out-breath costs nothing', () => {
  for (const lift of [200, 450, 2000]) {
    const { round } = make(createFlow)
    const events = pad(round, 'out', 0, 3000)
    let t = 3000
    for (let n = 0; n < 6; n++) {
      events.push([t + 500, (at) => round.press('in', at)], ...pad(round, 'out', t + 4000, t + 7000), [t + 7000 + (lift < 500 ? lift : -lift), (at) => round.release('in', at)])
      t += 7000
    }
    events.sort((a, b) => a[0] - b[0])
    play(round, events, t + 1000)
    assert.deepEqual(round.kites.map((k) => [k.ended, k.rest, k.out]), Array(6).fill(['flown', 500, 3000]), `lifted ${lift}`)
  }
})
test('a thumb already on "in" when a run-in starts does not cut the run-in short', () => {
  const { round } = make(createFlow)
  const events = [[0, (t) => { round.press('out', t); round.press('in', t) }], [3000, (t) => round.release('out', t)], [3300, (t) => round.release('in', t)],
    ...pad(round, 'in', 3600, 6600), ...pad(round, 'out', 7000, 10000)]
  play(round, events, 11000)
  assert.deepEqual(round.kites.map((k) => [k.rest, k.in]), [[600, 3000]])
})
test('touches: a finger left on the top through the out-breath, then lifted, does not stop the next kite', () => {
  const { round } = make((x) => createFlow(x, { lazyIn: true }))
  const to = createTouches(round)
  const at = (t, what, where) => [t, (x) => to[what](where, x)]
  play(round, [at(0, 'down', 'bottom'), at(500, 'up', 'bottom'), at(3500, 'down', 'top'), at(7000, 'down', 'bottom'), at(7200, 'up', 'top'), at(7500, 'up', 'bottom'),
    at(10500, 'down', 'top'), at(11000, 'up', 'top'), at(14000, 'down', 'bottom'), at(14200, 'up', 'bottom')], 16000)
  assert.deepEqual(round.kites.map((k) => k.ended), ['missed', 'flown'])
})
test('cues about the breath show in the rest and before cues about pressing', () => {
  const { round } = make(createFlow, { spec: { kind: 'own' } })
  const events = pad(round, 'out', 0, 1500)
  for (let t = 1500, n = 0; n < 2; n++, t += 2600) events.push(...pad(round, 'in', t + 200, t + 1200), ...pad(round, 'out', t + 1400, t + 2600))
  play(round, events, 7500)
  assert.deepEqual([round.view(7500).phase, round.view(7500).cue], ['rest', 'slowDown'])
  round.advance(12000); round.press('in', 12000)
  assert.equal(round.view(12100).cue, 'slowDown')
})

test('whatever was pressed before, a proper breath still makes a kite, and no time is lost or counted twice', () => {
  const wraps = { flow: createFlow, begin: createBegin, touches: (r) => createFlow(r, { lazyIn: true }) }
  for (const [id, wrap] of Object.entries(wraps)) {
    for (let seed = 1; seed <= 150; seed++) {
      const rng = seeded(seed)
      const { round, load } = make(wrap)
      const to = id === 'touches' ? createTouches(round) : null
      const down = {}
      const poke = (name, t) => {
        down[name] = !down[name]
        if (to) to[down[name] ? 'down' : 'up'](name === 'in' ? 'top' : 'bottom', t)
        else round[down[name] ? 'press' : 'release'](name, t)
      }
      let t = 0
      const go = (ms) => { for (const end = t + ms; t < end;) { t += Math.min(16, end - t); round.advance(t) } }
      for (let n = 0; n < 14; n++) {
        go(Math.round(rng.between(20, 5000)))
        if (id === 'begin' && rng.chance(0.3)) round.begin(t)
        else poke(rng.pick(['in', 'out']), t)
      }
      for (const name of ['in', 'out']) if (down[name]) poke(name, t)
      go(14000)
      round.letGo('stop', t)
      const { length } = round.kites
      if (!round.over) {
        go(100)
        if (id === 'touches') { to.down('bottom', t); go(500); to.up('bottom', t); go(3000); to.down('top', t); go(500); to.up('top', t); go(3000); to.down('bottom', t) }
        else {
          if (id === 'begin') round.begin(t); else { round.press('out', t); go(2000); round.release('out', t) }
          go(500); round.press('in', t); go(3000); round.release('in', t); go(500); round.press('out', t); go(3000); round.release('out', t)
        }
        go(500)
        const got = round.kites.slice(length)
        assert.deepEqual(got.map((k) => [k.ended, k.rest, k.in, k.pause, k.out]), [['flown', 500, 3000, 500, 3000]], `${id} ${seed}`)
        round.letGo('stop', t)
      }
      assert.equal(load.patternedMs, round.result().patternedMs, `${id} ${seed}`)
      assert.ok(load.patternedMs <= Math.min(t, 180000), `${id} ${seed}`)
      assert.ok(load.patternedMs >= round.kites.reduce((sum, k) => sum + k.ms, 0), `${id} ${seed}`)
    }
  }
})
