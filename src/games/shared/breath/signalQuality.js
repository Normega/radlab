// ── signalQuality.js ────────────────────────────────────────────────────────
//
// When can the camera be believed, and which tiles breathe right now? Pure,
// React-free. One rule for the live view and for scoring, so both leave out the
// same moments. Tests: node src/games/shared/breath/signalQuality.test.mjs
//
//   const f = createFollower({ cols, rows, model })
//   f.push({ t, up, ok, sway }) → { flag, why, model, relearned }   ~10 times a second
//
// up is in 1/100 px, as in the stored grid. flag marks movement at this sample.
// why is null, or what to say while the signal cannot be used:
//   'Moving'         a flag within the last SETTLE_MS
//   'Recalibrating'  the person has moved and the old tiles no longer fit
//   'Not sure'       no flag, but the tiles are not moving together as in a breath
//
// Movement shows in two ways. The tiles that breathe lose their patch: breathing
// almost never does that, and a hand, a lean or a turn does it to many at once.
// (All tiles together would also catch people walking behind.) And parts of the
// person that do not breathe (the head, in a nod) move by a breath or more. Only
// the columns in front of the person count for that: whoever passes behind shows
// at the sides. Tiles are learned again only from a stretch with neither; the very
// first time there is nothing to compare with, so any 8 s will do.
//
// Both cut-offs were chosen on 2026-12-29 from nine recordings of one person, and
// have not been tested on a recording they were not chosen on. In clean paced
// breathing the first stayed under 0.16 and the second under 0.55; people passing
// behind reached 0.06 and 0.9. Most movements asked for passed one or the other
// by a wide margin (0.3 to 1, and 2 to 5); small hand movements passed neither.
//
// quality-1.0 was then tested on two new recordings. Changing position passed;
// Moving did not: trusted again 0.7 s after a movement, the person settling back
// gave a false breath in a hold and a late one. Hence SETTLE_MS, chosen on all
// eleven recordings (2 and 2.5 s did equally well) and not yet tested on a new one.

import { GRID_HZ, borderTiles, createShake, learnFromGrid, looksLikeBreathing } from './cameraBreath.js'

export const QUALITY_VERSION = 'quality-1.1'
export const LOST_SHARE = 0.2        // share of the breathing tiles that lost their patch
export const OTHER_SIZE = 1.2        // breath sizes moved in LAG_MS by tiles that do not breathe
export const PAD_MS = 700            // left out before a flag
export const SETTLE_MS = 2000        // and after it, while the person settles
export const CLEAN_S = 10            // clean signal needed to learn the tiles again
const FIRST_S = 8                    // and to learn them the first time
const LAG_MS = 500
const USUAL_S = 10                   // a usual tile was tracked for 80% of this long
const USUAL_SHARE = 0.8
const MIN_SHARE = 0.65               // of the movement in new tiles, that one shared pattern must explain
const FIT_S = 3
const FIT_MIN = 0.35                 // share of the movement in FIT_S that the breathing pattern must explain
const FIT_MOVES = 0.12               // breath sizes; less movement than this says nothing about fit

//   model    tiles to start from (learnWeights), or null to learn them here
//   rolling  true: keep learning from the last learnS of clean signal, for a live
//            view. false: learn again only after a movement, for scoring.
export function createFollower({ cols, rows, model = null, learnS = 25, rolling = true, fs = GRID_HZ }) {
  const n = cols * rows, border = borderTiles(cols, rows), isBorder = new Uint8Array(n), room = createShake(border, 0.01)
  for (const k of border) isBorder[k] = 1
  const T = [], U = [], O = [], X = [], H = []                  // recent samples; H = shake
  const seen = new Uint16Array(n), usualLen = Math.round(USUAL_S * fs)
  const change = new Float64Array(n)
  let middle = 0, reach = 0                                     // columns of the person: the middle of the tiles that breathe, and their spread
  let lastFlag = -Infinity, moved = false, tried = -Infinity, fits = []

  function adopt(next) {
    model = next
    let a = 0, b = 0
    for (let k = 0; k < n; k++) { a += next.w[k] * (k % cols); b += next.w[k] * (k % cols) ** 2 }
    middle = a; reach = Math.sqrt(Math.max(0, b - a * a))
  }
  if (model) adopt(model)

  function learn(t) {
    const need = (model ? CLEAN_S : FIRST_S) * 1000, since = Math.max(lastFlag + SETTLE_MS, t - learnS * 1000)
    let from = T.length
    while (from > 0 && T[from - 1] >= since) from--
    if (from >= T.length || t - T[from] < need - 1500 / fs) return false
    const next = learnFromGrid({ up: U.slice(from), ok: O.slice(from), sway: X.slice(from) }, cols, rows, fs)
    if (!looksLikeBreathing(next) || (moved && !(next.share >= Math.min(MIN_SHARE, model.share)))) return false
    adopt(next)
    if (t - T[from] >= (learnS - 1) * 1000 || rolling) moved = false     // after a move, go on until there is a full stretch
    return true
  }

  // Share of the movement of the typical breathing tile, over the last FIT_S, that
  // the shared breath explains; null with too little movement or time to say. The
  // breath and the share are both middles, so a few disturbed tiles do not count.
  function explained(t) {
    const m = model, k = []
    for (let q = 0; q < n; q++) if (m.w[q]) k.push(q)
    const d = Float32Array.from(k, q => change[q])
    const step = middleOf(k.map((q, i) => [d[i] / m.g[q], m.w[q] * Math.abs(m.g[q])]).filter(x => Number.isFinite(x[0])))
    fits.push({ t, m, k, d, step })
    while (t - fits[0].t > FIT_S * 1000 || fits[0].m !== m) fits.shift()      // new tiles start afresh
    if (fits.length <= fs) return null
    let size = 0, count = 0
    const share = []
    k.forEach((q, i) => {
      let all = 0, off = 0, c = 0
      for (const f of fits) if (!Number.isNaN(f.d[i])) { all += f.d[i] ** 2; off += (f.d[i] - m.g[q] * f.step) ** 2; c++ }
      if (c < fits.length / 2) return
      share.push([1 - off / (all || 1), m.w[q]]); size += m.w[q] * all / c; count += m.w[q]
    })
    if (!count || Math.sqrt(size / count) < FIT_MOVES * m.sizePx) return null
    return middleOf(share)
  }

  return {
    get model() { return model },
    push({ t, up, ok, sway = null }) {
      T.push(t); U.push(up); O.push(ok); X.push(sway); H.push(room.push(up, ok))
      const i = T.length - 1
      for (let k = 0; k < n; k++) seen[k] += ok[k]
      if (i >= usualLen) { const old = O[i - usualLen]; for (let k = 0; k < n; k++) seen[k] -= old[k] }
      let j = i
      while (j > 0 && t - T[j] < LAG_MS) j--
      let flag = false, fit = null
      if (t - T[j] >= 0.8 * LAG_MS && i >= 2 * fs) {
        const had = Math.min(usualLen, i + 1), other = [], dh = H[i] - H[j]
        const sway = X[i] != null && X[j] != null ? (X[i] - X[j]) / 100 : 0
        let usual = 0, lost = 0                // usual, lost: of the tiles that breathe
        for (let k = 0; k < n; k++) {
          if (isBorder[k]) continue
          const both = ok[k] && O[j][k]
          if (seen[k] > USUAL_SHARE * had && model?.w[k]) { usual++; if (!both) lost++ }
          if (!both) { change[k] = NaN; continue }
          change[k] = (up[k] - U[j][k] - dh) / 100
          if (!model) continue
          if (model.w[k]) change[k] -= model.beta[k] * sway
          else if (Math.abs(k % cols - middle) <= reach) other.push(Math.abs(change[k]))
        }
        flag = usual > 0 && lost > LOST_SHARE * usual
        if (other.length > 3) {
          other.sort((p, q) => p - q)
          flag ||= other[Math.floor(0.75 * (other.length - 1))] > OTHER_SIZE * model.sizePx
        }
        if (model) fit = explained(t)
      }
      if (flag) { lastFlag = t; moved = true; fits = []; tried = t }
      const moving = t - lastFlag <= SETTLE_MS
      let relearned = false
      if (!moving && t - tried >= (model ? 2000 : 1000) && (!model || rolling || moved)) { tried = t; relearned = learn(t) }
      if (T.length > 2 * learnS * fs + usualLen) for (const q of [T, U, O, X, H]) q.splice(0, learnS * fs)
      let why = moving ? 'Moving' : null
      if (!moving && fit != null && fit < FIT_MIN) why = moved ? 'Recalibrating' : 'Not sure'
      return { flag, why, model, relearned }
    },
  }
}

// Weighted median of [value, weight] pairs.
function middleOf(list) {
  list.sort((a, b) => a[0] - b[0])
  let half = 0, s = 0
  for (const x of list) half += x[1] / 2
  for (const x of list) { s += x[1]; if (s >= half) return x[0] }
  return NaN
}

// Times (ms) to leave out, after the fact: every sample from PAD_MS before
// a flag to SETTLE_MS after it, and those the follower could not use, with the FIT_S of samples
// that told it so.
export function censored(t, steps) {
  const out = []
  const misfit = (f) => f.why === 'Recalibrating' || f.why === 'Not sure'
  let next = 0, last = -Infinity, ahead = 0
  for (let i = 0; i < t.length; i++) {
    if (ahead < i) ahead = i
    while (ahead < t.length && !(misfit(steps[ahead]) && !misfit(steps[ahead - 1] ?? {}))) ahead++      // the next time it starts not to fit
    if (steps[i].flag) last = t[i]
    if (next < i) next = i
    while (next < t.length && !steps[next].flag) next++
    if (steps[i].why || t[i] - last <= SETTLE_MS || (next < t.length && t[next] - t[i] <= PAD_MS) || (ahead < t.length && t[ahead] - t[i] <= FIT_S * 1000)) out.push(t[i])
  }
  return out
}
