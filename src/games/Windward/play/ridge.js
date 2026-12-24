// Six breaths as one ridge line. Pure. Heights read shares, so size never makes a
// bigger hill, and a kite that did not fit its plan is simply a different hill.

import { partsOf } from './flight.js'

const clamp01 = (x) => Math.max(0, Math.min(1, x))
const smooth = (x) => x * x * (3 - 2 * x)
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

export const BASE = 0.1

// -> { pts: [[x, y]], spans: [[x0, x1]] }, x and y from 0 to 1, y up. Each breath takes
// width by its length; the slots not flown yet stay level ground.
export function ridgeOf(kites, { seed = 1, slots = 6 } = {}) {
  const parts = kites.map(partsOf)
  const wholes = parts.map((p) => Math.min(16000, Math.max(3000, p.rest + p.in + p.pause + p.out)))
  const mean = wholes.length ? wholes.reduce((a, b) => a + b, 0) / wholes.length : 8000
  const widths = Array.from({ length: Math.max(slots, parts.length) }, (_, i) => wholes[i] ?? mean)
  const total = widths.reduce((a, b) => a + b, 0)
  const pts = [[0, BASE]]
  const spans = []
  let x = 0, n = 0
  const put = (px, py) => pts.push([px, clamp01(py + (hash(seed * 13 + ++n) - 0.5) * 0.03)])
  widths.forEach((ms, i) => {
    const w = ms / total
    const p = parts[i]
    spans.push([x, x + w])
    if (!p) { put(x + w, BASE); x += w; return }
    if (!(p.in > 0 && p.out > 0)) {                    // a kite let go early: a low rise
      for (let k = 1; k <= 6; k++) put(x + w * k / 6, BASE + 0.12 * Math.sin(Math.PI * k / 6))
      x += w; return
    }
    const whole = p.rest + p.in + p.pause + p.out
    const peak = 0.45 + 0.55 * clamp01((p.in / (p.in + p.out) - 0.3) / 0.4)
    let at = x
    const run = (share, steps, f) => {
      const span = w * share / whole
      for (let k = 1; k <= steps; k++) put(at + span * k / steps, f(k / steps))
      at += span
    }
    run(p.rest, 2, () => BASE)
    run(p.in, 6, (s) => BASE + (peak - BASE) * smooth(s))
    run(p.pause, 2, () => peak)
    run(p.out, 6, (s) => peak - (peak - BASE) * smooth(s))
    x += w
  })
  pts[pts.length - 1] = [1, BASE]
  return { pts, spans }
}

// The part of a ridge up to x (for drawing it in), ending exactly on x.
export function ridgeUpTo(pts, x) {
  const out = []
  for (let i = 0; i < pts.length; i++) {
    if (pts[i][0] <= x) { out.push(pts[i]); continue }
    const a = pts[i - 1] ?? pts[i]
    const f = pts[i][0] === a[0] ? 0 : (x - a[0]) / (pts[i][0] - a[0])
    out.push([x, a[1] + (pts[i][1] - a[1]) * f])
    break
  }
  return out
}
