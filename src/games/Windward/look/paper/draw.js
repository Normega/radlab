// Drawing on a canvas with the paper tools. Everything here is for baking: call it once
// at the device's size and keep the picture. Nothing here belongs in a frame loop.

import { noise2, rng } from './rng.js'
import { wobble } from './edges.js'
import { CREAM, INK, PENCIL, SHADOWS } from './stocks.js'

const scaleOf = (ctx) => Math.hypot(ctx.getTransform().a, ctx.getTransform().b) || 1

// A canvas w by h CSS px, drawn at the device's density. draw(ctx, { w, h, dpr }).
export function bake(w, h, draw, { dpr = deviceDensity(), canvas } = {}) {
  const c = canvas ?? document.createElement('canvas')
  c.width = Math.max(1, Math.round(w * dpr))
  c.height = Math.max(1, Math.round(h * dpr))
  const ctx = c.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  draw(ctx, { w, h, dpr })
  return c
}

// Whole steps only, and never above 2: a third step costs memory that nobody sees.
export function deviceDensity() {
  const d = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
  return Math.max(1, Math.min(2, Math.round(d * 2) / 2))
}

const urls = new Map()
// A baked canvas as an image address, made once per key.
export function bakedURL(key, make) {
  if (!urls.has(key)) {
    urls.set(key, new Promise((resolve) => {
      make().toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : ''), 'image/png')
    }))
  }
  return urls.get(key)
}

const tiles = new Map()
// A square of paper grain that repeats without a seam, in device pixels.
// It lightens and darkens by a few percent each way and has no lone dark specks,
// which is what keeps it reading as paper on a dim, low-density screen.
// blotch: the large soft mottling. Scenery and page stock keep a little (1); anything people
// read from takes none (0, or grainTile.read), because behind text it looks like smudges.
export function grainTile({ dpr = deviceDensity(), tone = 'light', strength = 1, seed = 'grain', size = 192, blotch = 1 } = {}) {
  const key = `${dpr}|${tone}|${strength}|${seed}|${size}|${blotch}`
  if (tiles.has(key)) return tiles.get(key)
  const cell = dpr >= 2 ? 2 : 1                    // one grain is about 1 CSS px at every density
  const n = Math.round((size * dpr) / cell)
  const px = n * cell
  const c = document.createElement('canvas')
  c.width = c.height = px
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(px, px)
  const r = rng(seed)
  const cells = Math.max(4, Math.round(n / 14))
  const mottle = noise2(`${seed}:mottle`, cells)
  const pulp = noise2(`${seed}:pulp`, cells * 6)
  const v = new Float32Array(n * n)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const speck = r() + r() + r() - 1.5                                   // bell-shaped, so strong specks are rare
      v[y * n + x] = 0.72 * speck + blotch * 0.05 * mottle((x / n) * cells, (y / n) * cells) + blotch * 0.2 * pulp((x / n) * cells * 6, (y / n) * cells * 6)
    }
  }
  // fibres: short pale curls, a few faint dark ones
  for (let f = 0; f < Math.round((n * n) / 900); f++) {
    let x = r() * n, y = r() * n, a = r() * Math.PI * 2
    const len = 5 + r() * 14, lift = r() < 0.8 ? 0.55 : -0.3
    for (let s = 0; s < len; s++) {
      const i = (((Math.round(y) % n) + n) % n) * n + (((Math.round(x) % n) + n) % n)
      v[i] += lift * (1 - Math.abs(s / len - 0.5))
      a += (r() - 0.5) * 0.7
      x += Math.cos(a); y += Math.sin(a)
    }
  }
  const [lightK, darkK] = tone === 'dark' ? [20, 26] : [34, 20]
  const ink = [38, 42, 61]
  for (let y = 0; y < px; y++) {
    for (let x = 0; x < px; x++) {
      const val = v[Math.floor(y / cell) * n + Math.floor(x / cell)]
      const o = (y * px + x) * 4
      const light = val > 0
      img.data[o] = light ? 255 : ink[0]
      img.data[o + 1] = light ? 250 : ink[1]
      img.data[o + 2] = light ? 240 : ink[2]
      img.data[o + 3] = Math.min(60, Math.abs(val) * (light ? lightK : darkK) * strength)
    }
  }
  ctx.putImageData(img, 0, 0)
  const tile = { canvas: c, dpr, cssSize: px / dpr }
  tiles.set(key, tile)
  return tile
}

// The grain for cards, buttons and any sheet with words on it: fine speck and fibre only.
export const readGrain = (opts = {}) => grainTile({ ...opts, blotch: 0 })

export function trace(ctx, pts, closed = true) {
  ctx.beginPath()
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])))
  if (closed) ctx.closePath()
}

// Grain laid over a shape (or the whole canvas when pts is null), one grain per device pixel.
export function grainOver(ctx, pts, tile, { alpha = 1, seed = 'g' } = {}) {
  if (!tile) return
  const s = scaleOf(ctx)
  const r = rng(seed)
  const pattern = ctx.createPattern(tile.canvas, 'repeat')
  // each piece starts somewhere else on the tile, so neighbours do not share a pattern
  pattern.setTransform(new DOMMatrix().scale(1 / s).translate(Math.round(r() * 97), Math.round(r() * 89)))
  ctx.save()
  if (pts) { trace(ctx, pts); ctx.clip() }
  ctx.globalAlpha = alpha
  ctx.fillStyle = pattern
  if (pts) ctx.fill()
  else { ctx.setTransform(1, 0, 0, 1, 0, 0); pattern.setTransform(new DOMMatrix()); ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height) }
  ctx.restore()
}

// One piece of paper: its shadows, its cream core, its printed face, its grain.
// shape is { outer, inner } from edges.js.
export function drawSheet(ctx, shape, { fill = CREAM, core = CREAM, shadow = SHADOWS.near, grain, grainAlpha = 1, seed = 's' } = {}) {
  const s = scaleOf(ctx)
  const lipped = shape.inner !== shape.outer
  for (const sh of shadow || []) {
    ctx.save()
    ctx.shadowColor = `rgba(38, 42, 61, ${sh.alpha})`
    ctx.shadowBlur = sh.blur * s
    ctx.shadowOffsetX = sh.dx * s
    ctx.shadowOffsetY = sh.dy * s
    ctx.fillStyle = lipped ? core : fill
    trace(ctx, shape.outer); ctx.fill()
    ctx.restore()
  }
  ctx.fillStyle = lipped ? core : fill
  trace(ctx, shape.outer); ctx.fill()
  if (lipped) { ctx.fillStyle = fill; trace(ctx, shape.inner); ctx.fill() }
  grainOver(ctx, shape.outer, grain, { alpha: grainAlpha, seed })
}

// An ink line: a slight wander, and a width that swells and thins like a pressed block.
export function strokeInk(ctx, pts, { width = 2, colour = INK, seed = 'ink', by = 0.5, closed = false, alpha = 1 } = {}) {
  const line = wobble(pts, { seed, by, closed })
  const r = rng(`${seed}:w`)
  ctx.save()
  ctx.strokeStyle = colour
  ctx.globalAlpha = alpha
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  ctx.lineWidth = width
  trace(ctx, line, closed); ctx.stroke()
  // a second, partial pass thickens a few stretches
  ctx.lineWidth = width * 0.5
  const n = line.length
  for (let i = 0; i < n - 1; i += 7) {
    if (r() < 0.45) continue
    ctx.beginPath()
    ctx.moveTo(line[i][0] + 0.4, line[i][1] + 0.4)
    for (let k = 1; k <= 5 && i + k < n; k++) ctx.lineTo(line[i + k][0] + 0.4, line[i + k][1] + 0.4)
    ctx.stroke()
  }
  ctx.restore()
}

// Pencil is a plan: thinner, greyer, broken.
export function strokePencil(ctx, pts, { width = 1.4, colour = PENCIL, dash = [5, 4], closed = false, alpha = 0.9 } = {}) {
  ctx.save()
  ctx.strokeStyle = colour
  ctx.globalAlpha = alpha
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.setLineDash(dash)
  trace(ctx, pts, closed); ctx.stroke()
  ctx.restore()
}

export function strokeStitches(ctx, marks, { width = 2, colour = INK } = {}) {
  ctx.save()
  ctx.strokeStyle = colour
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (const [x1, y1, x2, y2] of marks) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2) }
  ctx.stroke()
  ctx.restore()
}

// Print misregistration: the colour block sits a little off its ink outline.
export function printed(ctx, pts, { fill, ink = INK, off = [2.5, -2], width = 1.6, seed = 'print', grain } = {}) {
  ctx.save()
  ctx.translate(off[0], off[1])
  ctx.fillStyle = fill
  trace(ctx, pts); ctx.fill()
  grainOver(ctx, pts, grain, { seed })
  ctx.restore()
  strokeInk(ctx, pts, { width, colour: ink, seed, closed: true, alpha: 0.85 })
}

// A pin through the paper.
export function pin(ctx, x, y, { colour = '#d9a441', r = 5 } = {}) {
  ctx.save()
  ctx.fillStyle = 'rgba(38, 42, 61, 0.28)'
  ctx.beginPath(); ctx.arc(x + 1.5, y + 2.5, r, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = colour
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.stroke()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)'
  ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.3, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}
