// ── cameraProcessor.js ──────────────────────────────────────────────────────
//
// Frames in, one breathing trace out, as it happens. Pure, React-free. The parts
// are in cameraBreath.js (tiles) and signalQuality.js (movement, relearning).
//
//   const p = createCameraProcessor({ w, h })
//   p.pushFrame(tMs, gray) → { t, v, held, why } for this frame (px, + = inhale; why: see signalQuality.js)
//   p.history(windowMs) → { t, v }     live trace, recent mean removed
//   p.stats() → { fps, sizePx, share, used, agree, held }
//   p.weights.w, p.tracker.usable      for drawing the breath map
//   p.spans                            [{ t0, t1, why }] left out so far; p.relearned: times
//   p.grid                             everything stored: { t, up: [Int16Array], ok, sway }
//
// The stored grid keeps every tile at ~10 Hz in 1/100 px, before any correction.
// record: keep all of it (a guided test). Otherwise only what learning needs, so
// the live view can stay open for hours.
import { GRID_HZ, borderTiles, createCombiner, createSway, createTileTracker } from './cameraBreath.js'
import { createFollower } from './signalQuality.js'

export function createCameraProcessor({ w, h, gridHz = GRID_HZ, learnS = 25, keepMs = 65000, record = false } = {}) {
  const tracker = createTileTracker({ w, h })
  const n = tracker.n, border = borderTiles(tracker.cols, tracker.rows)
  const T = [], U = [], O = [], X = []
  const isBorder = new Uint8Array(n)
  for (const k of border) isBorder[k] = 1
  const live = { t: [], v: [] }
  const mix = createCombiner(border), sideStep = createSway(isBorder)
  const follow = createFollower({ cols: tracker.cols, rows: tracker.rows, learnS, fs: gridHz }), spans = [], relearned = []
  let why = null
  let nextGrid = -Infinity, frames = [], held = 0
  let acc = new Float64Array(n), accN = 0, accOk = new Uint16Array(n)
  let weights = { w: new Float32Array(n), g: new Float32Array(n), beta: new Float32Array(n), share: NaN, used: 0, agree: NaN }

  return {
    tracker, border,
    get grid() { return { t: T, up: U, ok: O, sway: X, cols: tracker.cols, rows: tracker.rows } },
    get weights() { return weights },
    get why() { return why },
    spans, relearned,
    pushFrame(t, gray) {
      if (frames.length && t <= frames[frames.length - 1]) return null
      const r = tracker.push(gray)
      frames.push(t)
      while (frames.length && t - frames[0] > 3000) frames.shift()
      const sway = sideStep.push(r)
      const m = mix.push({ values: r.up, ok: r.ok, sway }, weights)
      held += 0.2 * ((weights.used ? m.held : 0) - held)
      if (weights.used) {
        live.t.push(t); live.v.push(m.v)
        if (live.t.length > 64 && t - live.t[0] > keepMs * 1.2) {
          const cut = live.t.findIndex(x => t - x <= keepMs)
          live.t.splice(0, cut); live.v.splice(0, cut)
        }
      }
      for (let k = 0; k < n; k++) { acc[k] += r.up[k]; accOk[k] += r.ok[k] }
      accN++
      if (t >= nextGrid) {
        const row = new Int16Array(n), okRow = new Uint8Array(n)     // average since the last grid sample
        for (let k = 0; k < n; k++) {
          row[k] = Math.max(-32767, Math.min(32767, Math.round(acc[k] / accN * 100)))
          okRow[k] = accOk[k] === accN ? 1 : 0
        }
        T.push(t); U.push(row); O.push(okRow); X.push(Number.isFinite(sway) ? Math.round(sway * 100) : null)
        acc = new Float64Array(n); accOk = new Uint16Array(n); accN = 0
        // from the schedule, not from this frame, so 15 or 24 frames a second still average 10 Hz
        nextGrid = t - nextGrid < 1000 / gridHz ? nextGrid + 1000 / gridHz : t + 1000 / gridHz
        if (!record && T.length > 2 * learnS * gridHz) {
          const cut = T.length - learnS * gridHz
          for (const a of [T, U, O, X]) a.splice(0, cut)
        }
        const f = follow.push({ t, up: row, ok: okRow, sway: X[X.length - 1] })
        if (f.relearned && weights.used) { relearned.push(t); if (relearned.length > 500) relearned.shift() }
        if (f.model) weights = f.model
        if (f.why && f.why === why) spans[spans.length - 1].t1 = t
        else if (f.why) { spans.push({ t0: t, t1: t, why: f.why }); if (spans.length > 500) spans.shift() }
        why = f.why
      }
      return { t, v: m.v, held: weights.used ? m.held : 0, ready: weights.used > 0, why }
    },
    history(windowMs = 30000) {
      const end = live.t[live.t.length - 1]
      let i = live.t.length
      while (i > 0 && end - live.t[i - 1] <= windowMs) i--
      const t = live.t.slice(i), v = live.v.slice(i)
      const m = v.reduce((a, b) => a + b, 0) / (v.length || 1)
      return { t, v: v.map(x => x - m) }
    },
    stats() {
      const span = frames.length > 1 ? (frames[frames.length - 1] - frames[0]) / 1000 : 0
      const s = Float64Array.from(this.history(15000).v).sort()
      const q = (p) => s[Math.floor((s.length - 1) * p)]
      return {
        fps: span > 0 ? (frames.length - 1) / span : NaN,
        sizePx: s.length > 40 ? q(0.95) - q(0.05) : NaN,
        share: weights.share, used: weights.used, agree: weights.agree, held,
      }
    },
  }
}
