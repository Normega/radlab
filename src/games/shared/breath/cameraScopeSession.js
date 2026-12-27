// Camera Scope's guided session: the steps, their timing, the simulated person
// for ?sim=1, and the saved file. Pure (no React), tested in breathEvents.test.mjs.

import { pacedSchedule, pacedPhaseAt } from './tagScopeStream.js'
import { encodeAccFrame, decodeE8sFrame } from './e8sSignal.js'
import { CAMERA_ALGO_VERSION, GRID_HZ, borderTiles, createCombiner, learnFromGrid } from './cameraBreath.js'

export const FILE_FORMAT = 'camera-scope-1'
export const GET_READY_S = 6
export const READING = 'The small boat left the harbour just after dawn. Nobody on the dock waved, because nobody on the dock was awake. '
  + 'By noon the wind had dropped and the water was flat as a plate. The captain made tea, counted the biscuits, and told the same story twice. '
  + 'When the wind came back it smelled of rain and pine, and everyone found something useful to do with their hands.'

// kind: normal, paced, hold, shallow, talk, posture, empty
export const STEPS = [
  { id: 'normal', kind: 'normal', seconds: 90, title: 'Breathe normally', say: 'Sit still and breathe normally.' },
  { id: 'paced5', kind: 'paced', seconds: 96, bpm: 5, title: 'Follow the circle', say: 'Breathe slowly with the circle.' },
  { id: 'hold', kind: 'hold', seconds: 80, title: 'Normal breaths and two short holds', say: 'Breathe normally. I will ask for two short holds.',
    holds: [[15, 30], [50, 65]], note: 'Let go early if a hold is uncomfortable.' },
  { id: 'shallow', kind: 'shallow', seconds: 45, title: 'Small, shallow breaths', say: 'Take small, shallow breaths.' },
  { id: 'talk', kind: 'talk', seconds: 40, title: 'Read this aloud', say: 'Read the text on the screen aloud.', text: READING },
  { id: 'posture', kind: 'posture', seconds: 70, title: 'Breathe normally and change position when asked', say: 'Breathe normally. I will ask you to change position.',
    cues: [[15, 'Lean back'], [35, 'Sit forward'], [55, 'Sit up as before']] },
  { id: 'empty', kind: 'empty', seconds: 40, ready: 25, title: 'Empty chair', say: 'Leave the chair empty and step out of view.',
    note: 'Drape a shirt over the chair if you can. It takes about a minute. A chime then repeats until you come back and touch the screen.' },
]

// Absolute times for one step that starts at t0 (ms).
export function blockFor(step, t0, t1 = t0 + step.seconds * 1000) {
  const b = { id: step.id, kind: step.kind, t0, t1 }
  if (step.holds) b.holds = step.holds.map(([a, c]) => [t0 + a * 1000, t0 + c * 1000]).filter(h => h[0] < t1)
  if (step.bpm) {
    const sched = pacedSchedule({ startT: t0, bpm: step.bpm, durationS: step.seconds })
    const t = [], v = []
    for (let x = t0; x <= t1; x += 100) { t.push(x); v.push(pacedPhaseAt(sched, t0, x).size) }
    b.bpm = step.bpm; b.pacer = { t, v }
  }
  return b
}

// The one breathing trace used for scoring: which tiles breathe is learned from
// the normal and paced steps only, then applied to the whole recording.
// lost = times when too little of the person was tracked to say anything.
export function cameraTrace(grid, blocks) {
  const inBlock = (t) => blocks.some(b => (b.kind === 'normal' || b.kind === 'paced') && t >= b.t0 && t <= b.t1)
  const idx = []
  grid.t.forEach((t, i) => { if (inBlock(t)) idx.push(i) })
  if (idx.length < GRID_HZ * 10) return null
  const pick = (a) => idx.map(i => a[i])
  const weights = learnFromGrid({ up: pick(grid.up), ok: pick(grid.ok), sway: pick(grid.sway) }, grid.cols, grid.rows)
  if (weights.used < 3) return null
  const mix = createCombiner(borderTiles(grid.cols, grid.rows), 0.01), v = [], lost = []
  grid.t.forEach((t, i) => {
    const m = mix.push({ values: grid.up[i], ok: grid.ok[i], sway: grid.sway[i] ?? NaN }, weights)
    v.push(m.v)
    if (i && m.held < 0.5) lost.push(t)
  })
  return { t: grid.t.slice(), v, lost, weights }
}

// ── Saved file ──────────────────────────────────────────────────────────────
// Movement numbers only: no picture, no sound. Times are ms from startT.
export function buildSessionFile({ startT, wallMs, camInfo, grid, tag, blocks, events, meta, summary, live = [] }) {
  const rel = (t) => Math.round((t - startT) * 10) / 10
  return JSON.stringify({
    format: FILE_FORMAT, algo: CAMERA_ALGO_VERSION,
    started_at: new Date(wallMs).toISOString(),
    meta, camera: camInfo,
    blocks: blocks.map(b => ({ id: b.id, kind: b.kind, bpm: b.bpm, t0: rel(b.t0), t1: rel(b.t1), holds: b.holds?.map(h => h.map(rel)) })),
    events: events.map(e => ({ ...e, t: rel(e.t) })),
    tag: tag ? { t: tag.t.map(rel), x: tag.counts.map(c => c[0]), y: tag.counts.map(c => c[1]), z: tag.counts.map(c => c[2]), unit: 'g = count / 256' } : null,
    grid: {
      unit: 'up and sway in 1/100 px; up has one row per sample, one value per tile (row by row from top left)',
      cols: grid.cols, rows: grid.rows, sway: grid.sway,
      t: grid.t.map(rel),
      up: grid.up.map(r => Array.from(r)),
      lost: grid.ok.map(r => { const out = []; r.forEach((v, k) => { if (!v) out.push(k) }); return out }),
    },
    live: live.map(b => ({ on: rel(b.on), peak: rel(b.peak), end: rel(b.end), size: Math.round(b.size * 100) / 100 })),
    summary,
  })
}

// ── Simulation ──────────────────────────────────────────────────────────────
// One breathing pattern drives both the drawn person and the pretend tag.
export function createSimSession({ depthPx = 3, sizeMg = 45, seed = 11 } = {}) {
  let phase = 0, last = null, size = 0, posture = 0, target = 0, block = null, tagNext = null, s = seed
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5 }
  let wobble = 1
  return {
    setBlock(b) { block = b },
    setPosture(k) { target = k },
    // advance to t (ms): lung size 0-1+
    at(t) {
      const dt = last == null ? 0 : Math.min(0.2, (t - last) / 1000); last = t
      const holding = block?.holds?.some(([a, b]) => t >= a && t < b)
      const amp = block?.kind === 'shallow' ? 0.45 : 1
      if (block?.pacer) {
        const i = Math.min(block.pacer.v.length - 1, Math.max(0, Math.round((t - 350 - block.t0) / 100)))
        size += ((block.pacer.v[i] ?? 0) * 1.4 - size) * Math.min(1, dt * 12)
        phase = 0
      } else if (!holding) {
        const before = Math.floor(phase)
        phase += dt * (13 / 60) * wobble * (block?.kind === 'talk' ? 1.3 : 1)
        if (Math.floor(phase) !== before) wobble = 1 + 0.25 * rnd()
        const p = phase % 1, inh = 0.42
        const goal = p < inh ? 0.5 - 0.5 * Math.cos(Math.PI * p / inh) : 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, (p - inh) / 0.45))
        size += (goal * amp - size) * Math.min(1, dt * 12)
      }
      posture += (target - posture) * Math.min(1, dt * 5)
      return size
    },
    // what the camera sees: breath, a slow sway, and posture
    pose() { return { up: size * depthPx + posture * 14, side: 2 * Math.sin((last || 0) / 1400) + posture * 4, empty: block?.kind === 'empty' } },
    tagPackets(t) {
      const out = []
      if (tagNext == null) tagNext = t
      while (tagNext <= t) {
        const q = (v) => Math.round((v + 8 * rnd()) / 10) * 10
        out.push({ t: tagNext, decoded: decodeE8sFrame(encodeAccFrame({ xMg: q(size * sizeMg + posture * 90), yMg: q(170), zMg: q(985) })) })
        tagNext += 105 + 14 * rnd()
      }
      return out
    },
  }
}
