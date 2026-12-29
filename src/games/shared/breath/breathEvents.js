// ── breathEvents.js ─────────────────────────────────────────────────────────
//
// Single-breath detection and scoring, for any breathing trace (camera px or
// tag mg, inhale up). Pure, React-free; written for Camera Scope.
//
// The detector is a state machine with no high-pass filter: an inhale starts
// when the trace rises by a set share of recent breath size within a few
// seconds, an exhale when it falls by the same. Slow drift never moves that
// fast, so drift, long pauses and holds do not make breaths. When nothing has
// turned for a few seconds the share is taken of the movement seen since, so small
// breaths are found after large ones. Both signals go
// through the same code, so a difference between them is a difference in the
// signals.
//
// Tests: node src/games/shared/breath/breathEvents.test.mjs

import { lowpass0, filtfilt } from './cameraBreath.js'
import { createBandpass, covariance3, topEigen3 } from './beltScopeSignal.js'

export const EVENTS_VERSION = 'events-2.1'
export const EVENT_HZ = 20
export const SMOOTH_HZ = 0.8

const quantile = (a, q) => {
  if (!a.length) return NaN
  const s = Float64Array.from(a).sort()
  const p = (s.length - 1) * q, i = Math.floor(p)
  return i + 1 < s.length ? s[i] * (1 - (p - i)) + s[i + 1] * (p - i) : s[i]
}
export const median = (a) => quantile(a, 0.5)

// Irregular samples → a uniform grid from t0 to t1 (ms). bad = 1 where the
// nearest real samples are more than maxGapMs apart.
export function toGrid(t, v, t0, t1, fs = EVENT_HZ, maxGapMs = 1000) {
  const n = Math.max(0, Math.floor((t1 - t0) * fs / 1000) + 1)
  const y = new Float64Array(n), bad = new Uint8Array(n)
  let j = 0
  for (let i = 0; i < n; i++) {
    const g = t0 + i * 1000 / fs
    while (j + 1 < t.length && t[j + 1] < g) j++
    if (!t.length) { bad[i] = 1; continue }
    if (g <= t[0]) { y[i] = v[0]; bad[i] = t[0] - g > maxGapMs ? 1 : 0 }
    else if (j + 1 >= t.length) { y[i] = v[t.length - 1]; bad[i] = g - t[t.length - 1] > maxGapMs ? 1 : 0 }
    else {
      const dt = t[j + 1] - t[j], f = dt > 0 ? (g - t[j]) / dt : 0
      y[i] = v[j] * (1 - f) + v[j + 1] * f
      bad[i] = dt > maxGapMs ? 1 : 0
    }
  }
  return { t0, fs, y, bad }
}

// Typical breath size: median 5th-95th percentile range over 8 s stretches.
export function typicalDepth(y, fs) {
  const w = Math.round(8 * fs), r = []
  for (let i = 0; i + w <= y.length; i += Math.round(w / 2)) {
    const s = y.subarray ? y.subarray(i, i + w) : y.slice(i, i + w)
    r.push(quantile(s, 0.95) - quantile(s, 0.05))
  }
  return r.length ? median(r) : quantile(y, 0.95) - quantile(y, 0.05)
}

// Sharp movement: a change over 0.4 s well beyond a normal breath. Marks a
// second either side.
export function markJumps(y, fs, depth, factor = 1.6) {
  const L = Math.round(0.4 * fs), pad = Math.round(fs), bad = new Uint8Array(y.length)
  for (let i = L; i < y.length; i++) {
    if (Math.abs(y[i] - y[i - L]) > factor * depth) {
      for (let k = Math.max(0, i - L - pad); k <= Math.min(y.length - 1, i + pad); k++) bad[k] = 1
    }
  }
  return bad
}

// y uniform at fs, inhale up. depth = typical breath size from a reference
// stretch; the threshold never falls below frac * floor * depth, so the noise
// left in a hold cannot shrink it to nothing. After waitS without a turn, recent
// size gives way to the range seen in that time: otherwise only a detected breath
// could lower the threshold, and small breaths after large ones were never found.
// → { inhales: [i], exhales: [i], breaths: [{ on, peak, off, depth }] } in samples
export function detectBreaths(y, fs, { depth, bad = null, frac = 0.3, windowS = 3, floor = 0.5, waitS = 4 } = {}) {
  const w = Math.round(windowS * fs)
  const inhales = [], exhales = [], ev = []
  let recent = [depth], st = -1, last = 0, ext = null
  for (let i = 1; i < y.length; i++) {
    if (bad?.[i]) { last = i; ext = null; st = -1; ev.push({ type: 'break', i }); continue }
    const s = Math.max(last, i - w)
    let k = s
    const dir = st < 0 ? 1 : -1                       // looking for a rise, or a fall
    for (let q = s; q <= i; q++) if (dir * y[q] <= dir * y[k]) k = q
    const rise = dir * (y[i] - y[k])
    let A = Math.max(median(recent), floor * depth), eased = false
    if (i - last > waitS * fs) {
      let lo = Infinity, hi = -Infinity
      for (let q = i - Math.round(waitS * fs); q <= i; q++) { if (y[q] < lo) lo = y[q]; if (y[q] > hi) hi = y[q] }
      const seen = Math.max(floor * depth, hi - lo)
      if (seen < A) { A = seen; eased = true }
    }
    if (rise > frac * A && i - last > 0.3 * fs) {
      let on = k
      for (let q = k; q <= i; q++) if (dir * (y[q] - y[k]) <= 0.1 * A) on = q
      on = Math.max(k, Math.round(on - 0.5 * (i - on)))   // back along the rise to where it left the baseline
      if (dir > 0) { inhales.push(on); ev.push({ type: 'in', i: on, v: y[k] }) }
      else { exhales.push(on); ev.push({ type: 'ex', i: on, v: y[k] }) }
      if (eased) recent = [A]
      if (ext != null) {
        recent.push(Math.max(0.4 * A, Math.min(2 * Math.max(A, depth), Math.abs(y[k] - ext))))
        if (recent.length > 5) recent.shift()
      }
      ext = y[k]; st = -st; last = i
    }
  }
  const breaths = []
  for (let a = 0; a + 2 < ev.length; a++) {
    if (ev[a].type === 'in' && ev[a + 1].type === 'ex' && ev[a + 2].type === 'in') {
      breaths.push({ on: ev[a].i, peak: ev[a + 1].i, off: ev[a + 2].i, depth: ev[a + 1].v - ev[a].v })
    }
  }
  return { inhales, exhales, breaths }
}

// One-to-one matching of onsets (ms), closest pairs first.
export function matchOnsets(ref, test, tolMs) {
  const pairs = []
  ref.forEach((r, i) => test.forEach((c, j) => { const e = Math.abs(c - r); if (e <= tolMs) pairs.push({ i, j, e, d: c - r }) }))
  pairs.sort((a, b) => a.e - b.e)
  const R = new Set(), T = new Set(), out = []
  for (const p of pairs) if (!R.has(p.i) && !T.has(p.j)) { R.add(p.i); T.add(p.j); out.push(p) }
  return out.sort((a, b) => a.i - b.i)
}

// Shift (ms) of b against a, within ±maxMs, that lines them up best, and the
// correlation there. Positive = b is later. signed: also considers b upside down.
export function bestLag(a, b, fs, maxMs, { signed = false, minMs = -maxMs } = {}) {
  const lo = Math.round(minMs * fs / 1000), hi = Math.round(maxMs * fs / 1000)
  let best = { lagMs: 0, r: signed ? 0 : -Infinity }
  for (let L = lo; L <= hi; L++) {
    let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0
    for (let i = Math.max(0, -L); i < a.length && i + L < b.length; i++) {
      const x = a[i], z = b[i + L]
      n++; sa += x; sb += z; saa += x * x; sbb += z * z; sab += x * z
    }
    if (n < fs * 5) continue
    const den = Math.sqrt(Math.max(1e-12, (saa - sa * sa / n) * (sbb - sb * sb / n)))
    const r = (sab - sa * sb / n) / den
    if (signed ? Math.abs(r) > Math.abs(best.r) : r > best.r) best = { lagMs: L * 1000 / fs, r }
  }
  return best
}

// Tag x/y/z (mg) → one trace along the direction that moves most while
// breathing. The direction comes from [from, to) ms; drift is left in.
export function tagTrace(tag, from, to, fs = 10) {
  const t = tag.t
  if (t.length < 30) return null
  const ax = [tag.x, tag.y, tag.z].map(v => toGrid(t, v, from, to, fs).y)
  const bp = ax.map(a => filtfilt(a, () => createBandpass(fs)))
  const e = topEigen3(covariance3(bp[0], bp[1], bp[2], bp[0].length))
  if (!e.dir || !e.dir.every(Number.isFinite)) return null
  const mean = ax.map(a => a.reduce((s, v) => s + v, 0) / a.length)
  const v = t.map((_, i) => (tag.x[i] - mean[0]) * e.dir[0] + (tag.y[i] - mean[1]) * e.dir[1] + (tag.z[i] - mean[2]) * e.dir[2])
  return { t, v, dir: e.dir, share: e.share }
}

// Camera against tag over the last stretch, for the live view. Both get the same
// zero-delay smoothing. The tag's direction is taken from the camera here, so
// this shows timing and shape, not which way is up.
//   → { r, lagMs (+ = camera later), t, v (tag, right way up, in camera breath sizes) }
export function compareLive(cam, tag, seconds = 30) {
  const end = cam.t[cam.t.length - 1], from = end - seconds * 1000
  if (!(cam.t[0] <= from + 2000) || tag.t.length < 60 || tag.t[0] > from + 2000 || end - tag.t[tag.t.length - 1] > 2000) return null
  const tr = tagTrace(tag, from, end)
  if (!tr) return null
  const fs = EVENT_HZ, y = (s) => lowpass0(toGrid(s.t, s.v, from, end, fs).y, SMOOTH_HZ, fs)
  const c = y(cam), g = y(tr), m = bestLag(g, c, fs, 1000, { signed: true })
  const k = Math.sign(m.r) * typicalDepth(c, fs) / (typicalDepth(g, fs) || 1), mid = g.reduce((a, b) => a + b, 0) / g.length
  return { r: Math.abs(m.r), lagMs: m.lagMs, t: Array.from(g, (_, i) => from + i * 1000 / fs), v: Array.from(g, x => (x - mid) * k) }
}

// ── Scoring a guided session ────────────────────────────────────────────────
//
//   blocks  [{ id, kind, t0, t1, holds: [[t0, t1]], pacer: { t, v } | undefined }]
//   camera  { t, v } px, up = inhale by physics
//   tag     { t, x, y, z } mg, or null
//   → { blocks: [...], depth, polarity, lagMs, verdict }
//
// Everything is relative to the tag, which is itself unproven: agreement means
// "both see the same movement", not "correct".
const EDGE_MS = 1500

export function scoreSession({ blocks, camera, tag }) {
  const fs = EVENT_HZ
  const active = blocks.filter(b => b.kind === 'normal' || b.kind === 'paced')
  if (!active.length) return null
  const a0 = Math.min(...active.map(b => b.t0)), a1 = Math.max(...active.map(b => b.t1))
  const tr = tag ? tagTrace(tag, a0, a1) : null
  const sources = { cam: camera, tag: tr }
  const normal = blocks.find(b => b.kind === 'normal') || active[0]
  const paced = blocks.find(b => b.pacer && b.kind === 'paced')
  const s0 = Math.min(...blocks.map(b => b.t0)), s1 = Math.max(...blocks.map(b => b.t1))
  const at = (i) => s0 + i * 1000 / fs

  const prep = {}
  for (const key of ['cam', 'tag']) {
    const s = sources[key]
    if (!s || s.t.length < 30) continue
    const g = toGrid(s.t, s.v, s0, s1, fs)
    for (const t of s.lost || []) {
      const i = Math.round((t - s0) * fs / 1000)
      for (let q = Math.max(0, i - 3); q <= Math.min(g.bad.length - 1, i + 3); q++) g.bad[q] = 1
    }
    const whole = lowpass0(g.y, SMOOTH_HZ, fs)
    const cut = (b, a = whole) => {
      const i0 = Math.round((b.t0 - s0) * fs / 1000)
      return a.subarray(i0, i0 + Math.floor((b.t1 - b.t0) * fs / 1000) + 1)
    }
    // direction from the pacer: which way did the trace go on the in-breath?
    let polarity = 1, pacerR = NaN, pacerLagMs = NaN
    if (paced) {
      const y = cut(paced), p = toGrid(paced.pacer.t, paced.pacer.v, paced.t0, paced.t1, fs)
      const skip = Math.round(4 * fs)                           // settling in to the pacer
      const m = bestLag(p.y.subarray(skip), y.subarray(skip), fs, 2000, { signed: true, minMs: -1000 })
      pacerR = m.r; pacerLagMs = m.lagMs
      if (m.r < 0 && key === 'tag') polarity = -1            // the camera knows up from down; a wrong sign there is a fault to report
    }
    const depth = typicalDepth(cut(normal), fs)
    // The whole recording in one pass, as a live detector would meet it. Starting
    // afresh at each step hid that small breaths after large ones were missed.
    const y = whole.map(v => v * polarity), jump = markJumps(y, fs, depth)
    const bad = g.bad.map((v, i) => v | jump[i])
    prep[key] = { cut, polarity, depth, pacerR, pacerLagMs, y, bad, d: detectBreaths(y, fs, { depth, bad }) }
  }
  if (!prep.cam) return null

  const rows = blocks.map(b => {
    const row = { id: b.id, kind: b.kind, t0Ms: b.t0, t1Ms: b.t1, seconds: (b.t1 - b.t0) / 1000 }
    const det = {}
    for (const key of Object.keys(prep)) {
      const p = prep[key]
      det[key] = { y: p.cut(b, p.y), bad: p.cut(b, p.bad) }
    }
    const n = det.cam.y.length, here = (ms) => ms >= b.t0 && ms <= b.t1
    const both = new Uint8Array(n)
    for (let i = 0; i < n; i++) both[i] = det.cam.bad[i] | (det.tag ? det.tag.bad[i] : 0)
    row.unknownPct = 100 * both.reduce((a, v) => a + v, 0) / Math.max(1, n)
    const inside = (ms) => ms > b.t0 + EDGE_MS && ms < b.t1 - EDGE_MS && !both[Math.min(n - 1, Math.max(0, Math.round((ms - b.t0) * fs / 1000)))]
    const on = {}
    for (const key of Object.keys(det)) on[key] = prep[key].d.inhales.map(at).filter(here)
    row.camOnsets = on.cam; row.tagOnsets = on.tag || null
    row.camBreaths = prep.cam.d.breaths.map(x => ({ on: at(x.on), size: x.depth })).filter(x => here(x.on))
    row.camBad = Array.from(det.cam.bad)                      // 1 = the camera could not tell, at EVENT_HZ from t0Ms
    row.trace = {
      t: Array.from({ length: Math.floor(n / 2) }, (_, i) => b.t0 + 2 * i * 1000 / fs),
      cam: Array.from({ length: Math.floor(n / 2) }, (_, i) => det.cam.y[2 * i]),
      tag: det.tag ? Array.from({ length: Math.floor(n / 2) }, (_, i) => det.tag.y[2 * i]) : null,
      bad: Array.from({ length: Math.floor(n / 2) }, (_, i) => both[2 * i]),
    }
    row.camCount = on.cam.filter(inside).length
    if (b.holds?.length) {
      const during = (list) => list.filter(ms => b.holds.some(([h0, h1]) => ms > h0 + EDGE_MS && ms < h1 - 500)).length
      row.holdBreathsCam = during(on.cam)
      row.holdBreathsTag = on.tag ? during(on.tag) : null
    }
    if (on.tag && b.kind !== 'empty') {
      const lag = bestLag(det.tag.y, det.cam.y, fs, 1500)
      row.r = lag.r; row.lagMs = lag.lagMs
      const gaps = on.tag.slice(1).map((v, i) => v - on.tag[i])
      const period = gaps.length ? median(gaps) : 5000
      const tol = Math.max(800, Math.min(2500, 0.35 * period))
      const shift = Math.abs(lag.lagMs) < tol ? lag.lagMs : 0
      const pairs = matchOnsets(on.tag.map(v => v + shift), on.cam, tol)
      const hitT = new Set(pairs.map(p => p.i)), hitC = new Set(pairs.map(p => p.j))
      row.tagCount = on.tag.filter(inside).length
      row.missed = on.tag.filter((v, i) => inside(v) && !hitT.has(i)).length
      row.extra = on.cam.filter((v, i) => inside(v) && !hitC.has(i)).length
      row.matched = row.tagCount - row.missed
      const diffs = pairs.filter(p => inside(on.tag[p.i])).map(p => on.cam[p.j] - on.tag[p.i])
      row.onsetMs = diffs.length ? median(diffs) : NaN
      row.onsetAbsMs = diffs.length ? median(diffs.map(Math.abs)) : NaN
      row.periodMs = period
      const dur = []
      for (let q = 1; q < pairs.length; q++) {
        if (pairs[q].i === pairs[q - 1].i + 1 && pairs[q].j === pairs[q - 1].j + 1 && inside(on.tag[pairs[q].i])) {
          dur.push((on.cam[pairs[q].j] - on.cam[pairs[q - 1].j]) - (on.tag[pairs[q].i] - on.tag[pairs[q - 1].i]))
        }
      }
      if (dur.length >= 4) {
        const m = dur.reduce((s, v) => s + v, 0) / dur.length
        const sd = Math.sqrt(dur.reduce((s, v) => s + (v - m) ** 2, 0) / (dur.length - 1))
        row.durLoMs = m - 1.96 * sd; row.durHiMs = m + 1.96 * sd
      }
    }
    return row
  })

  // Camera direction must agree with physics (shoulders rise on the in-breath)
  return {
    version: EVENTS_VERSION,
    blocks: rows,
    // every breath start in the recording, so a step's scorer can see one that began just before it
    camera: { onsets: prep.cam.d.inhales.map(at), breaths: prep.cam.d.breaths.map(x => ({ on: at(x.on), size: x.depth })), depthPx: prep.cam.depth, polarity: prep.cam.polarity, pacerR: prep.cam.pacerR, pacerLagMs: prep.cam.pacerLagMs },
    tag: prep.tag ? { depthMg: prep.tag.depth, polarity: prep.tag.polarity, pacerR: prep.tag.pacerR, pacerLagMs: prep.tag.pacerLagMs, share: tr.share, dir: tr.dir } : null,
    checks: checks(rows),
  }
}

// The plan's go-or-stop list, applied to the still, seated blocks.
export function checks(rows) {
  const still = rows.filter(r => (r.kind === 'normal' || r.kind === 'paced') && Number.isFinite(r.tagCount))
  const sum = (k) => still.reduce((s, r) => s + r[k], 0)
  const out = []
  if (still.length) {
    const tagN = sum('tagCount'), hit = sum('matched'), extra = sum('extra')
    const found = tagN ? hit / tagN : NaN, real = hit + extra ? hit / (hit + extra) : NaN
    out.push({ id: 'found', label: 'Tag breaths the camera found', value: `${hit} of ${tagN}`, target: 'at least 90%', pass: found >= 0.9 })
    out.push({ id: 'real', label: 'Camera breaths the tag also saw', value: `${hit} of ${hit + extra}`, target: 'at least 90%', pass: real >= 0.9 })
    const share = Math.max(...still.map(r => r.onsetAbsMs / r.periodMs))
    out.push({ id: 'onset', label: 'Inhale start difference, median', value: Number.isFinite(share) ? `${Math.round(share * 100)}% of a breath` : 'not enough breaths', target: 'at most 10%', pass: share <= 0.1 })
    const nrm = still.find(r => r.kind === 'normal' && Number.isFinite(r.durLoMs))
    out.push({
      id: 'duration', label: 'Breath length difference, normal pace',
      value: nrm ? `${(nrm.durLoMs / 1000).toFixed(2)} to ${(nrm.durHiMs / 1000).toFixed(2)} s` : 'not enough breaths',
      target: 'within ±0.5 s', pass: !!nrm && nrm.durLoMs >= -500 && nrm.durHiMs <= 500,
    })
  }
  const hold = rows.find(r => r.kind === 'hold')
  if (hold) out.push({ id: 'hold', label: 'Camera breaths during holds', value: String(hold.holdBreathsCam), target: 'none', pass: hold.holdBreathsCam === 0 })
  const empty = rows.find(r => r.kind === 'empty')
  if (empty) out.push({ id: 'empty', label: 'Camera breaths from an empty chair', value: String(empty.camCount), target: 'none', pass: empty.camCount === 0 })
  return out
}
