// Re-score saved Camera Scope recordings with the code as it is now, so a change
// to the algorithm can be judged on real people, not only on the simulation.
//
//   node src/games/shared/breath/cameraReplay.mjs <file.json> [more files] [--video]
//
// Uses only what needs no tag: the pacing circle, the holds, the empty chair, and
// the live detector against the after-the-fact one. The file holds tile movement,
// so this covers everything after the tile tracker. With --video, and the .gray
// file beside the .json, the tracker is run again too, on the frames it saw, and
// its result is compared with the one saved at the time.

import fs from 'fs'
import path from 'path'
import { stepById, blockFor, cameraTrace } from './cameraScopeSession.js'
import { scoreSession, matchOnsets, median } from './breathEvents.js'
import { createLiveBreath } from './liveBreath.js'
import { createCameraProcessor } from './cameraProcessor.js'
import { scorePacerSession } from './pacerScore.js'

export function loadSession(text) {
  const d = JSON.parse(text)
  if (d.format !== 'camera-scope-1') throw new Error(`Not a Camera Scope file (${d.format})`)
  const n = d.grid.cols * d.grid.rows
  const ok = d.grid.lost.map(l => { const a = new Uint8Array(n).fill(1); for (const i of l) a[i] = 0; return a })
  const blocks = d.blocks.map(b => ({ ...blockFor(stepById(b.id), b.t0, b.t1, { seed: d.plan?.seed, cues: b.cues }), ...b }))
  for (const b of blocks) {                             // prompts when they were given, whatever the step says now
    const said = (d.events ?? []).filter(e => e.kind === 'cue' && e.step === b.id && e.t >= b.t0 && e.t <= b.t1)
    if (b.asks && said.length) b.asks = said.map(e => ({ t: e.t, text: e.text }))
  }
  const mg = (v) => v.map(x => x * 1000 / 256)
  return {
    d, blocks,
    grid: { ...d.grid, ok, sway: d.grid.sway.map(v => v ?? NaN) },                      // still 1/100 px, as in the page
    tag: d.tag && { t: d.tag.t, x: mg(d.tag.x), y: mg(d.tag.y), z: mg(d.tag.z) },
  }
}

// Run the tracker again on the kept frames. → { grid, offPx: largest difference
// from the saved grid in tiles tracked both times }
export function retrack(d, file) {
  const { w, h, frames, t } = d.video, size = w * h, cam = createCameraProcessor({ w, h, record: true })
  const fd = fs.openSync(file, 'r'), bytes = Buffer.alloc(size), gray = new Float32Array(size)
  try {
    if (fs.fstatSync(fd).size !== frames * size) throw new Error(`${file} does not hold ${frames} frames of ${w} x ${h}`)
    for (let i = 0; i < frames; i++) { fs.readSync(fd, bytes, 0, size, i * size); gray.set(bytes); cam.pushFrame(t[i], gray) }
  } finally { fs.closeSync(fd) }
  const g = cam.grid, off = []
  for (let i = 0; i < Math.min(g.t.length, d.grid.t.length); i++) {
    const lost = new Set(d.grid.lost[i])
    for (let k = 0; k < g.up[i].length; k++) if (g.ok[i][k] && !lost.has(k)) off.push(Math.abs(g.up[i][k] - d.grid.up[i][k]) / 100)
  }
  off.sort((a, b) => a - b)
  return { grid: { ...g, sway: g.sway.map(v => v ?? NaN) }, rows: [g.t.length, d.grid.t.length], offPx: { median: off[off.length >> 1], p99: off[Math.floor(0.99 * off.length)] } }
}

// How much the picture moved, from the start of each breath to its top, the way it
// does in the normal step: the cosine between the two patterns over the tiles in
// use. 1 = the same. Printed to help tell movements from breaths; nothing uses it
// to decide yet. → [{ on, like }], or null without a normal step
export function likeness({ blocks, grid }, camera, onsets) {
  const calm = blocks.find(b => b.kind === 'normal'), { t, up, ok } = grid
  if (!calm) return null
  const use = camera.weights.w.reduce((a, w, k) => (w > 0 ? [...a, k] : a), [])
  const at = (ms) => { const i = t.findIndex(x => x >= ms); return i < 0 ? t.length - 1 : i }
  const level = (i) => use.map(k => {                          // median of the samples around i
    const v = []
    for (let q = Math.max(0, i - 2); q <= Math.min(t.length - 1, i + 2); q++) if (ok[q][k]) v.push(up[q][k])
    return v.length > 2 ? median(v) : NaN
  })
  const moved = onsets.map(on => {
    const a = at(on)
    let top = a
    for (let i = a; i < t.length && t[i] < on + 4000; i++) if (camera.v[i] > camera.v[top]) top = i
    const from = level(a)
    return level(top).map((x, k) => x - from[k])
  })
  const ref = moved.filter((_, i) => onsets[i] >= calm.t0 && onsets[i] <= calm.t1)
  const usual = use.map((_, k) => { const v = ref.map(d => d[k]).filter(Number.isFinite); return v.length >= 3 ? median(v) : NaN })
  return moved.map((d, i) => {
    let ab = 0, aa = 0, bb = 0
    d.forEach((x, k) => { if (Number.isFinite(x) && Number.isFinite(usual[k])) { ab += x * usual[k]; aa += x * x; bb += usual[k] ** 2 } })
    return { on: onsets[i], like: ab / Math.sqrt(aa * bb || 1) }
  })
}

export function replay({ blocks, grid, tag }) {
  const camera = cameraTrace(grid, blocks)
  if (!camera) return null
  const score = scoreSession({ blocks, camera, tag: null })
  const live = createLiveBreath()
  camera.t.forEach((t, i) => live.push(t, camera.v[i] * score.camera.polarity, camera.held[i], camera.whys[i]))
  const like = likeness({ blocks, grid }, camera, score.camera.onsets), inHolds = []
  const rows = score.blocks.map((r, k) => {
    const b = blocks[k], inside = live.breaths.map(x => x.on).filter(t => t >= b.t0 && t <= b.t1)
    const both = matchOnsets(r.camOnsets, inside, 800).length
    const row = { step: b.id, breaths: r.camOnsets.length, live: inside.length, liveMatched: both, unknownPct: Math.round(r.unknownPct) }
    const mine = (like ?? []).filter(x => x.on >= b.t0 && x.on <= b.t1)
    if (mine.length) row.leastLike = Math.min(...mine.map(x => x.like)).toFixed(2)
    if (b.holds) {
      row.inHolds = r.holdBreathsCam
      const asked = stepById(b.id)?.cues ?? []
      for (const [h0, h1] of b.holds) for (const x of mine) if (x.on > h0 + 1500 && x.on < h1 - 500) {
        const s = (x.on - b.t0) / 1000, said = asked.filter(([a]) => a <= s && b.t0 + a * 1000 >= h0).pop()
        inHolds.push(`breath found in a hold: ${b.id} at ${s.toFixed(1)} s${said ? `, ${(s - said[0]).toFixed(1)} s after "${said[1]}"` : ''}, likeness ${x.like.toFixed(2)}`)
      }
    }
    if (b.bpm && b.kind === 'paced') {
      const beat = 60000 / b.bpm, starts = Array.from({ length: Math.round((b.t1 - b.t0) / beat) }, (_, i) => b.t0 + i * beat)
      const pairs = matchOnsets(starts, r.camOnsets, 0.35 * beat)
      row.paced = `${pairs.length} of ${starts.length}`
      row.extra = r.camOnsets.length - pairs.length
      row.afterCircleS = Math.round(median(pairs.map(p => p.d)) / 10) / 100
    }
    return row
  })
  const tagHz = tag ? tag.t.length / ((tag.t[tag.t.length - 1] - tag.t[0]) / 1000) : null
  return { rows, inHolds, pacer: blocks.some(b => b.cues) ? scorePacerSession({ blocks, score, live: live.breaths, current: live.current, gaps: live.gaps }) : null, tagHz, tiles: camera.weights.used, sizePx: score.camera.depthPx }
}

if (process.argv[1]?.endsWith('cameraReplay.mjs')) {
  const files = process.argv.slice(2).filter(a => a !== '--video'), video = process.argv.includes('--video')
  if (!files.length) { console.log('usage: node src/games/shared/breath/cameraReplay.mjs <file.json> [more files]'); process.exit(1) }
  for (const f of files) {
    const s = loadSession(fs.readFileSync(f, 'utf8'))
    console.log(`\n${f}\n${s.d.meta.note || ''}`)
    if (video && s.d.video) {
      const again = retrack(s.d, path.join(path.dirname(f), s.d.video.file))
      console.log(`tracked again from video: ${again.rows[0]} samples (${again.rows[1]} at the time), tiles differ by ${again.offPx.median.toFixed(3)} px (median), ${again.offPx.p99.toFixed(2)} px (99%)`)
      s.grid = again.grid
    } else if (video) console.log('No video was kept with this one.')
    for (const [id, v] of Object.entries(s.d.review?.steps ?? {})) if (v.flags.length || v.note) console.log(`said about ${id}: ${[...v.flags, v.note].filter(Boolean).join('; ')}`)
    if (s.d.review?.overall) console.log(`said overall: ${s.d.review.overall}`)
    const r = replay(s)
    if (!r) { console.log('No part of the picture moved with breathing.'); continue }
    console.log(`breath ${r.sizePx.toFixed(1)} px, ${r.tiles} tiles, tag ${r.tagHz ? r.tagHz.toFixed(1) + '/s' : 'none'}`)
    console.table(r.rows)
    for (const x of r.inHolds) console.log(x)
    if (r.pacer) {
      const pct = (v) => (Number.isFinite(v) ? `${Math.round(100 * v)}%` : '-')
      console.table(r.pacer.rows.filter(x => x.asked).map(x => ({ step: x.id, found: `${x.found} of ${x.judged}`, notJudged: x.asked - x.judged, usable: pct(x.usable), extra: x.extra, extraOut: x.extraOut, live: `${x.live.found} of ${x.live.judged}, ${x.live.extra} extra`, chance: pct(x.chance.mean), lagMs: x.lagMs, scatterMs: Math.round(x.scatterMs), intervalOff: Number.isFinite(x.intervalPct) ? `${x.intervalPct.toFixed(1)}%` : '-', sizeR: Number.isFinite(x.sizeR) ? x.sizeR.toFixed(2) : '-', followR: x.followR.toFixed(2) })))
      for (const x of r.pacer.rows) for (const m of x.moves ?? []) console.log(`after "${m.text}": ${m.backS === 0 ? 'never lost track' : m.backS == null ? 'not back before the next' : `back in ${m.backS} s`}, found ${m.found} of ${m.judged} judged (${m.asked} asked)`)
      for (const c of r.pacer.checks) console.log(`${c.pass ? 'met    ' : 'NOT MET'} ${c.label}: ${c.value} (${c.target})`)
    }
  }
}
