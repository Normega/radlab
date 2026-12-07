// Headless checks for Tag Scope's signal code (Minew E8S advertisements).
//   node src/games/shared/breath/e8sSignal.test.mjs
// (also picked up by `npm test`, which runs every src/**/*.test.mjs)
//
// Simulated tags (createE8sSim: ~105 ms frames, 10 mg readings, sensor noise)
// are decoded and pushed through the same processor the page uses.

import {
  decodeE8sFrame, encodeAccFrame, encodeInfoFrame, createGridResampler, createReceptionStats,
  createE8sProcessor, createE8sSim, buildE8sCsv, markerRow, E8S_CSV_HEADER, formatRate,
  describeOther, summarize, FFE1, FEAA, e8sFileName,
} from './e8sSignal.js'

let pass = 0, fail = 0
const ok = (cond, msg) => { if (cond) { pass++; console.log('  ok', msg) } else { fail++; console.log('  ✗ FAIL', msg) } }
const near = (a, b, tol) => Math.abs(a - b) <= tol
const dvOf = (bytes) => new DataView(Uint8Array.from(bytes).buffer)

// Run a simulated tag for durS seconds through decode → reception → processor.
function runSim({ durS = 80, steps = null, procOpts = {}, onUpdate = null, ...simOpts } = {}) {
  const sim = createE8sSim(simOpts)
  const proc = createE8sProcessor(procOpts)
  const rec = createReceptionStats()
  let lastKey = null
  const t0 = 1000
  for (let t = t0; t <= t0 + durS * 1000; t += 100) {
    if (steps) steps(sim, (t - t0) / 1000)
    for (const pk of sim.packetsUntil(t)) {
      const d = decodeE8sFrame(pk.dv)
      let isNew = null
      if (d.type === 'acc') { isNew = d.key !== lastKey; lastKey = d.key; proc.pushPacket(pk.t, d.x, d.y, d.z) }
      rec.push(pk.t, d.type, isNew)
    }
    if (onUpdate) onUpdate(proc, t)
  }
  return { sim, proc, rec, now: t0 + durS * 1000 }
}

// ── 1. Decoding ─────────────────────────────────────────────────────────────
console.log('\n1. Decoding')
{
  const d = decodeE8sFrame(dvOf([0xA1, 0x03, 0x64, 0x00, 0x40, 0xFF, 0x00, 0x01, 0x00]))
  ok(d.type === 'acc', 'A1 03 … decodes as ACC')
  ok(d.battery === 100, `battery 100 (${d.battery})`)
  ok(d.x === 250 && d.y === -1000 && d.z === 1000, `x +250, y -1000, z +1000 mg (${d.x}, ${d.y}, ${d.z})`)
  ok(d.hex === 'a1 03 64 00 40 ff 00 01 00' && d.key === '00 40 ff 00 01 00', 'hex and sample key')

  const info = decodeE8sFrame(dvOf([0xA1, 0x08, 0x57, 0x01, 0x02]))
  ok(info.type === 'info' && info.battery === 0x57 && info.x === null, 'A1 08 decodes as Info with battery')

  const short = decodeE8sFrame(dvOf([0xA1, 0x03, 0x64, 0x00]))
  ok(short.type === 'ffe1_other' && short.x === null, 'a short ACC frame is not decoded as ACC')
  ok(decodeE8sFrame(dvOf([0xA2, 0x03, 0, 0, 0, 0, 0, 0, 0])).type === 'ffe1_other', 'another frame type stays ffe1_other')
  ok(decodeE8sFrame(null).type === 'ffe1_other', 'a missing payload does not throw')

  const buf = new Uint8Array([0xEE, 0xEE, 0xEE, 0xA1, 0x03, 0x32, 0xFF, 0xC0, 0x00, 0x80, 0x01, 0x00, 0xEE])
  const off = decodeE8sFrame(new DataView(buf.buffer, 3, 9))
  ok(off.type === 'acc' && off.battery === 50 && off.x === -250 && off.y === 500 && off.z === 1000,
    `a view at byteOffset 3 decodes from its own start (${off.x}, ${off.y}, ${off.z})`)

  const rt = decodeE8sFrame(encodeAccFrame({ battery: 77, xMg: 123.4, yMg: -987.6, zMg: 31.25 }))
  ok(rt.battery === 77 && near(rt.x, 123.4, 2) && near(rt.y, -987.6, 2) && near(rt.z, 31.25, 2),
    `encode → decode round trip within one 1/256 g step (${rt.x.toFixed(2)}, ${rt.y.toFixed(2)}, ${rt.z.toFixed(2)})`)
  ok(decodeE8sFrame(encodeInfoFrame({ battery: 9 })).battery === 9, 'Info frame round trip')

  const ev = {
    serviceData: new Map([[FEAA, dvOf([0x20, 0x00, 0x0B, 0xB8])]]),
    manufacturerData: new Map(), uuids: [FEAA],
  }
  ok(describeOther(ev) === 'eddystone_tlm', 'Eddystone TLM is named')
  ok(describeOther({ serviceData: new Map(), manufacturerData: new Map([[0x004C, dvOf([2, 21])]]) }) === 'ibeacon', 'iBeacon is named')
  ok(summarize(ev) === 'svc feaa: 20 00 0b b8 | uuids feaa', `summary reads "${summarize(ev)}"`)
  ok(FFE1.startsWith('0000ffe1'), 'FFE1 is the full 128-bit form Chrome uses as a key')
}

// ── 2. Grid resampler ───────────────────────────────────────────────────────
console.log('\n2. Grid resampler')
{
  const g = createGridResampler()
  const rand = (() => { let s = 3; return () => (s = (s * 16807) % 2147483647) / 2147483647 })()
  const f = (t) => 3 + 0.01 * t           // a line: linear interpolation must be exact
  let t = 1003, all = []
  while (t < 20000) {
    all = all.concat(g.push(t, f(t), -f(t), 2 * f(t)).samples)
    t += 105 + 16 * (rand() - 0.5)
  }
  const onGrid = all.every(s => Math.abs(s.t / 100 - Math.round(s.t / 100)) < 1e-9)
  const steps = all.slice(1).every((s, i) => near(s.t - all[i].t, 100, 1e-9))
  const exact = all.every(s => near(s.x, f(s.t), 1e-9) && near(s.y, -f(s.t), 1e-9) && near(s.z, 2 * f(s.t), 1e-9))
  ok(onGrid && steps, `jittered 105 ms packets → an unbroken 10 Hz grid (${all.length} samples)`)
  ok(exact, 'grid values are the exact linear interpolation')
  ok(all.every(s => !s.gap), 'no grid sample flagged as a gap')

  const last = t - 0
  const hole = g.push(last + 1200, 0, 0, 0)
  ok(!hole.reset && hole.samples.length >= 11 && hole.samples.every(s => s.gap && !s.long),
    `a 1.2 s hole is bridged (${hole.samples.length} samples) and flagged as a gap, not a long one`)
  const big = g.push(last + 1200 + 6000, 0, 0, 0)
  ok(big.reset && big.samples.length === 0, 'a 6 s hole emits nothing and reports a reset')
  const back = g.push(last + 1200 + 5000, 0, 0, 0)
  ok(back.samples.length === 0 && !back.reset, 'an out-of-order packet is ignored')
  const same = g.push(last + 1200 + 6000, 1, 1, 1)
  ok(same.samples.length === 0, 'a same-time packet is ignored')
  const after = g.push(last + 1200 + 6100, 1, 1, 1)
  ok(after.samples.length >= 1 && after.samples.every(s => !s.gap), 'the grid resumes after a reset')
}

// ── 3. Reception statistics ─────────────────────────────────────────────────
console.log('\n3. Reception statistics')
{
  const { rec, now } = runSim({ durS: 30, seed: 11 })
  const s = rec.snapshot(now)
  ok(near(s.accPerS, 9.5, 0.3), `105 ms frames → ACC ${s.accPerS.toFixed(2)}/s (9.5 ± 0.3)`)
  ok(near(s.medianGapMs, 105, 5), `median gap ${s.medianGapMs.toFixed(1)} ms (105 ± 5)`)
  ok(s.verdict === 'full', `verdict ${s.verdict} (full)`)
  ok(near(s.pctNominal, 100, 4), `${s.pctNominal.toFixed(0)}% of nominal`)
  ok(s.allPerS > s.accPerS && s.typeCounts.info > 0, `Info frames counted as packets, not ACC (${s.allPerS.toFixed(2)} all/s)`)

  const d = runSim({ durS: 60, seed: 12, dropProb: 0.8 })
  const sd = d.rec.snapshot(d.now)
  ok(near(sd.accPerS, 1.9, 0.6), `dropProb 0.8 → ACC ${sd.accPerS.toFixed(2)}/s (~1.9)`)
  ok(sd.verdict === 'duty_cycled', `verdict ${sd.verdict} (duty_cycled)`)

  const r = createReceptionStats()
  for (let i = 0; i < 100; i++) r.push(i * 105, 'acc', i % 2 === 0)
  const rs = r.snapshot(99 * 105)
  ok(near(rs.accPerS, 9.5, 0.3) && near(rs.newPerS, rs.accPerS / 2, 0.3),
    `identical readings lower new samples/s (${rs.newPerS.toFixed(2)}) but not ACC/s (${rs.accPerS.toFixed(2)})`)

  const w = createReceptionStats()
  w.push(0, 'acc', true); w.push(105, 'acc', true)
  ok(w.snapshot(2000).verdict === 'waiting', 'verdict waiting before 5 s of data')
  const lg = createReceptionStats()
  for (let i = 0; i < 50; i++) lg.push(i * 105, 'acc', true)
  for (let i = 0; i < 50; i++) lg.push(50 * 105 + 1500 + i * 105, 'acc', true)
  ok(lg.snapshot(100 * 105 + 1500).longGapsWindow === 1 && lg.snapshot(100 * 105 + 1500).totals.longGaps === 1, 'one 1.5 s hole counts as one gap > 1 s')
}

// ── 4. Processor ────────────────────────────────────────────────────────────
console.log('\n4. Processor')
{
  const { proc } = runSim({ durS: 80, seed: 21 })
  const st = proc.stats()
  ok(st.adequate, `50 mg, 10 bpm, 10 mg readings, 4 mg noise: adequate (${st.reason || 'ok'})`)
  ok(near(st.rateZc, 10, 0.5), `rate ${st.rateZc.toFixed(2)} bpm (10 ± 0.5)`)
  ok(Math.abs(st.sizeMg - 50) / 50 <= 0.15, `size ${st.sizeMg.toFixed(1)} mg (50 ± 15%)`)
  ok(st.share > 0.8, `share on the breath axis ${(st.share * 100).toFixed(0)}%`)
  ok(st.windowS === 40, `stats window ${st.windowS} s`)
  ok(st.gapFrac === 0, 'no long gaps')
  const fr = formatRate(st)
  ok(/^~?\d+\.\d$/.test(fr.value), `chip shows "${fr.value}"`)

  for (const periodS of [4, 9]) {
    const bpm = 60 / periodS
    const s = runSim({ durS: 90, seed: 22 + periodS, rateBpm: bpm }).proc.stats()
    ok(s.adequate && near(s.rateZc, bpm, 0.7), `${periodS} s period: ${s.rateZc.toFixed(2)} bpm (${bpm.toFixed(2)} ± 0.7), adequate ${s.adequate}`)
  }

  const rot = runSim({ durS: 80, seed: 31, axisDeg: 30 })
  const sr = rot.proc.stats()
  ok(Math.abs(sr.sizeMg - 50) / 50 <= 0.15 && sr.share > 0.8,
    `breathing axis rotated 30°: size ${sr.sizeMg.toFixed(1)} mg, share ${(sr.share * 100).toFixed(0)}%`)
  const dir = rot.proc.direction, ax = rot.sim.axis
  ok(Math.abs(dir[0] * ax[0] + dir[1] * ax[1] + dir[2] * ax[2]) > 0.95, 'the principal direction finds the rotated axis')

  // sign continuity: watch 30 direction updates after the first
  let prev = null, flips = 0, seen = 0, lastN = 0
  runSim({ durS: 60, seed: 41, onUpdate: (p) => {
    if (p.directionUpdates === lastN) return
    lastN = p.directionUpdates
    const d = p.direction
    if (prev) { seen++; if (d[0] * prev[0] + d[1] * prev[1] + d[2] * prev[2] < 0) flips++ }
    prev = d
  } })
  ok(seen >= 30 && flips === 0, `no sign flip over ${seen} direction updates`)

  const dp = runSim({ durS: 90, seed: 51, dropProb: 0.8 }).proc.stats()
  ok(dp.adequate && near(dp.rateZc, 10, 1), `dropProb 0.8: ${dp.rateZc.toFixed(2)} bpm (10 ± 1), adequate ${dp.adequate} (long-gap fraction ${dp.gapFrac.toFixed(2)})`)

  const hold = runSim({ durS: 110, seed: 61, steps: (sim, s) => { sim.hold = s >= 60 } }).proc.stats()
  ok(!hold.adequate, `breath held for 50 s → not adequate (${hold.reason}, size ${hold.sizeMg.toFixed(1)} mg)`)
  ok(formatRate(hold).value === '—', `chip shows a dash and "${formatRate(hold).note}"`)

  // a 6 s reception hole: reset, the traces break, and nothing NaN reaches the readouts
  const hole = runSim({ durS: 120, seed: 71, steps: (sim, s) => { sim.dropProb = s >= 50 && s < 56.5 ? 1 : 0 } })
  ok(hole.proc.resetCount === 1, `a 6 s hole resets the processor once (${hole.proc.resetCount})`)
  const hs = hole.proc.stats()
  const vals = [hs.sizeMg, hs.rateZc, hs.rhythm, hs.gapFrac, hs.share]
  ok(vals.every(Number.isFinite) && hs.adequate, `readouts finite and adequate 60 s after the hole (rate ${hs.rateZc.toFixed(2)})`)
  const h = hole.proc.history(65000)
  ok(h.c.filter(Number.isNaN).length === 1 && h.c.filter(v => !Number.isNaN(v)).every(Number.isFinite), 'history holds exactly one NaN break, the rest finite')
  const early = runSim({ durS: 70, seed: 72, steps: (sim, s) => { sim.dropProb = s >= 50 && s < 56.5 ? 1 : 0 } }).proc.stats()
  ok(!early.adequate && early.reason === 'collecting', `just after the hole the readout is collecting again (${early.windowS.toFixed(1)} s held)`)

  const pf = runSim({ durS: 60, seed: 81 }).proc
  const before = pf.history(10000).c.slice(-5)
  pf.flip()
  const after = pf.history(10000).c.slice(-5)
  ok(before.every((v, i) => v === -after[i]) && pf.polarity === -1, 'Flip inverts the breath trace')
  ok(pf.history(30000).raw.t.length > 250, 'raw packets kept for the dots')
}

// ── 5. CSV ──────────────────────────────────────────────────────────────────
console.log('\n5. CSV')
{
  ok(E8S_CSV_HEADER === 'wall_time_iso,t_ms,type,rssi_dbm,battery_pct,x_g,y_g,z_g,is_new_sample,raw_hex,marker', 'header exact')
  const rows = [
    { wallMs: Date.UTC(2026, 11, 7, 15, 0, 0, 250), tMs: 12.34, type: 'acc', rssi: -61, battery: 100, x: 250, y: -1000, z: 1000, isNew: true, hex: 'a1 03 64 00 40 ff 00 01 00', marker: '' },
    markerRow({ wallMs: Date.UTC(2026, 11, 7, 15, 0, 1), tMs: 1000, label: 'in, hale, now' }),
    markerRow({ wallMs: Date.UTC(2026, 11, 7, 15, 0, 2), tMs: 2000 }),
    { wallMs: Date.UTC(2026, 11, 7, 15, 0, 3), tMs: 3000, type: 'eddystone_tlm', rssi: -70, battery: null, x: null, y: null, z: null, isNew: null, hex: 'svc feaa: 20, 00', marker: '' },
  ]
  const lines = buildE8sCsv(rows).split('\n')
  ok(lines.length === 5 && lines[0] === E8S_CSV_HEADER, 'header plus one line per row, no trailing newline')
  ok(lines[1] === '2026-12-07T15:00:00.250Z,12.3,acc,-61,100,0.25000,-1.00000,1.00000,1,a1 03 64 00 40 ff 00 01 00,', `ACC row: ${lines[1]}`)
  ok(lines[2] === '2026-12-07T15:00:01.000Z,1000.0,marker,,,,,,,,in  hale  now', `marker row, commas stripped: ${lines[2]}`)
  ok(lines[3].endsWith(',marker,,,,,,,,inhale'), 'a marker defaults to "inhale"')
  ok(lines.every(l => l.split(',').length === 11), 'every line has 11 fields')
  ok(/^e8s_\d{8}_\d{6}\.csv$/.test(e8sFileName(Date.now())), `file name ${e8sFileName(Date.now())}`)
}

console.log(`\n${pass} passed, ${fail} failed\n`)
process.exit(fail ? 1 : 0)
