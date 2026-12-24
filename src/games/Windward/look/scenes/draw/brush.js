// What every place is painted with: the hour's papers, and the paper tools bound to one canvas.

import {
  CREAM, INK, SHADOWS, STOCKS, band, circle, drawSheet, grainOver, grainTile, loop, normals, pin, printed,
  readGrain, resample, rng, sheet, strokeInk, trace,
} from '../../paper/index.js'
import { curve, spline } from '../curve.js'

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
export function mix(a, b, t) {
  const x = rgb(a), y = rgb(b)
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`
}

// Papers a place needs beyond the hour's stock, all mixed from that stock so nothing looks lit.
export function papers(hour) {
  const st = STOCKS[hour] ?? STOCKS.morning
  const night = st.dark, dusk = hour === 'dusk'
  const low = night || dusk
  const line = night ? '#10142a' : INK
  return {
    ...st, hour, night, low, line,
    core: night ? '#b9b7b8' : dusk ? '#f3e2d6' : CREAM,
    plank: [mix(st.wood, CREAM, night ? 0.05 : 0.12), st.wood, mix(st.wood, CREAM, night ? 0.1 : 0.24), mix(st.wood, line, 0.08)],
    post: mix(st.wood, line, 0.22),
    postLight: mix(st.wood, CREAM, night ? 0.12 : 0.2),
    roofDark: mix(st.roof, line, 0.25),
    slate: mix(night ? '#2b3150' : dusk ? '#4a4767' : '#5b6675', st.land[3], 0.18),
    white: night ? '#6b7291' : dusk ? '#dcc3c4' : mix('#efeadd', st.sky[2], 0.18),
    whiteDark: night ? '#59607f' : dusk ? '#c4a8b1' : mix('#d9d5c8', st.sky[0], 0.25),
    stone: ['#cbbfa9', '#b8ad9c', '#d8cdb8', '#a89f93'].map((c) => mix(c, night ? '#2c3353' : st.land[2], night ? 0.66 : dusk ? 0.5 : 0.22)),
    door: night ? '#141829' : dusk ? '#332f49' : '#3b3c47',
    leaf: night ? ['#3e4c70', '#48587f', '#344264'] : [mix(st.land[3], line, 0.12), mix(st.land[2], line, 0.06), mix(st.land[3], line, 0.3)],
    path: night ? '#5a6180' : mix(st.land[2], dusk ? '#e7b9a0' : '#f0dfb9', 0.72),
    brass: night ? '#b9954c' : dusk ? '#d99a45' : '#dfab45',
    sheet: night ? '#d9d3c6' : dusk ? '#f2e4d8' : CREAM,
    glow: '#f6cd6c', glowPale: '#fbe6ab',
    water: night ? ['#2f3a60', '#28325a'] : dusk ? ['#b77f95', '#8f7398'] : [mix(st.sky[0], '#5f93a6', 0.4), mix(st.sky[0], '#5f93a6', 0.62)],
    grassPale: night ? 'rgba(200, 206, 226, 0.26)' : dusk ? 'rgba(246, 226, 214, 0.36)' : 'rgba(246, 239, 224, 0.58)',
    grassDark: night ? 'rgba(10, 13, 28, 0.55)' : 'rgba(38, 42, 61, 0.36)',
    kiteCore: night ? '#e8e3d8' : CREAM,
  }
}

export function brush(ctx, { w, h, dpr, hour }) {
  const pal = papers(hour)
  const grain = grainTile({ dpr, tone: pal.night ? 'dark' : 'light' })
  const paperGrain = readGrain({ dpr })
  const none = false

  const b = {
    ctx, w, h, dpr, pal, grain, paperGrain,

    // Draw a thing in its own units, standing at (x, y).
    at(x, y, s, draw, turn = 0) {
      ctx.save()
      ctx.translate(x, y); if (turn) ctx.rotate(turn); ctx.scale(s, s)
      draw()
      ctx.restore()
    },

    // Land: control points as fractions of the picture, or a function of x.
    land(points, fill, seed, { rough = 5, lip = 5, shadow = SHADOWS.near, bottom = h + 24, x0 = 0, x1 = w, core = pal.core } = {}) {
      const top = typeof points === 'function' ? points : curve(points, w, h)
      drawSheet(ctx, band({ x0, x1, top, bottom, seed, rough, lip }), { fill, core, grain, shadow, seed })
      return top
    },
    torn(pts, fill, seed, { rough = 2.5, lip = 3, shadow = SHADOWS.flat, core = pal.core, step = 3 } = {}) {
      drawSheet(ctx, loop(pts, { seed, rough, lip, step }), { fill, core, grain, shadow, seed })
    },
    cut(pts, fill, { shadow = none, seed = 'cut', paper = grain } = {}) {
      drawSheet(ctx, { outer: pts, inner: pts }, { fill, grain: paper, shadow, seed })
    },
    // A board, a plank, a panel: x, y is its top left.
    board(x, y, bw, bh, fill, { seed = `${x}:${y}`, edge = 'cut', shadow = none, turn = 0, core, paper = grain } = {}) {
      ctx.save()
      ctx.translate(x + bw / 2, y + bh / 2); if (turn) ctx.rotate(turn)
      drawSheet(ctx, sheet(bw, bh, { seed, edge, x: -bw / 2, y: -bh / 2 }), { fill, core: core ?? pal.core, grain: paper, shadow, seed })
      ctx.restore()
    },
    ink(pts, width = 1.6, { alpha = 1, colour = pal.line, closed = false, seed = 'i', by = 0.4 } = {}) {
      strokeInk(ctx, pts, { width, alpha, colour, closed, seed: `${seed}:${pts[0][0].toFixed(0)}`, by })
    },
    // A plain hairline, for wires and strings where a wander would show.
    line(pts, width = 1.2, colour = pal.line, alpha = 1) {
      ctx.save()
      ctx.globalAlpha = alpha; ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
      trace(ctx, pts, false); ctx.stroke()
      ctx.restore()
    },
    print(pts, fill, seed, { off = [2, -1.6], width = 1.5, ink = pal.line } = {}) {
      printed(ctx, pts, { fill, ink, grain, seed, off, width })
    },
    dot(x, y, r, colour) { ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill() },
    pin: (x, y, r = 4, colour = '#c9544d') => pin(ctx, x, y, { r, colour }),

    // A path trodden up the hill: through the points, each [x, y, width].
    path(points, seed, { fill = pal.path, lip = 2, rough = 1.8 } = {}) {
      const mid = resample(spline(points.map(([x, y]) => [x, y])), 6)
      const ns = normals(mid)
      const widthAt = (i) => {
        const t = (i / (mid.length - 1)) * (points.length - 1), k = Math.min(points.length - 2, Math.floor(t))
        return points[k][2] + (points[k + 1][2] - points[k][2]) * (t - k)
      }
      // the paper lies flat on the slope, so a path running sideways looks thinner
      const side = (sign) => mid.map((p, i) => [p[0] + sign * ns[i][0] * widthAt(i) / 2, p[1] + sign * ns[i][1] * widthAt(i) * 0.24])
      const ring = [...side(1), ...side(-1).reverse()]
      drawSheet(ctx, loop(ring, { seed, rough, lip, step: 3 }), { fill, core: pal.core, grain, shadow: none, seed })
    },

    // Pale strokes and a few dark tufts between two ground lines.
    grass(top, bottom, seed, { every = 2600, size = 1, x0 = 0, x1 = w, tufts = 0.3, skip } = {}) {
      const f = (v) => (typeof v === 'function' ? v : () => v)
      const t = f(top), u = f(bottom), r = rng(`grass:${seed}`)
      let area = 0
      for (let x = x0; x < x1; x += 20) area += Math.max(0, u(x) - t(x)) * 20
      ctx.save()
      ctx.lineCap = 'round'
      const n = Math.round(area / (every * size * size))
      for (let i = 0; i < n; i++) {
        const x = x0 + r() * (x1 - x0), a = t(x) + 9 * size, z = u(x) - 5 * size
        const k = r(), y = a + (z - a) * k, len = (9 + r() * 16) * size * (0.7 + k * 0.5)
        if (z <= a || skip?.(x, y)) continue
        if (r() < tufts) {
          ctx.strokeStyle = pal.grassDark; ctx.lineWidth = 1.2 * size
          ctx.beginPath()
          for (const [dx, dy] of [[-3.4, -6], [-0.6, -8.5], [2.6, -7], [5, -4.6]]) { ctx.moveTo(x + dx * 0.4 * size, y); ctx.lineTo(x + dx * size, y + dy * size) }
          ctx.stroke()
        } else {
          ctx.strokeStyle = pal.grassPale; ctx.lineWidth = (1.3 + r() * 0.7) * size
          const bow = (1.5 + r() * 3) * size * (r() < 0.5 ? -1 : 1), tilt = (r() - 0.5) * 5 * size
          ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + len / 2, y - bow, x + len, y + tilt); ctx.stroke()
        }
      }
      ctx.restore()
    },

    // Three sheets of sky, each torn along its lower edge and lying over the next.
    sky(horizon, at = [0.32, 0.66], seed = 'sky') {
      ctx.fillStyle = pal.sky[2]; ctx.fillRect(0, 0, w, h)
      grainOver(ctx, null, grain)
      const big = Math.max(1, Math.min(w, h) / 420)
      for (const [i, f] of [[1, at[1]], [0, at[0]]]) {
        ctx.save()
        ctx.translate(0, horizon * f); ctx.scale(1, -1)
        drawSheet(ctx, band({ x1: w, top: (x) => Math.sin(x / (w * (0.16 + i * 0.05)) + i * 2) * 4 * big, bottom: h, seed: `${seed}${i}`, rough: 4 * big, lip: 5 * big }),
          { fill: pal.sky[i], core: pal.core, grain, shadow: SHADOWS.near, seed: `${seed}${i}` })
        ctx.restore()
      }
    },
    cloud(cx, cy, cw, seed, { fill = pal.cloud, shadow = SHADOWS.near, flat = 0.46 } = {}) {
      drawSheet(ctx, loop(cloudShape(cx, cy, cw, seed, flat), { seed, rough: cw * 0.016 + 0.6, lip: 0, step: 3 }), { fill, grain, shadow, seed })
    },
    sun(x, y, r) { printed(ctx, circle(x, y, r), { fill: pal.sun, grain, seed: 'sun', off: [r * 0.07, -r * 0.05], width: Math.max(1.4, r * 0.045), ink: pal.night ? '#8f8b80' : INK }) },
    stars(area, n, seed = 'stars') {
      const r = rng(seed)
      ctx.fillStyle = '#f2ead6'
      for (let i = 0; i < n; i++) {
        const x = area.x + r() * area.w, y = area.y + Math.pow(r(), 1.3) * area.h, d = (0.9 + r() * r() * 2.4) * Math.max(1, Math.min(w, h) / 480)
        ctx.globalAlpha = 0.6 + r() * 0.4
        ctx.beginPath(); ctx.moveTo(x, y - d * 1.5); ctx.lineTo(x + d * 0.7, y); ctx.lineTo(x, y + d * 1.5); ctx.lineTo(x - d * 0.7, y); ctx.fill()
      }
      ctx.globalAlpha = 1
    },
  }
  return b
}

// A cut cloud: a flat foot and three or four round heads, the middle one highest.
export function cloudShape(cx, cy, cw, seed, flat = 0.46) {
  const r = rng(`cloud:${seed}`)
  const ch = cw * flat
  const heads = [[-0.3, 0.42 + r() * 0.12, 0.2], [-0.04 + r() * 0.08, 0.82 + r() * 0.18, 0.25], [0.27, 0.46 + r() * 0.2, 0.22]]
  const foot = cy + ch / 2
  const top = (x) => heads.reduce((best, [hx, hh, hr]) => {
    const d = (x - (cx + hx * cw)) / (hr * cw)
    return Math.abs(d) < 1 ? Math.max(best, Math.pow(1 - d * d, 0.5) * hh * ch) : best
  }, 0)
  const pts = []
  for (let i = 0; i <= 44; i++) {
    const x = cx - cw / 2 + (cw * i) / 44
    pts.push([x, foot - Math.max(ch * 0.1, top(x))])
  }
  return [[cx - cw / 2, foot], ...pts, [cx + cw / 2, foot]]
}
