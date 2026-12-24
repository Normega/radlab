// Kites as scenery: flown on strings, strung on the hill line, pinned up as plans.

import { SHADOWS, strokePencil } from '../../paper/index.js'
import { ORDER, facets, frameFor, outline, slimness, tip } from '../../kite/geometry.js'
import { colourway } from '../../kite/colourways.js'

export const PLANS = {
  even: { rest: 700, in: 4000, pause: 700, out: 4000 },
  square: { rest: 2660, in: 4000, pause: 2660, out: 4000 },
  tail: { rest: 700, in: 3300, pause: 700, out: 5600 },
  top: { rest: 700, in: 5200, pause: 700, out: 3300 },
  right: { rest: 500, in: 3800, pause: 2500, out: 4200 },
  left: { rest: 2500, in: 3800, pause: 500, out: 4200 },
  wide: { rest: 1300, in: 3200, pause: 1500, out: 4600 },
}
// Kites for a sky when the page has none of the player's own to give.
export const SAMPLE_KITES = [
  { parts: PLANS.wide, colour: 'ochre' }, { parts: PLANS.even, colour: 'teal' }, { parts: PLANS.square, colour: 'indigo' },
  { parts: PLANS.tail, colour: 'rose' }, { parts: PLANS.right, colour: 'moss' }, { parts: PLANS.top, colour: 'ochre' }, { parts: PLANS.left, colour: 'teal' },
]

export function poly(ctx, pts, closed = true) {
  ctx.beginPath()
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])))
  if (closed) ctx.closePath()
}

function print(ctx, kind, size, colour) {
  const g = Math.max(3.2, size / 11), m = size
  ctx.strokeStyle = ctx.fillStyle = colour
  ctx.globalAlpha = 0.42
  ctx.lineWidth = Math.max(0.7, size / 60)
  ctx.beginPath()
  for (let i = -m; i < m; i += g) {
    if (kind === 'hatch') { ctx.moveTo(i, m); ctx.lineTo(i + m * 1.4, -m * 0.4) }
    if (kind === 'bands' || kind === 'check') { ctx.moveTo(-m, i); ctx.lineTo(m, i) }
    if (kind === 'check') { ctx.moveTo(i, -m); ctx.lineTo(i, m) }
    if (kind === 'dots') for (let j = -m; j < m; j += g) { ctx.moveTo(i + g * 0.2, j); ctx.arc(i, j, g * 0.2, 0, Math.PI * 2) }
  }
  if (kind === 'dots') ctx.fill(); else ctx.stroke()
}

// A real breath is often a sliver, and a small sliver is all outline. It keeps its lean and its long side and is drawn a little wider.
function plump(parts, least) {
  const slim = slimness(parts)
  if (!(slim < least)) return parts
  const k = least / slim
  return { ...parts, pause: parts.pause * k, rest: parts.rest * k }
}

// A finished kite in the air, about `size` px tall, middle at x, y, with a cream edge so it reads on any paper.
export function flyKite(b, x, y, { parts: given = PLANS.wide, colour = 'rose', size = 40, turn = 0, tail = true, plan = false } = {}) {
  const { ctx, pal } = b
  const parts = plump(given, size < 24 ? 0.56 : size < 70 ? 0.34 : 0.22)
  const f = frameFor(Object.fromEntries(ORDER.map((p) => [p, Math.max(500, parts[p] ?? 0)])), size * 0.86, size, 1)
  const frame = { u: f.u, cx: 0, cy: f.cy - size / 2 }
  const edge = outline(parts, frame)
  if (edge.length < 3) return
  const lw = Math.max(0.8, Math.min(2.1, size / 26))
  const way = colourway(colour)
  ctx.save()
  ctx.translate(x, y); ctx.rotate(turn)
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'
  if (plan) {
    strokePencil(ctx, edge, { closed: true, dash: [3.5, 3], width: Math.max(1.3, lw * 0.8), colour: pal.low ? pal.core : undefined })
    ctx.restore()
    return
  }
  if (tail) {
    const low = tip('out', parts.out, frame)
    const line = Array.from({ length: 15 }, (_, i) => [low[0] + Math.sin((i / 14) * 6.4) * size * 0.07 * (0.3 + i / 14), low[1] + (i / 14) * size * 0.72])
    ctx.strokeStyle = pal.night ? pal.kiteCore : pal.line; ctx.lineWidth = Math.max(0.8, lw * 0.6)
    poly(ctx, line, false); ctx.stroke()
    const k = size * 0.085
    ctx.fillStyle = way.deep; ctx.strokeStyle = pal.line; ctx.lineWidth = Math.max(0.6, lw * 0.45)
    for (const i of [4, 8, 12]) for (const d of [-1, 1]) {
      const [bx, by] = line[i]
      poly(ctx, [[bx, by], [bx + d * k, by - k * 0.62], [bx + d * k, by + k * 0.62]]); ctx.fill(); ctx.stroke()
    }
  }
  ctx.fillStyle = 'rgba(38, 42, 61, 0.2)'
  poly(ctx, edge.map(([ex, ey]) => [ex + size * 0.04, ey + size * 0.06])); ctx.fill()
  poly(ctx, edge); ctx.strokeStyle = pal.kiteCore; ctx.lineWidth = lw * 2 + Math.max(1.6, size * 0.05); ctx.stroke()
  for (const q of facets(parts, frame)) {
    poly(ctx, q.pts); ctx.fillStyle = q.deep ? way.deep : way.pale; ctx.fill()
    if (q.deep && size > 22 && way.print !== 'plain') { ctx.save(); ctx.clip(); print(ctx, way.print, size, pal.line); ctx.restore() }
  }
  ctx.strokeStyle = pal.line; ctx.lineWidth = lw * (size < 24 ? 0.5 : 0.7)
  ctx.beginPath()
  for (const p of ORDER) { const t = tip(p, parts[p], frame); ctx.moveTo(frame.cx, frame.cy); ctx.lineTo(t[0], t[1]) }
  ctx.stroke()
  ctx.lineWidth = lw; poly(ctx, edge); ctx.stroke()
  ctx.restore()
}

// A plan on a scrap of cream paper with a red pin. x, y is the middle of its top edge.
export function pinnedPlan(b, x, y, w, h, parts, turn = 0) {
  const { ctx, pal } = b
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn)
  b.board(-w / 2, 0, w, h, pal.sheet, { seed: `plan${x}${y}`, edge: 'deckle', shadow: SHADOWS.near, paper: b.paperGrain })
  const f = frameFor(parts, w * 0.78, h * 0.76, 2)
  const frame = { u: f.u, cx: f.cx - w * 0.39, cy: f.cy + h * 0.15 }
  const pencil = '#4c5061'
  strokePencil(ctx, outline(parts, frame), { closed: true, dash: [2.6, 2.2], width: 1.1, colour: pencil })
  ctx.setLineDash([0.8, 2.6]); ctx.strokeStyle = pencil; ctx.lineWidth = 0.9; ctx.beginPath()
  for (const p of ORDER) { const t = tip(p, parts[p], frame); ctx.moveTo(frame.cx, frame.cy); ctx.lineTo(t[0], t[1]) }
  ctx.stroke(); ctx.setLineDash([])
  b.pin(0, 3.5, 2.6)
  ctx.restore()
}
