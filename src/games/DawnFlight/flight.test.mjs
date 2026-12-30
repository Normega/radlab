// node --test src/games/DawnFlight/flight.test.mjs
// Invented players flown through the lab's real live breath detector.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createLiveBreath } from '../shared/breath/liveBreath.js'
import { createBreather } from './breather.js'
import { createFlight, createResponse, HALF_W, OVER, UNDER } from './flight.js'

const DT = 0.05
// at(t, { flight, player, live }) may change the player, or return a reason the camera cannot be believed
function fly({ at = () => null, maxS = 900, ...o } = {}) {
  const live = createLiveBreath(), flight = createFlight({ seed: o.seed ?? 1, soft: o.soft, open: o.open }), player = createBreather(o), log = []
  let t = 0
  while (flight.phase !== 'done' && t < maxS) {
    t += DT
    const said = at(t, { flight, player, live }), why = said === 'dark' ? null : said
    const v = player.step(t, DT, flight.ahead(t * 1000))
    if (said !== 'dark') live.push(t * 1000, v, 1, why)
    flight.step(t * 1000, { live, fresh: said !== 'dark' })
    log.push({ t, phase: flight.phase, mode: flight.mode, h: flight.h, air: flight.air, x: flight.x, judged: flight.judged, ahead: flight.ahead(t * 1000).length, stuck: flight.stuck })
  }
  return { ...flight.summary(), flight, player, live, log, t }
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const share = (r) => r.cleared / r.judged

test('someone who steers clears far more than someone who ignores the gates', () => {
  for (const T of [3.5, 4.5, 6, 8.5]) {
    const S = [], I = []
    for (let seed = 1; seed <= 6; seed++) { S.push(fly({ T, seed })); I.push(fly({ T, seed, steer: false })) }
    assert.ok(S.every(r => r.judged === 20), `${T} s: all 20 gates`)
    assert.ok(mean(S.map(share)) > 0.88, `${T} s steering ${mean(S.map(share))}`)
    assert.ok(mean(S.map(share)) - mean(I.map(share)) > 0.2, `${T} s ignoring ${mean(I.map(share))}`)
  }
})

test('the course does not slow breathing much, and flights last 4 to 10 minutes', () => {
  for (const T of [3.5, 4.5, 8.5]) for (let seed = 1; seed <= 4; seed++) {
    const r = fly({ T, seed })
    assert.ok(r.courseS / r.startS < 1.25, `${T} s, seed ${seed}: ${r.courseS / r.startS}`)
    assert.ok(r.minutes > 3.5 && r.minutes < 10, `${T} s: ${r.minutes} min`)
  }
})

test('no gate asks for a breath under 3 s, and gates are at least 1.4 breaths apart', () => {
  for (const T of [3.5, 4.5, 6]) {
    const met = []
    fly({ T, seed: 3, at: (t, { flight }) => { for (const g of flight.gates) if (!met.some(m => m.id === g.id)) met.push({ id: g.id, x: g.x }) ; return null } })
    for (let i = 1; i < met.length; i++) assert.ok(met[i].x - met[i - 1].x > 1.4 * 0.375 * 0.9, `${T} s: ${met[i].x - met[i - 1].x}`)
  }
})

test('gates start off screen and arrive when they were placed to', () => {
  const placed = new Map()
  const r = fly({ at: (t, { flight }) => {
    for (const [i, g] of flight.gates.entries()) {
      if (!placed.has(g.id)) { assert.ok(g.x - flight.x > 0.74, `starts at ${g.x - flight.x}`); placed.set(g.id, { due: flight.ahead(t * 1000).at(-1).t }) }
      if (g.at && !placed.get(g.id).at) placed.get(g.id).at = g.at
      void i
    }
    return null
  } })
  assert.equal(r.judged, 20)
  for (const p of placed.values()) assert.ok(Math.abs(p.at - p.due) < 700, `${p.at - p.due} ms from when it was due`)
})

test('holding the breath keeps the duck level, then lands it; no gate is judged and none is lost', () => {
  let from = null, judged = 0, h0 = 0
  const r = fly({ at: (t, { flight, player }) => {
    if (from == null && flight.judged === 7 && flight.h > 0.8) { from = t; player.set({ hold: 20 }); judged = flight.judged; h0 = flight.h }
    return null
  } })
  assert.ok(from != null)
  const during = r.log.filter(q => q.t > from + 4.5 && q.t < from + 20)
  assert.ok(during.every(q => q.mode === 'still' && q.ahead === 0))
  assert.equal(during.at(-1).judged - during[0].judged, 0)
  assert.ok(during[0].judged - judged <= 1)
  assert.ok(Math.abs(r.log.find(q => q.t > from + 9).h - h0) < 0.15, 'level')
  assert.ok(r.log.find(q => q.t > from + 9).air > 0.95, 'still up at 9 s')
  assert.ok(r.log.find(q => q.t > from + 13).air < 0.1, 'on the water soon after 10 s')
  assert.equal(r.judged, 20)
})

test('a movement: the world stops, gates are given back, and it flies again', () => {
  let from = null
  const r = fly({ at: (t, { flight }) => {
    if (from == null && flight.judged === 6 && flight.ahead(t * 1000).some(g => g.t / 1000 - t < 0.5)) from = t
    return from != null && t < from + 6 ? 'Recalibrating' : null
  } })
  const lost = r.log.filter(q => q.t > from + 0.7 && q.t < from + 6)
  assert.ok(lost.every(q => q.mode === 'lost' && q.ahead === 0 && q.judged === lost[0].judged))
  assert.ok(lost.at(-1).air < 0.05)
  assert.ok(lost.at(-1).x - lost[0].x < 0.05, 'the world has stopped')
  const back = r.log.find(q => q.t > from + 6 && q.mode === 'fly')
  assert.ok(back.t - from < 6 + 12, `back after ${back.t - from - 6} s`)
  assert.ok(r.givenBack >= 1)
  assert.equal(r.judged, 20)
  assert.ok(share(r) > 0.8)
})

test('a long loss offers help, and so does a camera that stops sending', () => {
  for (const kind of ['Not sure', 'dark']) {
    const r = fly({ maxS: 200, at: (t) => t > 90 && t < 150 ? kind : null })
    assert.ok(!r.log.some(q => q.t < 119 && q.stuck), kind)
    assert.ok(r.log.find(q => q.t > 122).stuck, kind)
    assert.ok(!r.log.at(-1).stuck, `${kind}: help goes away by itself`)
  }
})

test('nobody there: the duck never leaves the water', () => {
  const live = createLiveBreath(), flight = createFlight({})
  for (let t = 0; t < 120; t += DT) flight.step(t * 1000, { live, found: false })
  assert.equal(flight.phase, 'finding')
  assert.equal(flight.air, 0)
  assert.ok(flight.stuck)
})

test('small breaths, a sigh and slow drift are still playable', () => {
  const small = fly({ seed: 2, at: (t, { player }) => { if (t > 60) player.set({ size: 0.65 }); return null } })
  assert.ok(share(small) > 0.7, `small ${share(small)}`)
  const sigh = fly({ seed: 2, at: (t, { player }) => { player.set({ size: t % 60 < 4 && t > 60 ? 1.8 : 1 }); return null } })
  assert.ok(share(sigh) > 0.7, `sigh ${share(sigh)}`)
  const lean = fly({ seed: 2, drift: 0.03 })
  assert.ok(share(lean) > 0.8, `drift ${share(lean)}`)
})

test('bigger breaths earn nothing: twice the size goes no higher than a usual one', () => {
  const r = fly({ seed: 4, at: (t, { player }) => { if (t > 60) player.set({ size: 2 }); return null } })
  assert.ok(Math.max(...r.log.map(q => q.h)) <= 1.051)
})

test('breaths under 3.3 s get open water, no gates, and an end', () => {
  const r = fly({ T: 2.8 })
  assert.ok(r.quick)
  assert.equal(r.judged + r.givenBack, 0)
  assert.ok(r.minutes < 3)
  assert.equal(r.flight.phase, 'done')
})

test('breathing that goes far from its start gets open water before any more gates', () => {
  let from = null
  const r = fly({ steer: false, at: (t, { flight, player }) => {
    if (from == null && flight.judged === 5) { from = t; player.set({ T: 7 }) }
    return null
  } })
  const open = r.log.filter(q => q.t > from + 40 && q.t < from + 55)
  assert.ok(open.some(q => q.ahead === 0))
  assert.ok(r.rebased || r.endedWhy === 'pace')
})

test('stop: gates are given back and it takes off again on the next in-breath', () => {
  const r = fly({ at: (t, { flight }) => { if (Math.abs(t - 100) < DT / 2) flight.pause(); if (Math.abs(t - 110) < DT / 2) flight.resume(t * 1000); return null } })
  const during = r.log.filter(q => q.t > 100.1 && q.t < 109.9)
  assert.ok(during.every(q => q.mode === 'paused' && q.x === during[0].x && q.ahead === 0))
  assert.ok(r.log.some(q => q.t > 110 && q.t < 122 && q.mode === 'fly'))
  assert.equal(r.judged, 20)
})

test('a softer duck bobs less on quick small breaths, and a usual breath still fills the sky', () => {
  const swing = (soft, P, size) => {
    const r = createResponse(soft), H = []
    for (let t = 0; t < 40; t += DT) { const y = r.step(0.47 + size * 0.5 * Math.sin(2 * Math.PI * t / P), DT, 4.5); if (t > 20) H.push(y) }
    return Math.max(...H) - Math.min(...H)
  }
  assert.ok(swing(0.4, 2, 0.5) < 0.8 * swing(0, 2, 0.5), `${swing(0.4, 2, 0.5)} of ${swing(0, 2, 0.5)}`)
  assert.ok(swing(0.7, 2, 0.5) < swing(0.4, 2, 0.5))
  for (const soft of [0.4, 0.7]) assert.ok(Math.abs(swing(soft, 4.5, 0.8) - 0.8) < 0.08, `${swing(soft, 4.5, 0.8)}`)
})

test('every duck can be steered', () => {
  for (const soft of [0, 0.4, 0.7]) {
    const S = [], I = []
    for (let seed = 1; seed <= 6; seed++) { S.push(share(fly({ seed, soft }))); I.push(share(fly({ seed, soft, steer: false }))) }
    assert.ok(mean(S) > 0.85 && mean(S) - mean(I) > 0.2, `${soft}: ${mean(S)} ${mean(I)}`)
  }
})

test('gates come sooner than the usual turn about as often as later', () => {
  let sum = 0, n = 0
  for (let seed = 1; seed <= 8; seed++) {
    const r = fly({ seed, soft: 0, steer: false, noise: 0.02 }), H = r.log
    for (const g of r.flight.record) {                    // the nearest top (over) or bottom (under) to where the gate stood
      const near = H.filter(q => Math.abs(q.x - g.x) < 0.19), best = near.reduce((a, q) => (g.side > 0 ? q.h > a.h : q.h < a.h) ? q : a)
      sum += (g.x - best.x) / 0.375; n++
    }
  }
  assert.ok(Math.abs(sum / n) < 0.12, `${sum / n} of a breath late, over ${n} gates`)
})

test('open water only: no gates, about 5 minutes, and the breath is still measured', () => {
  const r = fly({ open: true })
  assert.equal(r.judged + r.givenBack, 0)
  assert.ok(r.minutes > 5 && r.minutes < 6.5 && r.flight.phase === 'done', `${r.minutes}`)
  assert.ok(Math.abs(r.courseS - 4.5) < 0.5 && r.byMinute.length >= 5)
})

test('the numbers show pauses, slowing, and why it stopped', () => {
  const calm = fly({ steer: false }), slow = fly({ steer: false, at: (t, { player }) => { player.set({ T: t < 120 ? 4.3 : 8 }); return t > 200 && t < 203 ? 'Moving' : null } })
  assert.ok(slow.courseS > 1.4 * slow.startS, `${slow.startS} to ${slow.courseS}`)
  assert.ok(slow.pauseCourse > slow.pauseStart + 0.3, `${slow.pauseStart} to ${slow.pauseCourse}`)
  assert.ok(Math.abs(calm.pauseCourse - calm.pauseStart) < 0.4)
  assert.ok(slow.noGates > 0.05)
  assert.ok(slow.stops.some(q => q.why === 'Moving'))
})

test('the same seed gives the same flight', () => {
  const a = fly({ seed: 9 }), b = fly({ seed: 9 })
  assert.deepEqual([a.cleared, a.t, a.flight.x], [b.cleared, b.t, b.flight.x])
  assert.ok(OVER > UNDER && HALF_W > 0)
})
