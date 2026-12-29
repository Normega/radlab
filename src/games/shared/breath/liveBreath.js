// ── liveBreath.js ───────────────────────────────────────────────────────────
//
// Single breaths as they happen, from any movement trace with inhale up. Uses
// the same rule as breathEvents.js, one sample at a time, and says when it does
// not know. Pure, React-free. Tests: breathEvents.test.mjs
//
//   const live = createLiveBreath()
//   live.push(t, v, held, why) → state after this sample. why: null, or the reason
//                the signal cannot be used now (signalQuality.js). The breath under
//                way is then dropped, not finished, and nothing is counted.
//   live.state   'learning' | 'inhale' | 'exhale' | 'still' | 'unknown'
//   live.level   0-1, how full the current breath is (for drawing)
//   live.gaps    [[from, to]] ms, when it could not tell
//   live.breaths [{ on, peak, end, inhaleS, exhaleS, size }]   finished breaths
//
// The trace is smoothed with a 1.2 Hz low-pass (about 0.19 s behind). An inhale
// is confirmed once it reaches 30% of a normal breath, then dated back to where
// it began; level follows the smoothed trace, so it does not wait for that.

import { createBiquad } from './beltScopeSignal.js'
import { median } from './breathEvents.js'

export const LIVE_HZ = 20
const LAG_MS = 1000 * Math.SQRT2 / (2 * Math.PI * 1.2)   // the filter's own delay, taken off every logged time
const RISE = 0.3               // share of a normal breath that confirms a turn
const WINDOW_S = 3
const STILL_S = 3.5            // no movement for this long = still
const STILL_FRAC = 0.22
const JUMP = 1.7               // times a normal breath, within 0.4 s
const RECOVER_S = 1.2
const HELD_MIN = 0.55          // share of the tracked picture needed
const WAIT_S = 4               // no turn for this long: judge by the movement seen since
const STUCK_S = 12             // no turn for this long: look again at how big a breath is
const RELEARN_S = 16
const MIN_SIZE = 0.3           // px; regular movement smaller than this is not a breath

// Size of a steady up-and-down in y, or NaN: at least three turns of half its range.
function rhythmSize(y) {
  const s = Float64Array.from(y).sort(), r = s[Math.floor(s.length * 0.93)] - s[Math.floor(s.length * 0.07)]
  let lo = y[0], hi = y[0], dir = 0, turns = 0
  for (const v of y) {
    if (v < lo) lo = v
    if (v > hi) hi = v
    if (dir <= 0 && v - lo > 0.5 * r) { dir = 1; hi = v; turns++ }
    else if (dir >= 0 && hi - v > 0.5 * r) { dir = -1; lo = v; turns++ }
  }
  return turns >= 3 ? r : NaN
}

export function createLiveBreath({ learnS = 12, keepS = 90, minSize = MIN_SIZE } = {}) {
  const step = 1000 / LIVE_HZ
  let lp = createBiquad('lowpass', 1.2, LIVE_HZ)
  let prevT = null, prevV = 0, next = null
  const T = [], Y = []                         // smoothed trace on the 20 Hz grid
  let start = null, depth = NaN, sizes = []
  let dir = 0, from = 0, turn = null, badUntil = -Infinity, turnAt = 0, looked = 0
  let state = 'learning', reason = 'Learning your breathing', level = 0.5, lo = NaN, hi = NaN
  let cur = null, unknownMs = 0, totalMs = 0
  const breaths = [], gaps = []

  const range = (seconds) => {
    let a = Infinity, b = -Infinity
    for (let i = Math.max(0, Y.length - Math.round(seconds * LIVE_HZ)); i < Y.length; i++) { if (Y[i] < a) a = Y[i]; if (Y[i] > b) b = Y[i] }
    return b - a
  }
  function lose(t, why, recoverS = RECOVER_S) {
    badUntil = Math.max(badUntil, t + recoverS * 1000)
    state = 'unknown'; reason = why
    dir = 0; cur = null; turn = null; lo = NaN; hi = NaN
  }

  function gap(t) {
    const g = gaps[gaps.length - 1]
    if (g && t - g[1] <= 1.5 * step) g[1] = t
    else { gaps.push([t, t]); if (gaps.length > 400) gaps.shift() }
  }

  function sample(t, v, held, why) {
    const y = lp.step(v)
    T.push(t); Y.push(y)
    if (T.length > keepS * LIVE_HZ) { T.shift(); Y.shift(); from = Math.max(0, from - 1) }
    const i = Y.length - 1
    if (start == null) { start = t; from = 0 }
    totalMs += step
    if (!Number.isFinite(depth)) {
      if (why) { start = t; gap(t); return }                // learn the size of a breath from still sitting
      if (t - start < learnS * 1000) return
      const s = Float64Array.from(Y.slice(-learnS * LIVE_HZ)).sort()
      depth = s[Math.floor(s.length * 0.93)] - s[Math.floor(s.length * 0.07)]
      sizes = [depth]; from = i; state = 'still'; turnAt = t
      return
    }
    // A lean, or stillness, while learning gives a wrong size that no breath could
    // then correct. If nothing has turned for a while but something regular is
    // moving, take the size of that.
    if (t - turnAt > STUCK_S * 1000 && t - looked > 1000) {
      looked = t
      const size = rhythmSize(Y.slice(-RELEARN_S * LIVE_HZ))
      if (size >= minSize) { depth = size; sizes = [size]; turnAt = t; badUntil = -Infinity }
    }
    let A = Math.max(0.4 * depth, median(sizes)), eased = false
    if (i - from > WAIT_S * LIVE_HZ) {
      const seen = Math.max(0.4 * depth, range(WAIT_S))
      if (seen < A) { A = seen; eased = true }
    }
    const back = Math.max(0, i - Math.round(0.4 * LIVE_HZ))
    if (why) lose(t, why, 0.001)
    else if (held < HELD_MIN) lose(t, 'Lost sight of the shoulders')
    else if (Math.abs(y - Y[back]) > JUMP * Math.max(A, 0.7 * depth)) lose(t, 'Big movement')
    if (t < badUntil) { unknownMs += step; gap(t); from = i; return }
    if (state === 'unknown') { state = 'still'; from = i }

    // look for a turn
    const s = Math.max(from, i - WINDOW_S * LIVE_HZ)
    for (const want of dir === 0 ? [1, -1] : [-dir]) {
      let k = s
      for (let q = s; q <= i; q++) if (want * Y[q] <= want * Y[k]) k = q
      if (want * (y - Y[k]) <= RISE * A || i - from < 0.3 * LIVE_HZ) continue
      let on = k
      for (let q = k; q <= i; q++) if (want * (Y[q] - Y[k]) <= 0.1 * A) on = q
      on = Math.max(k, Math.round(on - 0.5 * (i - on)))   // back along the rise to where it left the baseline
      const at = T[on] - LAG_MS
      if (eased) sizes = [A]
      if (turn != null && dir !== 0) {
        sizes.push(Math.max(0.4 * A, Math.min(2 * Math.max(A, depth), Math.abs(Y[k] - turn))))
        if (sizes.length > 6) sizes.shift()
      }
      if (want > 0) {
        if (cur?.peak != null) {
          const b = { on: cur.on, peak: cur.peak, end: at, inhaleS: (cur.peak - cur.on) / 1000, exhaleS: (at - cur.peak) / 1000, size: cur.size / depth }
          breaths.push(b)
          if (breaths.length > 400) breaths.shift()
        }
        cur = { on: at, low: Y[k], peak: null, size: 0 }
      } else if (cur) { cur.peak = at; cur.size = Y[k] - cur.low }
      turn = Y[k]; dir = want; from = i; turnAt = t
      break
    }
    state = range(STILL_S) < STILL_FRAC * A ? 'still' : dir > 0 ? 'inhale' : dir < 0 ? 'exhale' : 'still'
    reason = ''
    // level: place within the last few breaths' lows and highs
    let a = Infinity, b = -Infinity
    for (let q = Math.max(0, i - 8 * LIVE_HZ); q <= i; q++) { if (Y[q] < a) a = Y[q]; if (Y[q] > b) b = Y[q] }
    if (b - a < 0.7 * A) { const m = (a + b) / 2; a = m - 0.35 * A; b = m + 0.35 * A }
    lo = Number.isFinite(lo) ? lo + 0.05 * (a - lo) : a
    hi = Number.isFinite(hi) ? hi + 0.05 * (b - hi) : b
    level = Math.max(0, Math.min(1, (y - lo) / Math.max(1e-6, hi - lo)))
  }

  return {
    push(t, v, held = 1, why = null) {
      if (prevT == null || t - prevT > 1500) {          // first sample, or a hole: start the filter again
        if (prevT != null && Number.isFinite(depth)) lose(t, 'Signal paused')
        lp = createBiquad('lowpass', 1.2, LIVE_HZ)
        prevT = t; prevV = v; next = Math.ceil(t / step) * step
        return state
      }
      while (next <= t) { const f = (next - prevT) / (t - prevT || 1); sample(next, prevV + (v - prevV) * f, held, why); next += step }
      prevT = t; prevV = v
      return state
    },
    get state() { return state },
    get reason() { return reason },
    get level() { return level },
    get breaths() { return breaths },
    get gaps() { return gaps },
    get depth() { return depth },
    get current() { return cur },
    get trace() { return { t: T, v: Y } },
    get unknownShare() { return totalMs ? unknownMs / totalMs : 0 },
    // breaths a minute over the last n finished breaths, and how even they are
    summary(count = 6) {
      const b = breaths.slice(-count).filter((x, i, a) => i === 0 || x.on - a[i - 1].end < 1500)
      if (b.length < 2) return { rate: NaN, ratio: NaN, evenness: NaN }
      const len = b.map(x => (x.end - x.on) / 1000), m = median(len)
      const dev = median(len.map(x => Math.abs(x - m)))
      return { rate: 60 / m, ratio: median(b.map(x => x.exhaleS / Math.max(0.2, x.inhaleS))), evenness: Math.max(0, 1 - 2 * dev / m) }
    },
  }
}
