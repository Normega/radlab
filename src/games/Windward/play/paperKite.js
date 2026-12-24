// A flying kite in the real paper look: look/'s kite (colourway, print, ink) on a cream
// cut edge so it reads against every hour's sky. Each kite is baked once, large, and
// drawn smaller every frame, so a frame costs one image a kite.

import { drawKite } from '../look/kite/drawKite.js'
import { outline, boxOf } from '../look/kite/geometry.js'
import { colourway, COLOURS } from '../look/kite/colourways.js'
import { bake, deviceDensity, INK, CREAM, STOCKS } from '../look/paper/index.js'

export { COLOURS }
export const BAKE_U = 14                                 // px per second of breath in the baked sheet
const PAD = 9
const sprites = new Map()

const poly = (ctx, pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath() }

// What changes with the hour: the string, and the tail's line. The kite itself does not.
export function inkFor(hour = 'morning') {
  const dark = !!STOCKS[hour]?.dark
  return { dark, string: dark ? 'rgba(246,239,224,0.5)' : 'rgba(38,42,61,0.55)', tail: dark ? 'rgba(246,239,224,0.85)' : INK, bowEdge: INK }
}

// -> { canvas, cx, cy, w, h, down }: the hub's place in the sheet, and how far the
// out-spar reaches at BAKE_U. A kite let go before it was whole is a small streamer.
export function kiteSprite(parts, colour) {
  const key = `${parts.rest}|${parts.in}|${parts.pause}|${parts.out}|${colour}`
  if (sprites.has(key)) return sprites.get(key)
  if (sprites.size > 400) sprites.clear()
  const dpr = deviceDensity()
  const whole = parts.in > 0 && parts.out > 0
  const way = colourway(colour)
  let made
  if (whole) {
    const b = boxOf(parts)
    const w = (b.left + b.right) * BAKE_U + PAD * 2, h = (b.up + b.down) * BAKE_U + PAD * 2
    const frame = { u: BAKE_U, cx: PAD + b.left * BAKE_U, cy: PAD + b.up * BAKE_U }
    const edge = outline(parts, frame)
    const canvas = bake(w, h, (ctx) => {
      ctx.lineJoin = 'round'
      ctx.fillStyle = 'rgba(38,42,61,0.18)'
      poly(ctx, edge.map(([x, y]) => [x + 2.5, y + 4])); ctx.fill()
      ctx.strokeStyle = ctx.fillStyle = CREAM
      ctx.lineWidth = 8
      poly(ctx, edge); ctx.stroke(); ctx.fill()
      drawKite(ctx, parts, frame, { colour, dpr, shadow: false })
    }, { dpr })
    made = { canvas, cx: frame.cx, cy: frame.cy, w, h, down: b.down * BAKE_U }
  } else {
    const s = BAKE_U * 2.6, w = s * 0.8 + PAD * 2, h = s + PAD * 2
    const flag = [[PAD, PAD], [PAD + s * 0.75, PAD + s * 0.3], [PAD, PAD + s * 0.6]]
    const canvas = bake(w, h, (ctx) => {
      ctx.lineJoin = 'round'; ctx.lineCap = 'round'
      ctx.strokeStyle = CREAM; ctx.lineWidth = 8
      poly(ctx, flag); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(PAD, PAD); ctx.lineTo(PAD, PAD + s); ctx.stroke()
      ctx.fillStyle = way.pale; poly(ctx, flag); ctx.fill()
      ctx.strokeStyle = INK; ctx.lineWidth = 2.25; ctx.stroke()
      ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(PAD, PAD); ctx.lineTo(PAD, PAD + s); ctx.stroke()
    }, { dpr })
    made = { canvas, cx: PAD, cy: PAD + s * 0.5, w, h, down: s * 0.5 }
  }
  sprites.set(key, made)
  return made
}

// Stamps the kite with its hub at x, y, at u px per second. Returns how far its
// out-spar reaches in px, for the tail.
export function stampKite(ctx, parts, colour, { x, y, u, rot = 0 }) {
  const s = kiteSprite(parts, colour)
  const k = u / BAKE_U
  ctx.save()
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(k, k)
  ctx.drawImage(s.canvas, -s.cx, -s.cy, s.w, s.h)
  ctx.restore()
  return s.down * k
}

// The tail: a thin line with a paper bow on every third point. pts are in px.
export function stampTail(ctx, pts, colour, size, ink) {
  if (pts.length < 2) return
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  ctx.strokeStyle = ink.tail
  ctx.lineWidth = Math.max(0.7, size * 0.3)
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
  ctx.stroke()
  if (size < 1.8) return
  const way = colourway(colour)
  ctx.strokeStyle = ink.bowEdge
  ctx.lineWidth = Math.max(0.6, size * 0.22)
  for (let i = 3, n = 0; i < pts.length; i += 3, n++) {
    const [x, y] = pts[i]
    const a = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0])
    const cx = Math.cos(a + Math.PI / 2) * size, cy = Math.sin(a + Math.PI / 2) * size
    const dx = Math.cos(a) * size * 0.6, dy = Math.sin(a) * size * 0.6
    ctx.fillStyle = n % 2 ? way.deep : way.bow
    ctx.beginPath()
    ctx.moveTo(x, y); ctx.lineTo(x + cx + dx, y + cy + dy); ctx.lineTo(x + cx - dx, y + cy - dy); ctx.closePath()
    ctx.moveTo(x, y); ctx.lineTo(x - cx + dx, y - cy + dy); ctx.lineTo(x - cx - dx, y - cy - dy); ctx.closePath()
    ctx.fill(); ctx.stroke()
  }
}

export function stampString(ctx, ax, ay, cx, cy, bx, by, ink) {
  ctx.strokeStyle = ink.string
  ctx.lineWidth = 0.9
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(cx, cy, bx, by); ctx.stroke()
}
