// Re-score saved Camera Scope recordings with the code as it is now, so a change
// to the algorithm can be judged on real people, not only on the simulation.
//
//   node src/games/shared/breath/cameraReplay.mjs <file.json> [more files]
//
// Uses only what needs no tag: the pacing circle, the holds, the empty chair, and
// the live detector against the after-the-fact one. The file holds tile movement,
// not pictures, so this covers everything after the tile tracker, not the tracker.

import fs from 'fs'
import { STEPS, blockFor, cameraTrace } from './cameraScopeSession.js'
import { scoreSession, matchOnsets, median } from './breathEvents.js'
import { createLiveBreath } from './liveBreath.js'

export function loadSession(text) {
  const d = JSON.parse(text)
  if (d.format !== 'camera-scope-1') throw new Error(`Not a Camera Scope file (${d.format})`)
  const n = d.grid.cols * d.grid.rows
  const ok = d.grid.lost.map(l => { const a = new Uint8Array(n).fill(1); for (const i of l) a[i] = 0; return a })
  const blocks = d.blocks.map(b => ({ ...blockFor(STEPS.find(s => s.id === b.id), b.t0, b.t1), ...b }))
  const mg = (v) => v.map(x => x * 1000 / 256)
  return {
    d, blocks,
    grid: { ...d.grid, ok, sway: d.grid.sway.map(v => v ?? NaN) },                      // still 1/100 px, as in the page
    tag: d.tag && { t: d.tag.t, x: mg(d.tag.x), y: mg(d.tag.y), z: mg(d.tag.z) },
  }
}

export function replay({ blocks, grid, tag }) {
  const camera = cameraTrace(grid, blocks)
  if (!camera) return null
  const score = scoreSession({ blocks, camera, tag: null })
  const live = createLiveBreath(), lost = new Set(camera.lost)
  camera.t.forEach((t, i) => live.push(t, camera.v[i] * score.camera.polarity, lost.has(t) ? 0 : 1))
  const rows = score.blocks.map((r, k) => {
    const b = blocks[k], inside = live.breaths.map(x => x.on).filter(t => t >= b.t0 && t <= b.t1)
    const both = matchOnsets(r.camOnsets, inside, 800).length
    const row = { step: b.id, breaths: r.camOnsets.length, live: inside.length, liveMatched: both, unknownPct: Math.round(r.unknownPct) }
    if (b.holds) row.inHolds = r.holdBreathsCam
    if (b.bpm) {
      const beat = 60000 / b.bpm, starts = Array.from({ length: Math.round((b.t1 - b.t0) / beat) }, (_, i) => b.t0 + i * beat)
      const pairs = matchOnsets(starts, r.camOnsets, 0.35 * beat)
      row.paced = `${pairs.length} of ${starts.length}`
      row.extra = r.camOnsets.length - pairs.length
      row.afterCircleS = Math.round(median(pairs.map(p => p.d)) / 10) / 100
    }
    return row
  })
  const tagHz = tag ? tag.t.length / ((tag.t[tag.t.length - 1] - tag.t[0]) / 1000) : null
  return { rows, tagHz, tiles: camera.weights.used, sizePx: score.camera.depthPx }
}

if (process.argv[1]?.endsWith('cameraReplay.mjs')) {
  const files = process.argv.slice(2)
  if (!files.length) { console.log('usage: node src/games/shared/breath/cameraReplay.mjs <file.json> [more files]'); process.exit(1) }
  for (const f of files) {
    const s = loadSession(fs.readFileSync(f, 'utf8')), r = replay(s)
    console.log(`\n${f}\n${s.d.meta.note || ''}`)
    if (!r) { console.log('No part of the picture moved with breathing.'); continue }
    console.log(`breath ${r.sizePx.toFixed(1)} px, ${r.tiles} tiles, tag ${r.tagHz ? r.tagHz.toFixed(1) + '/s' : 'none'}`)
    console.table(r.rows)
  }
}
