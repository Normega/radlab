// Cutting the puppets' pieces out of paper. Used once per piece, when it is baked.
// A piece is drawn in its own bone's units, with its split pin at 0, 0.

import { CREAM, INK, grainOver, trace } from '../paper/index.js'

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
export const blendHex = (a, b, t) => {
  const x = hex(a), y = hex(b)
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

// An hour is a different stock of the same papers, never a light shone on them.
const HOUR_STOCK = {
  morning: null,
  noon: ['#fff1c2', 0.07],
  overcast: ['#9aa2a8', 0.2],
  dusk: ['#6f5f93', 0.24],
  night: ['#272d4b', 0.4],
}
export const stock = (colour, hour) => {
  const h = HOUR_STOCK[hour]
  return h ? blendHex(colour, h[0], h[1]) : colour
}

// A closed outline through the points. A point written [x, y, 1] is a corner the scissors turned at.
export function round(pts, n = 5) {
  const out = []
  const N = pts.length
  const tan = (i) => {
    const p = pts[(i + N) % N]
    if (p[2]) return [0, 0]
    const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N]
    return [(b[0] - a[0]) * 0.5, (b[1] - a[1]) * 0.5]
  }
  for (let i = 0; i < N; i++) {
    const p0 = pts[i], p1 = pts[(i + 1) % N]
    const m0 = tan(i), m1 = tan(i + 1)
    const steps = p0[2] && p1[2] ? 1 : n
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t
      const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2
      out.push([h00 * p0[0] + h10 * m0[0] + h01 * p1[0] + h11 * m1[0], h00 * p0[1] + h10 * m0[1] + h01 * p1[1] + h11 * m1[1]])
    }
  }
  return out
}

export const oval = (cx, cy, rx, ry, n = 22) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2
  return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]
})
export const box = (x0, y0, x1, y1) => [[x0, y0, 1], [x1, y0, 1], [x1, y1, 1], [x0, y1, 1]]
export const flipX = (pts) => pts.map(([x, y, c]) => [-x, y, c]).reverse()

// The printed patterns, one per teacher, so no two are told apart by colour alone.
const PRINTS = {
  hatch(ctx, b, gap = 5) {
    for (let x = b[0] - (b[3] - b[1]); x < b[2]; x += gap) { ctx.moveTo(x, b[3]); ctx.lineTo(x + (b[3] - b[1]), b[1]) }
  },
  pin(ctx, b, gap = 4) {
    for (let x = b[0] + gap / 2; x < b[2]; x += gap) { ctx.moveTo(x, b[1]); ctx.lineTo(x, b[3]) }
  },
  bands(ctx, b, gap = 7) {
    for (let y = b[1] + gap / 2; y < b[3]; y += gap) { ctx.moveTo(b[0], y); ctx.lineTo(b[2], y) }
  },
  check(ctx, b, gap = 9) {
    for (let y = b[1] + gap / 2; y < b[3]; y += gap) { ctx.moveTo(b[0], y); ctx.lineTo(b[2], y) }
    for (let x = b[0] + gap / 2; x < b[2]; x += gap) { ctx.moveTo(x, b[1]); ctx.lineTo(x, b[3]) }
  },
}

const span = (line) => {
  const xs = line.map((p) => p[0]), ys = line.map((p) => p[1])
  return Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
}

// The tools a piece is given. mode: 'full', 'far' (flat, a little paler, no fine lines) or 'ink' (solid black).
export function cutter(ctx, { mode = 'full', hour = 'morning', grain, unit = 1, haze = null, seed = 'p' }) {
  const shapes = []
  let count = 0
  const px = 1 / unit                                       // one CSS px in rig units
  const colour = (c) => {
    if (mode === 'ink') return '#14151c'
    const s = stock(c, hour)
    return haze ? blendHex(s, haze, 0.2) : s
  }
  const night = hour === 'night'
  const lineColour = night ? '#12152a' : INK
  const g = {
    mode, px,
    fine: mode === 'full',
    colour,
    // one cut piece of paper. opts: print ('hatch' | 'bands' | 'check' | 'dots'), printColour, gap, edge (false for none), raw (points already final)
    cut(pts, fill, opts = {}) {
      const line = opts.raw ? pts : round(pts, opts.n ?? 5)
      if (opts.shadow !== false) shapes.push(line)
      ctx.fillStyle = colour(fill)
      ctx.globalAlpha = opts.alpha ?? 1
      trace(ctx, line); ctx.fill()
      ctx.globalAlpha = 1
      if (mode === 'ink') return line
      if (opts.print) g.print(line, opts.print, opts.printColour ?? blendHex(fill, INK, 0.3), opts.gap, opts.printWidth)
      if (mode === 'full') {
        grainOver(ctx, line, grain, { seed: `${seed}:${count++}` })
        // a larger piece shows the grain of its print as well as the paper's
        if (span(line) > 26) grainOver(ctx, line, grain, { seed: `${seed}:print:${count}`, alpha: 0.85 })
        if (opts.edge !== false) {
          // the cut edge: the cream core of the sheet, then the fine dark line the blade leaves
          ctx.save()
          ctx.lineJoin = 'round'
          trace(ctx, line); ctx.clip()
          ctx.strokeStyle = stock(blendHex(fill, CREAM, 0.62), hour)
          ctx.lineWidth = Math.max(2.3, px * 2.7)
          ctx.globalAlpha = 0.8
          trace(ctx, line); ctx.stroke()
          ctx.restore()
          ctx.save()
          ctx.lineJoin = 'round'
          ctx.strokeStyle = stock(blendHex(fill, INK, opts.edge ?? 0.62), hour)
          ctx.lineWidth = Math.max(0.5, px * 0.8)
          trace(ctx, line); ctx.stroke()
          ctx.restore()
        }
      }
      return line
    },
    print(line, kind, c, gap, width = 1.3) {
      if (mode === 'ink') return
      const xs = line.map((p) => p[0]), ys = line.map((p) => p[1])
      const b = [Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1]
      ctx.save()
      trace(ctx, line); ctx.clip()
      if (kind === 'dots') {
        const step = gap ?? 7
        ctx.fillStyle = colour(c)
        let row = 0
        for (let y = b[1] + step / 2; y < b[3]; y += step * 0.86, row++) {
          for (let x = b[0] + (row % 2 ? step / 2 : 0); x < b[2]; x += step) { ctx.beginPath(); ctx.arc(x, y, Math.max(width, px * 0.8), 0, 7); ctx.fill() }
        }
      } else {
        ctx.strokeStyle = colour(c)
        ctx.lineWidth = Math.max(width, px * 0.8)
        ctx.beginPath()
        PRINTS[kind](ctx, b, gap)
        ctx.stroke()
      }
      ctx.restore()
    },
    // a drawn line: ink unless told otherwise. Left out of the far figure unless far: true.
    line(pts, { width = 1.1, colour: c = null, far = false, dash = null, alpha = 0.9, closed = false } = {}) {
      if (mode === 'ink' || (mode === 'far' && !far)) return
      ctx.save()
      ctx.strokeStyle = c ? colour(c) : lineColour
      ctx.globalAlpha = alpha
      ctx.lineWidth = Math.max(width, px * 0.85)
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'
      if (dash) ctx.setLineDash(dash)
      trace(ctx, pts, closed); ctx.stroke()
      ctx.restore()
    },
    dot(x, y, r, fill = null, { far = false, alpha = 1 } = {}) {
      if (mode === 'ink' || (mode === 'far' && !far)) return
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.fillStyle = fill ? colour(fill) : lineColour
      ctx.beginPath(); ctx.arc(x, y, Math.max(r, px * 0.75), 0, 7); ctx.fill()
      ctx.restore()
    },
    // the split pin a piece turns on
    pin(x = 0, y = 0, r = 2.1) {
      if (mode !== 'full') return
      ctx.save()
      ctx.fillStyle = 'rgba(38, 42, 61, 0.3)'
      ctx.beginPath(); ctx.arc(x + 0.4, y + 0.7, r, 0, 7); ctx.fill()
      ctx.fillStyle = stock('#d9a441', hour)
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill()
      ctx.strokeStyle = lineColour; ctx.lineWidth = Math.max(0.5, px * 0.7); ctx.stroke()
      ctx.fillStyle = night ? 'rgba(255, 255, 255, 0.25)' : 'rgba(255, 255, 255, 0.55)'
      ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.32, 0, 7); ctx.fill()
      ctx.restore()
    },
    cream: CREAM,
    shapes,
  }
  return g
}
