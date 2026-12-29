// Camera Scope's guided session: the steps, their timing, the simulated person
// for ?sim=1, and the saved file. Pure (no React), tested in breathEvents.test.mjs.

import { encodeAccFrame, decodeE8sFrame } from './e8sSignal.js'
import { CAMERA_ALGO_VERSION, GRID_HZ, borderTiles, createCombiner, learnFromGrid } from './cameraBreath.js'
import { QUALITY_VERSION, censored, createFollower } from './signalQuality.js'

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

// Short sessions with a pacer, about 3 to 4 minutes each. The pacer is the known
// breathing. Every session opens with 30 s of normal breathing, and the parts of
// the picture that breathe are learned from that alone, so no paced step is
// scored with a choice of tiles that the same step made.
//
//   pace   steady: { bpm, size }   changing: { from, to (s), holds }
//   quiet  no tones, for a step that must not be followed
const CALM = { id: 'calm', kind: 'normal', seconds: 30, title: 'Breathe normally', say: 'Sit still and breathe normally.' }
const MOVES = ['Move your hands', 'Reach forward and back', 'Nod twice', 'Shift in your chair', 'Touch your face']
export const SETS = [
  { id: 'steady', title: 'Steady pace', about: 'Normal breathing, then 6, 10 and 15 breaths a minute.', steps: [
    CALM,
    { id: 'pace6', kind: 'paced', seconds: 60, pace: { bpm: 6, size: 0.7 }, title: 'Follow the line, 6 a minute', say: 'Breathe with the line. Comfortable, not deep.' },
    { id: 'pace10', kind: 'paced', seconds: 60, pace: { bpm: 10, size: 0.7 }, title: 'Follow the line, 10 a minute', say: 'A little faster. Breathe with the line.' },
    { id: 'pace15', kind: 'paced', seconds: 60, pace: { bpm: 15, size: 0.7 }, title: 'Follow the line, 15 a minute', say: 'Faster again. Breathe with the line.' },
  ] },
  { id: 'changing', title: 'Changing pace', about: 'Breaths of different lengths and sizes in no order, with two 10-second holds. The main test.', steps: [
    CALM,
    { id: 'changing', kind: 'paced', seconds: 160, pace: { from: 2.5, to: 9, holds: true }, title: 'Follow the line as it changes', say: 'Follow the line. Its height is the size of the breath. Hold where it is flat.',
      note: 'If you lose the line, pick it up again at the next breath.' },
  ] },
  { id: 'small', title: 'Small and quick', about: 'Large slow breaths, then small ones at 20 and 30 a minute.', steps: [
    CALM,
    { id: 'large6', kind: 'paced', seconds: 40, pace: { bpm: 6, size: 1 }, title: 'Large, slow breaths', say: 'Follow the line with large, slow breaths.' },
    { id: 'small20', kind: 'paced', seconds: 45, pace: { bpm: 20, size: 0.35 }, title: 'Small breaths, 20 a minute', say: 'Small breaths with the line.' },
    { id: 'small30', kind: 'paced', seconds: 40, pace: { bpm: 30, size: 0.25 }, title: 'Very small breaths, 30 a minute', say: 'Smaller and quicker, with the line.', note: 'Stop following if you feel lightheaded.' },
  ] },
  { id: 'controls', title: 'Checks that should fail', about: 'The line runs while you ignore it, you move during two holds, and the chair is empty. The camera should not agree with the line.', steps: [
    CALM,
    { id: 'ignore', kind: 'sham', quiet: true, seconds: 60, pace: { from: 2.5, to: 9 }, title: 'Close your eyes and ignore the line', say: 'Close your eyes. Breathe at your own pace. I will tell you when to open them.' },
    { id: 'holdmove', kind: 'hold', seconds: 55, title: 'Two short holds, moving a little', say: 'Open your eyes. Breathe normally. I will ask for two short holds.',
      holds: [[12, 24], [37, 49]], cues: [[16, 'Turn your head slowly'], [41, 'Move your hands']], note: 'Let go early if a hold is uncomfortable.' },
    { id: 'emptyline', kind: 'empty', quiet: true, seconds: 40, ready: 25, pace: { bpm: 10, size: 0.7 }, title: 'Empty chair', say: 'Leave the chair empty and step out of view.',
      note: 'Drape a shirt over the chair if you can. A chime repeats until you come back and touch the screen.' },
  ] },
  { id: 'moving', title: 'Moving', about: 'Five short holds with one movement in each, then the same movements while you follow the line. A movement should not count as a breath, or hide one.', steps: [
    CALM,
    { id: 'moveholds', kind: 'hold', seconds: 96, title: 'Five short holds, one movement in each', say: 'Breathe normally. I will ask for five short holds, with a movement in each. Keep holding while you move.',
      holds: MOVES.map((_, i) => [8 + 18 * i, 17 + 18 * i]), cues: MOVES.map((m, i) => [11 + 18 * i, m]), note: 'Let go early if a hold is uncomfortable, and note which one.' },
    { id: 'movepaced', kind: 'paced', seconds: 114, pace: { bpm: 10, size: 0.7 }, title: 'Follow the line and move when asked', say: 'Breathe with the line. Keep following it when I ask you to move.',
      cues: MOVES.map((m, i) => [10 + 20 * i, m]) },
  ] },
  { id: 'position', title: 'Changing position', about: 'You follow the line and change how you sit four times, staying that way each time. The camera should notice, learn you again, and carry on.', steps: [
    CALM,
    { id: 'positions', kind: 'paced', seconds: 150, pace: { from: 2.5, to: 9 }, title: 'Follow the line and change position when asked', say: 'Follow the line. When I ask you to change position, stay that way until the next one.',
      cues: [[20, 'Lean back'], [50, 'Turn a little to one side'], [80, 'Move closer'], [110, 'Sit up as before']], note: 'If you lose the line, pick it up again at the next breath.' },
  ] },
  { id: 'full', title: 'Full test', about: 'The first test: normal, slow, holds, shallow, reading aloud, changing position, empty chair.', steps: STEPS },
]
export const stepById = (id) => SETS.flatMap(s => s.steps).find(s => s.id === id)
export const setMinutes = (set) => Math.max(1, Math.round(set.steps.reduce((s, x) => s + x.seconds + (x.ready ?? GET_READY_S), 0) / 60))

// ── The pacer ───────────────────────────────────────────────────────────────
// A list of breaths: { t (ms, start of the in-breath), inMs, topMs (held full),
// outMs, restMs (held empty), size (0-1) }. It is saved with the recording.
export function steadyCues(t0, t1, { bpm, size = 1 }, inFrac = 0.4) {
  const T = 60000 / bpm, out = []
  for (let t = t0; t < t1 - 1; t += T) out.push({ t, inMs: inFrac * T, topMs: 0, outMs: (1 - inFrac) * T, restMs: 0, size })
  return out
}
export function changingCues(t0, seconds, { from, to, holds = false }, seed = 1) {
  let a = seed >>> 0
  const rnd = () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const HOLD_S = 10, lengths = []
  let left = seconds - (holds ? 2 * HOLD_S : 0)
  while (left > to + from) { const T = from + (to - from) * rnd(); lengths.push(T); left -= T }
  if (left > to) lengths.push(left / 2, left / 2); else lengths.push(left)
  let bag = [], t = t0
  const full = Math.floor(lengths.length / 3), empty = Math.floor(2 * lengths.length / 3)
  return lengths.map((T, i) => {
    if (!bag.length) bag = [0.4, 0.7, 1]
    let size = bag.splice(Math.floor(rnd() * bag.length), 1)[0]
    if (size === 1 && T < 4) size = 0.7                    // no large, fast breaths
    if (holds && i === full) size = 0.7
    const c = { t: Math.round(t), inMs: Math.round(400 * T), topMs: holds && i === full ? HOLD_S * 1000 : 0, outMs: Math.round(600 * T), restMs: holds && i === empty ? HOLD_S * 1000 : 0, size }
    t += c.inMs + c.topMs + c.outMs + c.restMs
    return c
  })
}
// Where the pacer is at time t: { size (0-1), phase: 'in' | 'top' | 'out' | 'rest', cue }
export function pacerAt(cues, t) {
  let i = -1
  while (i + 1 < cues.length && cues[i + 1].t <= t) i++
  if (i < 0) return { size: 0, phase: 'rest', cue: -1 }
  const c = cues[i], ease = (p) => 0.5 - 0.5 * Math.cos(Math.PI * p)
  let x = t - c.t
  if (x < c.inMs) return { size: c.size * ease(x / c.inMs), phase: 'in', cue: i }
  x -= c.inMs
  if (x < c.topMs) return { size: c.size, phase: 'top', cue: i }
  x -= c.topMs
  if (x < c.outMs) return { size: c.size * (1 - ease(x / c.outMs)), phase: 'out', cue: i }
  return { size: 0, phase: 'rest', cue: i }
}

// Absolute times for one step that starts at t0 (ms). cues: a saved pacer, when
// a recording is read back; otherwise it is made from the step and the seed.
export function blockFor(step, t0, t1 = t0 + step.seconds * 1000, { seed = 1, cues = null } = {}) {
  const b = { id: step.id, kind: step.kind, t0, t1 }
  if (step.holds) b.holds = step.holds.map(([a, c]) => [t0 + a * 1000, t0 + c * 1000]).filter(h => h[0] < t1)
  if (step.cues) b.asks = step.cues.map(([a, text]) => ({ t: t0 + a * 1000, text })).filter(a => a.t < t1)
  if (step.bpm) b.bpm = step.bpm
  if (step.bpm || step.pace) {
    const all = cues ?? (step.pace?.from ? changingCues(t0, step.seconds, step.pace, seed) : steadyCues(t0, t0 + step.seconds * 1000, step.pace ?? step))
    b.cues = all.filter(c => c.t < t1)
    const t = [], v = []
    for (let x = t0; x <= t1; x += 100) { t.push(x); v.push(pacerAt(b.cues, x).size) }
    b.pacer = { t, v }
  }
  return b
}

// The one breathing trace used for scoring: which tiles breathe is learned from
// the normal step (or the paced ones, if there is no normal step), then applied
// to the whole recording. After a movement they are learned again from the next
// clean stretch (signalQuality.js), as the live view does; the pacer is never used.
// lost = times to leave out: too little of the person tracked, or movement.
// whys = what the live view could have said at each sample. relearned = times.
export function cameraTrace(grid, blocks) {
  const calm = blocks.filter(b => b.kind === 'normal' && b.t1 - b.t0 >= 20000), from = calm.length ? calm : blocks.filter(b => b.kind === 'normal' || b.kind === 'paced')
  const inBlock = (t) => from.some(b => t >= b.t0 && t <= b.t1)
  const idx = []
  grid.t.forEach((t, i) => { if (inBlock(t)) idx.push(i) })
  if (idx.length < GRID_HZ * 10) return null
  const pick = (a) => idx.map(i => a[i])
  const weights = learnFromGrid({ up: pick(grid.up), ok: pick(grid.ok), sway: pick(grid.sway) }, grid.cols, grid.rows)
  if (weights.used < 3) return null
  const mix = createCombiner(borderTiles(grid.cols, grid.rows), 0.01), v = [], lost = new Set(), held = []
  const follow = createFollower({ cols: grid.cols, rows: grid.rows, model: weights, rolling: false })
  const steps = grid.t.map((t, i) => {
    const sway = grid.sway[i] ?? NaN, f = follow.push({ t, up: grid.up[i], ok: grid.ok[i], sway: Number.isFinite(sway) ? sway : null })
    const m = mix.push({ values: grid.up[i], ok: grid.ok[i], sway }, f.model)
    v.push(m.v); held.push(i ? m.held : 1)
    if (i && m.held < 0.5) lost.add(t)
    return f
  })
  for (const t of censored(grid.t, steps)) lost.add(t)
  return { t: grid.t.slice(), v, lost: [...lost].sort((a, b) => a - b), weights, held, whys: steps.map(f => f.why), relearned: grid.t.filter((_, i) => steps[i].relearned) }
}

// ── Saved file ──────────────────────────────────────────────────────────────
// Movement numbers only: no picture, no sound. Times are ms from startT. video says
// which file beside this one holds the pictures, if they were kept, and when each
// was taken. review is what the person said about each step before seeing a result.
export function buildSessionFile({ startT, wallMs, camInfo, grid, tag, blocks, events, meta, summary, live = [], left = null, plan = null, review = null, video = null }) {
  const rel = (t) => Math.round((t - startT) * 10) / 10
  return JSON.stringify({
    format: FILE_FORMAT, algo: CAMERA_ALGO_VERSION, quality: QUALITY_VERSION,
    started_at: new Date(wallMs).toISOString(),
    meta, plan, review, camera: camInfo,
    video: video && { ...video, t: video.t.map(rel) },
    blocks: blocks.map(b => ({ id: b.id, kind: b.kind, bpm: b.bpm, t0: rel(b.t0), t1: rel(b.t1), holds: b.holds?.map(h => h.map(rel)), cues: b.cues?.map(c => ({ ...c, t: rel(c.t) })) })),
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
    left_out: left && { spans: left.spans.map(x => ({ t0: rel(x.t0), t1: rel(x.t1), why: x.why })), relearned: left.relearned.map(rel) },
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
      if (block?.pacer && block.kind === 'paced') {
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
