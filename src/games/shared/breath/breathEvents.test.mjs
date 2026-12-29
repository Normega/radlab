// Headless checks for single-breath detection, scoring and the guided session.
//   node src/games/shared/breath/breathEvents.test.mjs   (also in `npm test`)

import { detectBreaths, matchOnsets, bestLag, toGrid, scoreSession, typicalDepth } from './breathEvents.js'
import { STEPS, blockFor, cameraTrace, createSimSession, buildSessionFile, FILE_FORMAT } from './cameraScopeSession.js'
import { createSimPerson, lowpass0 } from './cameraBreath.js'
import { createCameraProcessor } from './cameraProcessor.js'
import { createLiveBreath } from './liveBreath.js'

let pass = 0, fail = 0
const ok = (cond, msg) => { if (cond) { pass++; console.log('  ok', msg) } else { fail++; console.log('  ✗ FAIL', msg) } }
const fs = 20

// inhale 40%, exhale 40%, pause 20%; slow drift and noise
function breathing(bpm, seconds, { drift = 0.3, noise = 0.05, holdAt = null } = {}) {
  const n = seconds * fs, y = new Float64Array(n), T = 60 / bpm, on = []
  let t = 0, seed = 5
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5 }
  while (t < seconds) {
    on.push(t)
    const hold = holdAt && t <= holdAt && holdAt < t + T ? 15 : 0
    for (let i = Math.ceil(t * fs); i < Math.min(n, (t + T + hold) * fs); i++) {
      const s = i / fs - t
      y[i] = s < 0.4 * T ? 0.5 - 0.5 * Math.cos(Math.PI * s / (0.4 * T)) : s < 0.8 * T ? 0.5 + 0.5 * Math.cos(Math.PI * (s - 0.4 * T) / (0.4 * T)) : 0
    }
    t += T + hold
  }
  for (let i = 0; i < n; i++) y[i] += drift * Math.sin(2 * Math.PI * i / fs / 70) + noise * 2 * rnd()
  return { y: lowpass0(y, 0.8, fs), on: on.map(v => v * 1000) }
}

console.log('\n1. Every breath once, at slow and fast paces')
for (const bpm of [4, 6, 12, 25]) {
  const { y, on } = breathing(bpm, 120)
  const d = detectBreaths(y, fs, { depth: 1 }).inhales.map(i => i * 1000 / fs)
  const inner = on.filter(t => t > 3000 && t < 115000)
  const m = matchOnsets(inner, d, 0.35 * 60000 / bpm)
  const err = m.map(p => Math.abs(p.d)).sort((a, b) => a - b)[Math.floor(m.length / 2)]
  ok(m.length === inner.length && d.filter(t => t > 3000 && t < 115000).length <= inner.length + 1, `${bpm}/min: ${m.length} of ${inner.length}, no extras`)
  ok(err < 0.1 * 60000 / bpm, `${bpm}/min: median onset error ${Math.round(err)} ms`)
}

console.log('\n2. Holds and stillness make no breaths')
{
  const { y, on } = breathing(12, 90, { holdAt: 30 })
  const d = detectBreaths(y, fs, { depth: 1 }).inhales
  ok(Math.abs(d.length - on.length) <= 1, `15 s hold: ${d.length} detected, ${on.length} true`)
  const flat = breathing(12, 60).y.map((_, i) => 0.3 * Math.sin(2 * Math.PI * i / fs / 70) + 0.04 * Math.sin(i))
  ok(detectBreaths(lowpass0(flat, 0.8, fs), fs, { depth: 1 }).inhales.length === 0, 'drift alone: none')
}

console.log('\n3. Lag, gaps, depth')
{
  const { y } = breathing(12, 60)
  const later = Float64Array.from(y, (_, i) => y[Math.max(0, i - 6)])
  ok(bestLag(y, later, fs, 1500).lagMs === 300, 'a 300 ms delay is measured as 300 ms')
  ok(bestLag(y, later.map(v => -v), fs, 1000, { signed: true }).r < -0.9, 'an upside-down copy is recognised')
  const g = toGrid([0, 100, 3000], [0, 1, 2], 0, 3000, 10)
  ok(g.bad[1] === 0 && g.bad[15] === 1, 'a 2.9 s hole is marked, not filled in silently')
  ok(Math.abs(typicalDepth(y, fs) - 1) < 0.25, 'typical depth is about one breath')
}

console.log('\n4. Live: the same breaths, one sample at a time')
for (const bpm of [5, 12, 25]) {
  const { y, on } = breathing(bpm, 120), live = createLiveBreath(), seen = []
  let known = 0
  y.forEach((v, i) => {
    live.push(i * 50, v)
    if (live.current && live.current.on !== known) { known = live.current.on; seen.push(known) }
  })
  const inner = on.filter(t => t > 16000 && t < 113000), m = matchOnsets(inner, seen, 0.35 * 60000 / bpm)
  const err = m.map(p => Math.abs(p.d)).sort((a, b) => a - b)[Math.floor(m.length / 2)]
  ok(m.length === inner.length && seen.filter(t => t > 16000 && t < 113000).length <= inner.length + 1, `${bpm}/min: ${m.length} of ${inner.length}, no extras, onset within ${Math.round(err)} ms (median)`)
  ok(Math.abs(live.summary().rate - bpm) < 0.1 * bpm, `${bpm}/min: rate reads ${live.summary().rate.toFixed(1)}`)
}
{
  const { y } = breathing(12, 90, { holdAt: 40, noise: 0.02 }), live = createLiveBreath(), states = []
  y.forEach((v, i) => { live.push(i * 50, v); states.push(live.state) })
  const holdAt = states.slice(48 * 20, 56 * 20)
  ok(holdAt.filter(s => s === 'still').length > 0.8 * holdAt.length, 'a hold reads as still')
  const jump = createLiveBreath(), y2 = breathing(12, 60).y.map((v, i) => v + (i > 700 ? 6 : 0)), st = []
  y2.forEach((v, i) => { jump.push(i * 50, v); st.push(jump.state) })
  ok(st.slice(700, 730).includes('unknown') && !st.slice(800).includes('unknown'), 'a big movement reads as unknown, then tracking resumes')
  const lost = createLiveBreath()
  y.forEach((v, i) => lost.push(i * 50, v, i > 900 ? 0.2 : 1))
  ok(lost.state === 'unknown', 'losing sight of the person reads as unknown')
}

console.log('\n4b. Small breaths after large ones, and a wrong start')
{
  // 60 s at 6/min and size 1, then 60 s at 30/min and size 0.2, then 20 s still
  const y = new Float64Array(140 * fs), up = (p) => 0.5 - 0.5 * Math.cos(2 * Math.PI * p)
  for (let i = 0; i < y.length; i++) { const t = i / fs; y[i] = (t < 60 ? up(t / 10) : t < 120 ? 0.2 * up(t / 2) : 0) * 6 + 0.05 * Math.sin(i * 1.7) }
  const count = (list, a, b) => list.filter(t => t >= a && t < b).length
  const off = detectBreaths(lowpass0(y, 0.8, fs), fs, { depth: 3 }).inhales.map(i => i / fs)
  ok(count(off, 0, 59) >= 6 && count(off, 60, 120) >= 28 && count(off, 122, 140) === 0, `after the fact: ${count(off, 0, 59)} large of 6, ${count(off, 60, 120)} small of 30, ${count(off, 122, 140)} while still`)
  const live = createLiveBreath()
  y.forEach((v, i) => live.push(i * 50, v))
  const on = live.breaths.map(b => b.on / 1000)
  ok(count(on, 60, 120) >= 26 && count(on, 122, 140) === 0, `live: ${count(on, 60, 120)} small of 30, ${count(on, 122, 140)} while still`)
  for (const px of [6, 12, 25]) {                        // leaning while the size of a breath is being learned
    const l = createLiveBreath()
    for (let t = 0; t < 180; t += 0.05) l.push(t * 1000, 2 * up(t / 5) + px * Math.min(1, Math.max(0, (t - 5) / 1.5)))
    ok(l.breaths.length >= 28, `a ${px} px lean at the start: ${l.breaths.length} of 33 breaths, not none`)
  }
  const late = createLiveBreath()
  for (let t = 0; t < 120; t += 0.05) late.push(t * 1000, t < 15 ? 0.02 * Math.sin(t) : 3 * up(t / 5))
  ok(late.breaths.length >= 15, `sitting still at the start: ${late.breaths.length} of 21 breaths`)
  const still = createLiveBreath(), r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5 }
  let seed = 3
  for (let t = 0; t < 150; t += 0.05) still.push(t * 1000, t < 30 ? 3 * up(t / 5) : 0.15 * r() + 0.1 * Math.sin(t / 9))
  ok(count(still.breaths.map(b => b.on / 1000), 32, 150) === 0, 'two minutes of stillness make no breaths')
}

console.log('\n5. A whole guided session, simulated person and tag')
{
  const w = 200, h = 320, fps = 10
  const person = createSimPerson({ w, h }), sim = createSimSession({ depthPx: 2 }), pr = createCameraProcessor({ w, h, record: true })
  const blocks = [], tag = { t: [], x: [], y: [], z: [], counts: [] }
  let t = 1000
  const tick = () => {
    sim.at(t)
    pr.pushFrame(t, person.frame(sim.pose()))
    for (const p of sim.tagPackets(t)) { tag.t.push(p.t); tag.x.push(p.decoded.x); tag.y.push(p.decoded.y); tag.z.push(p.decoded.z); tag.counts.push(p.decoded.counts) }
    t += 1000 / fps
  }
  const t00 = t
  for (const step of STEPS) {
    sim.setBlock({ kind: step.kind === 'empty' ? 'empty' : 'normal' }); sim.setPosture(0)
    for (let i = 0; i < 3 * fps; i++) tick()
    const b = blockFor(step, t); blocks.push(b); sim.setBlock(b)
    let c = 0
    while (t < b.t1) {
      if (step.cues && c < step.cues.length && t >= b.t0 + step.cues[c][0] * 1000) { sim.setPosture([1, -0.8, 0][c]); c++ }
      tick()
    }
  }
  const cam = cameraTrace(pr.grid, blocks)
  ok(cam && cam.weights.used >= 3, `${cam?.weights.used} tiles chosen`)
  const s = scoreSession({ blocks, camera: cam, tag })
  for (const r of s.blocks) console.log(`     ${r.id.padEnd(8)} cam ${r.camCount} tag ${r.tagCount ?? '-'} missed ${r.missed ?? '-'} extra ${r.extra ?? '-'} onset ${Math.round(r.onsetMs)} ms r ${r.r?.toFixed(2)} unknown ${r.unknownPct.toFixed(0)}% dur ${Math.round(r.durLoMs)}..${Math.round(r.durHiMs)}`)
  for (const c of s.checks) ok(c.pass, `${c.label}: ${c.value} (${c.target})`)
  ok(s.camera.polarity === 1 && s.tag.polarity === 1, 'both signals are the right way up')
  const flipped = scoreSession({ blocks, camera: cam, tag: { ...tag, x: tag.x.map(v => -v) } })
  ok(flipped.checks.find(c => c.id === 'found').pass, 'a tag worn the other way round scores the same')
  const alone = scoreSession({ blocks, camera: cam, tag: null })
  ok(alone && alone.checks.length === 2, 'without a tag only the hold and empty-chair checks are given')
  const file = JSON.parse(buildSessionFile({ startT: t00, wallMs: Date.now(), camInfo: {}, grid: pr.grid, tag, blocks, events: [{ t: t00 + 5, kind: 'x' }], meta: {}, summary: s.checks }))
  ok(file.format === FILE_FORMAT && file.grid.up.length === file.grid.t.length && file.grid.up[0].length === pr.tracker.n && file.tag.x.length === tag.t.length, 'the saved file holds every tile and every tag reading')
}

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
