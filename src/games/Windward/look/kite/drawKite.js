// The kite on a canvas. Cheap enough for every frame: straight fills and strokes, no blur.

import { INK, PENCIL, PLUM, CREAM, TRACING, SHADOWS, sheet, stitches, drawSheet, readGrain, pin, bake } from '../paper/index.js'
import { ORDER, DIR, WIDE, tip, facets, outline, reachOf, inkIn } from './geometry.js'
import { colourway, PRINTS, PRINT_SIZE, PRINT_ALPHA } from './colourways.js'

const poly = (ctx, pts, closed = true) => {
  ctx.beginPath()
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])))
  if (closed) ctx.closePath()
}

const printTiles = new Map()
// The colourway's printed pattern as a small repeating tile in device pixels.
export function printTile(print, dpr) {
  const key = `${print}|${dpr}`
  if (printTiles.has(key)) return printTiles.get(key)
  const shapes = PRINTS[print] ?? []
  const tile = shapes.length ? bake(PRINT_SIZE, PRINT_SIZE, (ctx) => {
    ctx.strokeStyle = ctx.fillStyle = INK
    ctx.lineWidth = 1.1
    for (const [kind, a, b, c, d] of shapes) {
      ctx.globalAlpha = PRINT_ALPHA[kind]
      if (kind === 'line') { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke() }
      else if (kind === 'dot') { ctx.beginPath(); ctx.arc(a, b, c, 0, Math.PI * 2); ctx.fill() }
      else ctx.fillRect(a, b, c, d)
    }
  }, { dpr }) : null
  printTiles.set(key, tile)
  return tile
}

// The player's kite: ink is what happened.
// stitched: the parts whose spar fit. stitchCount limits how many stitches show per spar.
export function drawKite(ctx, parts, frame, { colour = 'rose', dpr = 1, stitched, stitchCount = Infinity, shadow = true } = {}) {
  if (!parts) return
  const way = colourway(colour)
  const quarters = facets(parts, frame)
  const edge = outline(parts, frame)
  const hub = [frame.cx, frame.cy]
  const ink = inkIn(parts, frame)

  if (shadow && quarters.length) {
    ctx.fillStyle = 'rgba(38, 42, 61, 0.16)'
    for (const q of quarters) { poly(ctx, q.pts.map(([x, y]) => [x + 3, y + 5])); ctx.fill() }
  }
  const tile = printTile(way.print, dpr)
  let pattern = null
  if (tile) {
    pattern = ctx.createPattern(tile, 'repeat')
    pattern.setTransform(new DOMMatrix().scale(1 / dpr))
  }
  ctx.strokeStyle = INK
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'
  // the edge goes under the paper too, so a narrow sail keeps its outline and shows its colour
  if (ink < 1 && edge.length > 2) { ctx.lineWidth = 2.25; poly(ctx, edge); ctx.stroke() }
  for (const q of quarters) {
    poly(ctx, q.pts)
    ctx.fillStyle = q.deep ? way.deep : way.pale
    ctx.fill()
    if (q.deep && pattern) { ctx.fillStyle = pattern; ctx.fill() }
  }

  ctx.lineWidth = 1.6 * ink
  ctx.beginPath()
  for (const p of ORDER) {
    if (!(parts[p] > 0)) continue
    const t = tip(p, parts[p], frame)
    ctx.moveTo(hub[0], hub[1]); ctx.lineTo(t[0], t[1])
  }
  ctx.stroke()
  if (edge.length > 2) { ctx.lineWidth = 2.25 * ink; poly(ctx, edge); ctx.stroke() }

  if (stitched?.length) {
    ctx.lineWidth = 2
    ctx.beginPath()
    for (const p of stitched) {
      if (!(parts[p] > 0)) continue
      const marks = stitches(hub, tip(p, parts[p], frame), { gap: 10, len: 9 })
      marks.slice(0, stitchCount).forEach(([x1, y1, x2, y2]) => { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2) })
    }
    ctx.stroke()
  }
  ctx.fillStyle = INK
  ctx.beginPath(); ctx.arc(hub[0], hub[1], 2.6 * ink, 0, Math.PI * 2); ctx.fill()
}

// The plan: pencil. A broken outline, dotted spars and a cross where each spar should end.
export function drawPlan(ctx, plan, frame, { colour = PENCIL } = {}) {
  if (!plan) return
  const tips = ORDER.map((p) => tip(p, plan[p], frame))
  ctx.save()
  ctx.strokeStyle = colour
  ctx.lineCap = 'round'
  ctx.lineWidth = 1.5
  ctx.setLineDash([5, 4])
  poly(ctx, tips); ctx.stroke()
  ctx.lineWidth = 1.3
  ctx.setLineDash([1, 5])
  ctx.beginPath()
  for (const t of tips) { ctx.moveTo(frame.cx, frame.cy); ctx.lineTo(t[0], t[1]) }
  ctx.stroke()
  ctx.setLineDash([])
  ctx.lineWidth = 1.6
  ctx.beginPath()
  for (const [x, y] of tips) {
    ctx.moveTo(x - 4, y - 4); ctx.lineTo(x + 4, y + 4)
    ctx.moveTo(x + 4, y - 4); ctx.lineTo(x - 4, y + 4)
  }
  ctx.stroke()
  ctx.restore()
}

// The four directions, ruled in pencil with a tick at each second.
export function drawAxes(ctx, frame, reach) {
  ctx.save()
  ctx.strokeStyle = PENCIL
  ctx.globalAlpha = 0.32
  ctx.lineWidth = 1
  ctx.beginPath()
  for (const p of ORDER) {
    const [dx, dy] = DIR[p]
    const end = reachOf(p, reach[p]) * frame.u
    ctx.moveTo(frame.cx, frame.cy); ctx.lineTo(frame.cx + dx * end, frame.cy + dy * end)
    for (let s = 1; s * WIDE[p] * frame.u <= end + 0.5; s++) {
      const x = frame.cx + dx * s * WIDE[p] * frame.u, y = frame.cy + dy * s * WIDE[p] * frame.u
      ctx.moveTo(x - dy * 3, y - dx * 3); ctx.lineTo(x + dy * 3, y + dx * 3)
    }
  }
  ctx.stroke()
  ctx.restore()
}

// The bead: where the end of the spar should be now.
export function drawBead(ctx, at) {
  ctx.save()
  ctx.fillStyle = 'rgba(38, 42, 61, 0.2)'
  ctx.beginPath(); ctx.arc(at[0] + 1.5, at[1] + 2.5, 8.5, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = CREAM
  ctx.beginPath(); ctx.arc(at[0], at[1], 8.5, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = INK; ctx.lineWidth = 2.25; ctx.stroke()
  ctx.fillStyle = PLUM
  ctx.beginPath(); ctx.arc(at[0], at[1], 3, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

const PAD = 10
// The pattern sheet the kite is made on: cream, cut square, pinned at the top.
export function bakeSheet(w, h, dpr) {
  return bake(w, h, (ctx) => {
    const grain = readGrain({ dpr })
    ctx.translate(w / 2, h / 2); ctx.rotate(-0.006); ctx.translate(-w / 2, -h / 2)
    drawSheet(ctx, sheet(w - PAD * 2, h - PAD * 2, { seed: 'pattern', edge: 'cut', x: PAD, y: PAD }), { fill: CREAM, grain, shadow: SHADOWS.near, seed: 'pattern' })
    pin(ctx, PAD + 14, PAD + 13)
    pin(ctx, w - PAD - 14, PAD + 13)
  }, { dpr })
}

// Tracing paper, laid over the kite in a hidden round. It is opaque: nothing of the kite shows.
export function bakeTracing(w, h, dpr) {
  return bake(w, h, (ctx) => {
    const grain = readGrain({ dpr, seed: 'tracing', strength: 0.6 })
    const x = PAD + 9, y = PAD + 26, tw = w - PAD * 2 - 18, th = h - PAD * 2 - 38
    ctx.translate(w / 2, h / 2); ctx.rotate(0.012); ctx.translate(-w / 2, -h / 2)
    drawSheet(ctx, sheet(tw, th, { seed: 'tracing', edge: 'cut', x, y }), { fill: TRACING, grain, shadow: SHADOWS.near, seed: 'tracing' })
    // two soft folds, so it reads as a thin sheet and not a panel
    ctx.strokeStyle = 'rgba(38, 42, 61, 0.07)'; ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(x + tw * 0.34, y); ctx.lineTo(x + tw * 0.31, y + th)
    ctx.moveTo(x, y + th * 0.52); ctx.lineTo(x + tw, y + th * 0.5); ctx.stroke()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)'
    ctx.beginPath(); ctx.moveTo(x + tw * 0.34 + 1, y); ctx.lineTo(x + tw * 0.31 + 1, y + th); ctx.stroke()
    // masking tape at the top corners
    for (const [tx, rot] of [[x + 26, -0.5], [x + tw - 26, 0.45]]) {
      ctx.save()
      ctx.translate(tx, y + 2); ctx.rotate(rot)
      ctx.fillStyle = 'rgba(232, 208, 150, 0.92)'
      ctx.fillRect(-20, -8, 40, 16)
      ctx.strokeStyle = 'rgba(38, 42, 61, 0.25)'; ctx.lineWidth = 1
      ctx.strokeRect(-20, -8, 40, 16)
      ctx.restore()
    }
  }, { dpr })
}

export const STAGE_MARGIN = PAD + 26
