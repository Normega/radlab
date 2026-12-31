// node --test src/games/DawnFlight/flight.test.mjs
// Invented players flown through the lab's real live breath detector.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createLiveBreath } from '../shared/breath/liveBreath.js'
import { createBreather } from './breather.js'
import { BREATH_W, BRUSH, createFlight, createResponse, DUCKS, GATES, GUESTS, HALF_W, HIT_W, KINDS, OVER, UNDER } from './flight.js'

const DT = 0.05
// at(t, { flight, player, live }) may change the player, or return a reason the camera cannot be believed
function fly({ at = () => null, maxS = 900, ...o } = {}) {
  const live = createLiveBreath(), flight = createFlight({ seed: o.seed ?? 1, duck: o.duck, open: o.open }), player = createBreather(o), log = []
  let t = 0
  while (flight.phase !== 'done' && t < maxS) {
    t += DT
    const said = at(t, { flight, player, live }), why = said === 'dark' ? null : said
    const v = player.step(t, DT, flight.ahead(t * 1000))
    if (said !== 'dark') live.push(t * 1000, v, 1, why)
    flight.step(t * 1000, { live, fresh: said !== 'dark' })
    log.push({ t, mirror: flight.mirror, flock: flight.flock, guest: flight.guest?.kind, left: !!flight.guest?.left, phase: flight.phase, mode: flight.mode, h: flight.h, air: flight.air, x: flight.x, judged: flight.judged, ahead: flight.ahead(t * 1000).length, stuck: flight.stuck })
  }
  return { ...flight.summary(), flight, player, live, log, t }
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const share = (r) => r.cleared / r.judged

test('someone who steers clears far more than someone who ignores the gates', () => {
  for (const T of [3.5, 4.5, 6, 8.5]) {
    const S = [], I = []
    for (let seed = 1; seed <= 6; seed++) { S.push(fly({ T, seed })); I.push(fly({ T, seed, steer: false })) }
    assert.ok(S.every(r => r.judged === GATES), `${T} s: all the gates`)
    assert.ok(mean(S.map(share)) > 0.84, `${T} s steering ${mean(S.map(share))}`)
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

test('no gate asks for a breath under 3 s, and none stands less than about a breath from the last', () => {
  for (const T of [3.5, 4.5, 6, 8.5]) for (const seed of [3, 4]) {
    const met = new Map()
    fly({ T, seed, at: (t, { flight }) => { for (const g of flight.gates) if (g.at && g.state !== 'gone') met.set(g.id, g); return null } })
    const G = [...met.values()]
    for (let i = 1; i < G.length; i++) {
      const s = (G[i].at - G[i - 1].at) / 1000
      assert.ok(s > 2.9, `${T} s: ${s} s`)
      assert.ok(G[i].x - G[i - 1].x > 0.7 * BREATH_W, `${T} s: ${G[i].x - G[i - 1].x} of the screen apart`)
    }
  }
})

test('a miss is judged close to the obstacle: near the tip only, and a brush of it is let off', () => {
  let near = 0, brushed = 0
  for (const T of [4.5, 7]) for (let seed = 1; seed <= 6; seed++) {
    const met = new Map(), r = fly({ T, seed, at: (t, { flight }) => {
      for (const g of flight.gates) {
        const d = Math.abs(flight.x - g.x), short = g.side > 0 ? g.need - flight.h : flight.h - g.need
        if (d > HALF_W || g.state === 'gone') continue
        const m = met.get(g.id) ?? { g, inside: -9, drawn: -9 }
        m.drawn = Math.max(m.drawn, short); if (d <= HIT_W) m.inside = Math.max(m.inside, short)
        met.set(g.id, m)
      }
      return null
    } })
    assert.equal(r.judged, GATES)
    for (const { g, inside, drawn } of met.values()) {
      if (g.state === 'missed') assert.ok(drawn > BRUSH - 0.03, `missed while ${-drawn} clear of it`)
      if (g.state === 'cleared') { assert.ok(inside <= BRUSH, `cleared while ${inside} into it`); near += drawn > BRUSH; brushed += inside > 0 }
    }
  }
  assert.ok(near > 0 && brushed > 0, `${near} past the edge of what counts, ${brushed} brushed`)
})

test('something to meet nearly all the time, and never the same thing over and over', () => {
  for (const T of [4.5, 8.5]) {
    const kinds = new Set(), needs = new Set()
    let last = null, empty = 0, longest = 0
    const r = fly({ T, seed: 5, at: (t, { flight }) => {
      if (flight.phase === 'course' && flight.judged < GATES) { empty = flight.gates.some(g => g.state === 'ahead' && g.x - flight.x < 0.75) ? 0 : empty + DT; longest = Math.max(longest, empty) }
      for (const g of flight.gates) if (last == null || g.id > last) { last = g.id; kinds.add(g.kind); needs.add(g.side * g.need) }
      return null
    } })
    assert.equal(kinds.size, KINDS.over.length + KINDS.under.length)
    assert.equal(needs.size, OVER.length + UNDER.length)
    assert.ok(r.perMin > 4.5, `${T} s: ${r.perMin} a minute`)
    assert.ok(longest < 2.5 * T, `${T} s: ${longest} s with nothing in sight`)
  }
})

test('slower breathing keeps its gates', () => {
  const r = fly({ seed: 2, at: (t, { player }) => { if (t > 80) player.set({ T: 8 }); return null } })
  assert.equal(r.judged, GATES)
  assert.equal(r.noGates, 0)
  assert.ok(share(r) > 0.75, `${share(r)}`)
})

test('luck is well below what steering clears', () => {
  const r = fly({ seed: 2 })
  assert.ok(r.luck > 0.2 && r.luck < 0.55 && share(r) - r.luck > 0.3, `${r.luck}, ${share(r)}`)
})

test('gates appear at least a breath ahead, nearly all off screen, and arrive when they were placed to', () => {
  const placed = new Map(), born = []
  const r = fly({ at: (t, { flight }) => {
    for (const [i, g] of flight.gates.entries()) {
      if (!placed.has(g.id)) { born.push(g.x - flight.x); placed.set(g.id, { due: flight.ahead(t * 1000).at(-1).t }) }
      if (g.at && !placed.get(g.id).at) placed.get(g.id).at = g.at
      void i
    }
    return null
  } })
  assert.equal(r.judged, GATES)
  assert.ok(Math.min(...born) > 0.375, `${Math.min(...born)}`)
  assert.ok(born.filter(x => x > 0.7).length > 0.9 * born.length)
  for (const p of placed.values()) assert.ok(Math.abs(p.at - p.due) < 700, `${p.at - p.due} ms from when it was due`)
})

test('holding the breath lets the duck drift to the middle, then lands it; no gate is judged and none is lost', () => {
  let from = null, judged = 0
  const r = fly({ at: (t, { flight, player }) => {
    if (from == null && flight.judged >= 7 && flight.h > 0.75) { from = t; player.set({ hold: 20 }); judged = flight.judged }
    return null
  } })
  assert.ok(from != null)
  const during = r.log.filter(q => q.t > from + 4.5 && q.t < from + 20)
  assert.ok(during.every(q => q.mode === 'still' && q.ahead === 0))
  assert.equal(during.at(-1).judged - during[0].judged, 0)
  assert.ok(during[0].judged - judged <= 1)
  assert.ok(Math.abs(r.log.find(q => q.t > from + 6).h - 0.5) < 0.08, 'in the middle')
  const held = r.log.filter(q => q.t > from + 1 && q.t < from + 6).map(q => q.h)
  assert.ok(held.every((h, i) => !i || h - held[i - 1] < 0.01), 'eases down, never up')
  assert.ok(r.log.find(q => q.t > from + 9).air > 0.95, 'still up at 9 s')
  assert.ok(r.log.find(q => q.t > from + 13).air < 0.1, 'on the water soon after 10 s')
  assert.equal(r.judged, GATES)
})

test('a flicker of the signal does not end a pause: whoever holds, the duck comes to the middle', () => {
  for (let seed = 1; seed <= 8; seed++) {
    let from = null
    const r = fly({ seed, maxS: 200, at: (t, { flight, player }) => { if (from == null && flight.judged >= 7 && flight.h > 0.75) { from = t; player.set({ hold: 20 }) } return null } })
    const low = r.log.filter(q => q.t > from + 5 && q.t < from + 7)
    assert.ok(low.some(q => Math.abs(q.h - 0.5) < 0.05), `seed ${seed}: ${low.at(-1).h}`)
  }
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
  assert.equal(r.judged, GATES)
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

test('breathing that becomes much quicker gets open water before any more gates', () => {
  let from = null
  const r = fly({ T: 6, steer: false, at: (t, { flight, player }) => {
    if (from == null && flight.judged === 5) { from = t; player.set({ T: 3.6 }) }
    return null
  } })
  assert.ok(r.log.some(q => q.t > from + 20 && q.t < from + 45 && q.ahead === 0), 'the sky empties')
  assert.ok(r.noGates > 0.03 && (r.rebased || r.endedWhy === 'pace'))
  let since = null
  const fast = fly({ T: 6, steer: false, at: (t, { flight, player }) => { if (since == null && flight.judged === 5) { since = t; player.set({ T: 2.7 }) } return null } })
  assert.equal(fast.endedWhy, 'quick')
  assert.ok(fast.judged < 15, `${fast.judged}`)
})

test('stop: gates are given back and it takes off again on the next in-breath', () => {
  const r = fly({ at: (t, { flight }) => { if (Math.abs(t - 100) < DT / 2) flight.pause(); if (Math.abs(t - 110) < DT / 2) flight.resume(t * 1000); return null } })
  const during = r.log.filter(q => q.t > 100.1 && q.t < 109.9)
  assert.ok(during.every(q => q.mode === 'paused' && q.x === during[0].x && q.ahead === 0))
  assert.ok(r.log.some(q => q.t > 110 && q.t < 122 && q.mode === 'fly'))
  assert.equal(r.judged, GATES)
})

test('a softer duck is pushed up and down less, and bobs less on quick small breaths', () => {
  const swing = (duck, P, size) => {
    const r = createResponse(duck), H = []
    for (let t = 0; t < 40; t += DT) { const y = r.step(0.47 + size * 0.5 * Math.sin(2 * Math.PI * t / P), DT, 4.5); if (t > 20) H.push(y) }
    return { travel: Math.max(...H) - Math.min(...H), push: Math.max(...H.map((h, i) => i > 1 ? Math.abs(h - 2 * H[i - 1] + H[i - 2]) / DT ** 2 : 0)) }
  }
  for (const [P, size] of [[4.5, 1], [2, 0.5]]) {
    const [q, g, f] = Object.keys(DUCKS).map(d => swing(d, P, size))
    assert.ok(g.push < 0.75 * q.push && f.push < 0.9 * g.push, `${P} s: ${q.push} ${g.push} ${f.push}`)
    assert.ok(g.travel < q.travel && f.travel < g.travel)
  }
  assert.ok(swing('Gentle', 4.5, 1).travel > 0.5, 'a usual breath still crosses the sky')
})

test('every duck can be steered', () => {
  for (const duck of Object.keys(DUCKS)) {
    const S = [], I = []
    for (let seed = 1; seed <= 6; seed++) { S.push(share(fly({ seed, duck }))); I.push(share(fly({ seed, duck, steer: false }))) }
    assert.ok(mean(S) > 0.8 && mean(S) - mean(I) > 0.2, `${duck}: ${mean(S)} ${mean(I)}`)
  }
})

test('no one height clears both sides, so a duck parked in the middle clears nothing', () => {
  assert.ok(Math.min(...OVER) - BRUSH > 0.5 && Math.max(...UNDER) + BRUSH < 0.5)
})

test('sitting still and breathing clears the pond and brings animals; a movement breaks it, and all come back', () => {
  let from = null
  const r = fly({ seed: 3, at: (t, { flight }) => {
    if (from == null && flight.judged >= 12 && flight.guest && !flight.guest.left) from = t
    return from != null && t < from + 5 ? 'Moving' : null
  } })
  const at = (s) => r.log.find(q => q.t > from + s)
  assert.ok(at(-1).mirror === 1 && at(-1).flock === 1)
  assert.ok(at(3).mirror < 0.05 && at(3).flock < 0.05 && (at(3).left || !at(3).guest))
  assert.ok(at(30).flock === 1 && at(45).mirror === 1)
  assert.ok(r.guests.length >= 3 && r.guests.every(k => GUESTS.includes(k)))
  assert.equal(r.flight.cleared, r.log.length ? r.cleared : 0)
})

test('the mirror is for breathing: a held breath dulls it and brings no animal out', () => {
  let from = null
  const r = fly({ at: (t, { flight, player }) => { if (from == null && flight.judged >= 7 && flight.mirror === 1) { from = t; player.set({ hold: 20 }) } return null } })
  assert.ok(r.log.find(q => q.t > from + 14).mirror < 0.1)
  assert.ok(r.log.filter(q => q.t > from + 11 && q.t < from + 20).every(q => !q.guest || q.left))
  assert.ok(r.log.filter(q => q.t > from && q.t < from + 20).every(q => q.flock === 1), 'a held breath scatters nobody')
})

test('gates come sooner than the usual turn about as often as later', () => {
  let sum = 0, n = 0
  for (let seed = 1; seed <= 8; seed++) {
    const r = fly({ seed, duck: 'Quick', steer: false, noise: 0.02 }), H = r.log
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
  assert.ok(slow.stops.some(q => q.why === 'Moving'))
})

test('the same seed gives the same flight', () => {
  const a = fly({ seed: 9 }), b = fly({ seed: 9 })
  assert.deepEqual([a.cleared, a.t, a.flight.x], [b.cleared, b.t, b.flight.x])
  assert.ok(Math.max(...OVER) < 0.75 && Math.min(...UNDER) > 0.25 && HALF_W > 0)      // never the very top or bottom
})
