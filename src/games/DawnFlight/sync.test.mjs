// node --test src/games/DawnFlight/sync.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { createLiveBreath } from '../shared/breath/liveBreath.js'
import { createBreather } from './breather.js'
import { createFlight } from './flight.js'
import { createSync } from './sync.js'

const DT = 0.05
function sit({ until = 120, at = () => null, ...o } = {}) {
  const live = createLiveBreath(), sync = createSync(), player = createBreather(o), log = []
  for (let t = DT; t < until; t += DT) {
    live.push(t * 1000, player.step(t, DT), 1, at(t, player))
    log.push({ t, ...sync.look(t * 1000, { on: true, found: t > 9, live }) })
  }
  return { live, sync, player, log }
}

test('Go lights once three breaths have been followed, within a minute at usual paces', () => {
  for (const T of [3.5, 4.5, 6, 8.5]) for (let seed = 1; seed <= 5; seed++) {
    const { log } = sit({ T, seed }), first = log.find(q => q.ready)
    assert.ok(first && first.t < 60, `${T} s, seed ${seed}: ${first?.t}`)
    assert.equal(first.step, 'sync')
    assert.ok(log.filter(q => q.t > first.t).every(q => q.ready), `${T} s: stays lit`)
  }
})

test('it never lights with the camera off, no shoulders, no picture, or nobody breathing', () => {
  const { live } = sit(), sync = createSync()
  for (const o of [{ on: false, found: true }, { on: true, found: false }, { on: true, found: true, fresh: false }]) assert.equal(sync.look(119000, { live, ...o }).ready, false)
  const still = createLiveBreath(), s2 = createSync()
  assert.match(s2.look(1000, { on: true, found: true, live: still, moving: true }).text, /movement/)
  let seed = 1
  for (let t = DT; t < 120; t += DT) {
    seed = (seed * 16807) % 2147483647
    still.push(t * 1000, 0.05 * (seed / 2147483647 - 0.5))
    assert.equal(s2.look(t * 1000, { on: true, found: true, live: still }).ready, false, `${t} s`)
  }
})

test('reaching for the button does not put it out, but a long loss does', () => {
  const { log } = sit({ at: (t) => t > 80 && t < 95 ? 'Moving' : null })
  const near = (s) => log.find(q => q.t >= s)
  assert.equal(near(83).step, 'lost')
  assert.ok(near(83).ready && near(88).ready)
  assert.ok(!near(93).ready)
  assert.ok(log.at(-1).ready, 'and it comes back')
})

test('a flight that starts in sync uses those breaths: gates within half a minute', () => {
  const { live, player, log } = sit({ until: 45 })
  assert.ok(log.at(-1).ready)
  const f = createFlight({ seed: 3 })
  let t = 45, first = null
  while (first == null && t < 120) { t += DT; live.push(t * 1000, player.step(t, DT)); f.step(t * 1000, { live }); if (f.judged) first = t - 45 }
  assert.ok(first < 30, `${first} s`)
})
