// Edges as plain points. Torn means land, cut means something made.
// Every shape is { outer, inner }: outer is the whole piece with its cream core showing,
// inner is the printed face, set back from the torn sides. On a cut piece they are the same.

import { noise1, rng } from './rng.js'

const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1])

// Points every `step` px along a polyline.
export function resample(pts, step = 3, closed = false) {
  const src = closed ? [...pts, pts[0]] : pts
  const out = [src[0]]
  let carry = 0
  for (let i = 1; i < src.length; i++) {
    const a = src[i - 1], b = src[i]
    const len = dist(a, b)
    if (!len) continue
    let at = step - carry
    while (at <= len) {
      out.push([a[0] + (b[0] - a[0]) * at / len, a[1] + (b[1] - a[1]) * at / len])
      at += step
    }
    carry = len - (at - step)
  }
  if (closed) { if (dist(out.at(-1), out[0]) < step / 2) out.pop() } else if (dist(out.at(-1), src.at(-1)) > 0.01) out.push(src.at(-1))
  return out
}

function area(pts) {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length]
    a += p[0] * q[1] - q[0] * p[1]
  }
  return a / 2
}

// Unit normals. On an open line drawn left to right they point up the screen;
// on a closed loop they point outward.
export function normals(pts, closed = false) {
  const n = pts.length
  const sign = closed && area(pts) < 0 ? -1 : 1
  return pts.map((_, i) => {
    const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]
    const b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]
    const tx = b[0] - a[0], ty = b[1] - a[1]
    const len = Math.hypot(tx, ty) || 1
    return [sign * ty / len, sign * -tx / len]
  })
}

function roughness(seed, rough) {
  const slow = noise1(`${seed}:slow`), mid = noise1(`${seed}:mid`), fine = noise1(`${seed}:fine`)
  return (s) => rough * (0.5 * slow(s / 26) + 0.32 * mid(s / 7) + 0.18 * fine(s / 2.3))
}

// A torn edge: the line pushed in and out along its normals.
// `inward` keeps every point on the inside of the line, so nothing grows past its box.
export function tear(pts, { seed = 'tear', rough = 4, step = 3, closed = false, inward = false } = {}) {
  const line = resample(pts, step, closed)
  const ns = normals(line, closed)
  const d = roughness(seed, rough)
  return line.map((p, i) => {
    const s = i * step
    const by = inward ? -(d(s) + rough) / 2 : d(s)
    return [p[0] + ns[i][0] * by, p[1] + ns[i][1] * by]
  })
}

// The printed face along a torn edge: set back by up to `width`, unevenly, so the core shows.
export function setBack(pts, { seed = 'lip', width = 5, closed = false } = {}) {
  const ns = normals(pts, closed)
  const wide = noise1(`${seed}:wide`), fine = noise1(`${seed}:fine`)
  let s = 0
  return pts.map((p, i) => {
    if (i) s += dist(pts[i - 1], p)
    const u = Math.max(0, 0.5 + 0.55 * wide(s / 34) + 0.3 * fine(s / 6))
    const by = width * Math.min(1, 0.12 + u * u)
    return [p[0] - ns[i][0] * by, p[1] - ns[i][1] * by]
  })
}

// A strip of land. `top` is a height or a function of x; only the top is torn.
export function band({ x0 = 0, x1, top, bottom, seed = 'band', rough = 5, lip = 6, step = 3 }) {
  const f = typeof top === 'function' ? top : () => top
  const line = []
  for (let x = x0 - 12; x <= x1 + 12; x += 8) line.push([x, f(x)])
  const outerTop = tear(line, { seed, rough, step })
  const innerTop = lip ? setBack(outerTop, { seed, width: lip }) : outerTop
  const close = [[x1 + 12, bottom], [x0 - 12, bottom]]
  return { outer: [...outerTop, ...close], inner: [...innerTop, ...close] }
}

// A closed piece torn all the way round: clouds, a sun, a patch of field.
export function loop(pts, { seed = 'loop', rough = 3, lip = 4, step = 3 } = {}) {
  const outer = tear(pts, { seed, rough, step, closed: true })
  return { outer, inner: lip ? setBack(outer, { seed, width: lip, closed: true }) : outer }
}

export function circle(cx, cy, r, n = 48) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
  })
}

// A cloud outline: a flat base with a few humps over it.
export function cloud(cx, cy, w, h, { seed = 'cloud', humps = 3 } = {}) {
  const r = rng(seed)
  const pts = []
  const base = cy + h / 2
  const sizes = Array.from({ length: humps }, (_, i) => 0.55 + 0.45 * (i === Math.floor(humps / 2) ? 1 : r()))
  for (let i = 0; i < humps; i++) {
    const hx = cx - w / 2 + (w * (i + 0.5)) / humps
    const rx = (w / humps) * 0.62, ry = h * sizes[i]
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI - (k / 8) * Math.PI
      pts.push([hx + Math.cos(a) * rx, base - Math.sin(a) * ry])
    }
  }
  return [[cx - w / 2, base], ...pts, [cx + w / 2, base]]
}

const EDGE = {
  torn: { rough: 5, lip: 5, step: 3 },
  deckle: { rough: 1.6, lip: 0, step: 2 },
  cut: { rough: 0, lip: 0, step: 0 },
}

// A rectangular sheet. `edge` is 'torn', 'deckle' or 'cut', or one of them per side.
// Torn and deckle sides only ever move inward, so the sheet stays inside w by h.
export function sheet(w, h, { seed = 'sheet', edge = 'deckle', x = 0, y = 0 } = {}) {
  const kinds = typeof edge === 'string' ? { top: edge, right: edge, bottom: edge, left: edge } : { top: 'cut', right: 'cut', bottom: 'cut', left: 'cut', ...edge }
  const r = rng(`${seed}:corners`)
  const j = () => (r() - 0.5) * 1.6
  const sides = [
    ['top', [x, y], [x + w, y]],
    ['right', [x + w, y], [x + w, y + h]],
    ['bottom', [x + w, y + h], [x, y + h]],
    ['left', [x, y + h], [x, y]],
  ]
  const outer = [], inner = []
  for (const [name, a, b] of sides) {
    const kind = EDGE[kinds[name]] ?? EDGE.cut
    if (!kind.rough) {
      // scissors: straight, with corners a hair off square and one slight change of angle
      const mid = 0.3 + r() * 0.4
      const nx = (b[1] - a[1]) / (dist(a, b) || 1), ny = -(b[0] - a[0]) / (dist(a, b) || 1)
      const off = -Math.abs(j()) * 0.6
      const pts = [[a[0] - nx * Math.abs(j()) * 0.5, a[1] - ny * Math.abs(j()) * 0.5],
        [a[0] + (b[0] - a[0]) * mid + nx * off, a[1] + (b[1] - a[1]) * mid + ny * off]]
      outer.push(...pts); inner.push(...pts)
      continue
    }
    const torn = tear([a, b], { seed: `${seed}:${name}`, rough: kind.rough, step: kind.step, inward: true })
    torn.pop()
    outer.push(...torn)
    inner.push(...(kind.lip ? setBack(torn, { seed: `${seed}:${name}`, width: kind.lip }) : torn))
  }
  return { outer, inner }
}

// An ink line is nearly straight: a slow wander of well under a pixel.
export function wobble(pts, { seed = 'ink', by = 0.6, step = 4, closed = false } = {}) {
  const line = resample(pts, step, closed)
  const ns = normals(line, closed)
  const slow = noise1(`${seed}:w`)
  return line.map((p, i) => {
    const d = by * slow((i * step) / 28)
    return [p[0] + ns[i][0] * d, p[1] + ns[i][1] * d]
  })
}

// Short marks across a line from a to b: a sewn seam. Returns [[x1, y1, x2, y2], ...].
export function stitches(a, b, { gap = 10, len = 8, lean = 0.45, inset = 6 } = {}) {
  const total = dist(a, b)
  if (total < inset) return []
  const n = Math.max(1, Math.floor((total - inset) / gap))
  const ux = (b[0] - a[0]) / total, uy = (b[1] - a[1]) / total
  const out = []
  for (let i = 0; i < n; i++) {
    const s = inset + (n === 1 ? (total - inset) / 2 : (i * (total - inset - 2)) / (n - 1 || 1))
    const cx = a[0] + ux * s, cy = a[1] + uy * s
    const dx = (-uy + ux * lean) * len / 2, dy = (ux + uy * lean) * len / 2
    out.push([cx - dx, cy - dy, cx + dx, cy + dy])
  }
  return out
}

// An SVG path for the same points.
export function toD(pts, closed = true) {
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('') + (closed ? 'Z' : '')
}
