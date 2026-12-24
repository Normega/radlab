// The stand-in yard and the plain shapes the prototypes need. Flying kites are drawn by
// paperKite.js, from look/. Scenery belongs to look/scenes; this is only a backdrop to test on.

import { drawHour } from '../look/paper/index.js'

export const INK = '#262a3d', CREAM = '#f6efe0', SKY = '#cfe0e2', MIST = '#e0eae5', SUN = '#eebf5e', PLUM = '#93285c'
// Slot colours. Hills are the mock-up's greens, which the six swatches leave out.
export const KITE_COLOURS = [PLUM, SUN, '#4f9a94', '#8793cf', '#d9708e', '#c98a4b']
export const HILLS = ['#dbe6d8', '#c3d5be', '#a6c1a1', '#88ab86', '#6c9471', '#567f5f']
const WOOD = '#a9794f'

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const mixed = new Map()
export function mix(a, b, t) {
  const key = a + b + t
  if (!mixed.has(key)) {
    const x = rgb(a), y = rgb(b)
    mixed.set(key, `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`)
  }
  return mixed.get(key)
}
const noise = (n) => { const s = Math.sin(n * 91.7 + 7.3) * 43758.5453; return s - Math.floor(s) }

// The four spar tips in px: in up, pause right, out down, rest left. Pauses are drawn
// 1.5 times wider per second than breaths (W11).
export function tipsOf(parts, u) {
  const s = (ms) => ((ms ?? 0) / 1000) * u
  return { up: s(parts.in), right: s(parts.pause) * 1.5, down: s(parts.out), left: s(parts.rest) * 1.5 }
}

export function drawKite(ctx, parts, { x, y, u, rot = 0, colour = PLUM, sail = true, max = Infinity }) {
  const k = tipsOf(parts, u)
  for (const p in k) k[p] = Math.min(k[p], max)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = u < 5 ? 'rgba(38,42,61,0.7)' : INK
  ctx.lineWidth = Math.max(0.6, u * 0.09)
  if (sail && !(k.up > 0 && k.down > 0)) {               // let go before it was whole: a streamer
    const h = u * 2.4
    ctx.fillStyle = mix(colour, CREAM, 0.45)
    ctx.beginPath(); ctx.moveTo(0, -h / 2); ctx.lineTo(h * 0.7, -h * 0.2); ctx.lineTo(0, h * 0.1); ctx.closePath()
    ctx.fill(); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0, -h / 2); ctx.lineTo(0, h / 2); ctx.stroke()
  } else {
    const r = Math.max(k.right, u * 0.12), l = Math.max(k.left, u * 0.12)
    if (sail) {
      const light = mix(colour, CREAM, 0.42)
      const panel = (ax, ay, bx, by, fill) => {
        ctx.fillStyle = fill
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ax, ay); ctx.lineTo(bx, by); ctx.closePath(); ctx.fill()
      }
      panel(0, -k.up, r, 0, colour); panel(r, 0, 0, k.down, light)
      panel(0, k.down, -l, 0, colour); panel(-l, 0, 0, -k.up, light)
      ctx.beginPath(); ctx.moveTo(0, -k.up); ctx.lineTo(r, 0); ctx.lineTo(0, k.down); ctx.lineTo(-l, 0); ctx.closePath(); ctx.stroke()
    }
    ctx.lineWidth = Math.max(0.5, u * 0.06)
    if (sail && u < 3.2) { ctx.restore(); return k }
    ctx.beginPath(); ctx.moveTo(0, -k.up); ctx.lineTo(0, k.down); ctx.moveTo(-k.left, 0); ctx.lineTo(k.right, 0); ctx.stroke()
  }
  ctx.restore()
  return k
}

// A plan, in pencil.
export function drawPlan(ctx, plan, { x, y, u }) {
  const k = tipsOf(plan, u)
  ctx.save()
  ctx.strokeStyle = 'rgba(38,42,61,0.5)'
  ctx.lineWidth = 1
  ctx.setLineDash([3, 4])
  ctx.beginPath()
  ctx.moveTo(x, y - k.up); ctx.lineTo(x + k.right, y); ctx.lineTo(x, y + k.down); ctx.lineTo(x - k.left, y); ctx.closePath()
  ctx.moveTo(x, y - k.up); ctx.lineTo(x, y + k.down); ctx.moveTo(x - k.left, y); ctx.lineTo(x + k.right, y)
  ctx.stroke()
  ctx.restore()
}

// pts: [[x, y]] already in px. Bows on every third point.
export function drawTail(ctx, pts, colour, size) {
  if (pts.length < 2) return
  ctx.strokeStyle = INK
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
  ctx.stroke()
  if (size < 1.6) return
  ctx.fillStyle = colour
  for (let i = 3; i < pts.length; i += 3) {
    const [x, y] = pts[i]
    const a = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0])
    const cx = Math.cos(a + Math.PI / 2) * size, cy = Math.sin(a + Math.PI / 2) * size
    const dx = Math.cos(a) * size * 0.55, dy = Math.sin(a) * size * 0.55
    ctx.beginPath()
    ctx.moveTo(x, y); ctx.lineTo(x + cx + dx, y + cy + dy); ctx.lineTo(x + cx - dx, y + cy - dy); ctx.closePath()
    ctx.moveTo(x, y); ctx.lineTo(x - cx + dx, y - cy + dy); ctx.lineTo(x - cx - dx, y - cy - dy); ctx.closePath()
    ctx.fill()
  }
}

export function drawLine(ctx, ax, ay, cx, cy, bx, by, alpha = 0.55) {
  ctx.strokeStyle = `rgba(38,42,61,${alpha})`
  ctx.lineWidth = 0.8
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(cx, cy, bx, by); ctx.stroke()
}

export function drawPeg(ctx, x, y, s = 1) {
  ctx.fillStyle = WOOD
  ctx.fillRect(x - 2.5 * s, y - 12 * s, 5 * s, 16 * s)
  ctx.fillStyle = INK
  ctx.beginPath(); ctx.arc(x, y - 12 * s, 1.6 * s, 0, 7); ctx.fill()
}

// A torn sheet: everything below a rough top edge, with the pale fibre a tear leaves.
export function torn(ctx, w, bottom, edge, colour, seed) {
  const step = 7
  const ys = []
  for (let x = 0, i = 0; x <= w + step; x += step, i++) ys.push(edge(x) + (noise(seed * 31 + i) - 0.5) * 3.2)
  const path = () => { ctx.beginPath(); ctx.moveTo(0, ys[0]); ys.forEach((yy, i) => ctx.lineTo(i * step, yy)) }
  ctx.strokeStyle = 'rgba(246,239,224,0.85)'
  ctx.lineWidth = 2.5
  ctx.save(); ctx.translate(0, -1); path(); ctx.stroke(); ctx.restore()
  path(); ctx.lineTo(w + step, bottom); ctx.lineTo(0, bottom); ctx.closePath()
  ctx.fillStyle = colour
  ctx.fill()
}

// A ridge profile (x, y from 0 to 1, y up) as a torn sheet inside a box. `shift` slides
// it sideways, wrapping, so ridges laid one behind another do not line up.
export function drawRidge(ctx, pts, { x, y, w, h, bottom, colour, shift = 0, pencil = false, upTo = 1, swell = 0, phase = 0 }) {
  const lay = (dx) => {
    ctx.beginPath()
    let started = false
    for (const [px, py] of pts) {
      if (px > upTo) break
      const sx = x + dx + px * w, sy = y - py * h - swell * Math.sin((sx - x) / w * 5.1 + phase)
      if (started) ctx.lineTo(sx, sy); else { ctx.moveTo(sx, sy); started = true }
    }
  }
  ctx.save()
  ctx.beginPath(); ctx.rect(x, y - h - 6, w, bottom - y + h + 6); ctx.clip()
  for (const dx of shift ? [shift * w, (shift - 1) * w] : [0]) {
    if (pencil) {
      ctx.strokeStyle = 'rgba(38,42,61,0.6)'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); lay(dx); ctx.stroke()
      continue
    }
    ctx.strokeStyle = 'rgba(246,239,224,0.85)'; ctx.lineWidth = 2.5
    ctx.save(); ctx.translate(0, -1); lay(dx); ctx.stroke(); ctx.restore()
    lay(dx)
    ctx.lineTo(x + dx + Math.min(1, upTo) * w, bottom); ctx.lineTo(x + dx, bottom); ctx.closePath()
    ctx.fillStyle = colour; ctx.fill()
  }
  ctx.restore()
}

function cloud(ctx, x, y, s) {
  ctx.fillStyle = CREAM
  ctx.beginPath()
  ctx.arc(x, y, 16 * s, Math.PI, 0); ctx.arc(x + 22 * s, y - 6 * s, 20 * s, Math.PI, 0); ctx.arc(x + 46 * s, y, 14 * s, Math.PI, 0)
  ctx.lineTo(x + 60 * s, y + 12 * s); ctx.lineTo(x - 16 * s, y + 12 * s); ctx.closePath(); ctx.fill()
}

// A hill at one hour, from look/'s paper sample, for the kites to be judged against.
export function drawHill(ctx, box, hour) {
  drawHour(ctx, { w: box.w, h: box.h, dpr: box.dpr }, hour, { seed: 'play' })
}

// The yard, drawn once. `hills: false` leaves the land to the caller (the ridge scene).
export function drawYard(ctx, { w, h, groundY, dir = 1, hills = true }) {
  ctx.fillStyle = SKY; ctx.fillRect(0, 0, w, h)
  torn(ctx, w, h, (x) => h * 0.2 + Math.sin(x / 90) * 5, MIST, 1)
  torn(ctx, w, h, (x) => h * 0.42 + Math.sin(x / 70 + 2) * 4, SKY, 2)
  const s = Math.max(0.7, Math.min(1.6, h / 520))
  ctx.fillStyle = SUN
  ctx.beginPath(); ctx.arc(dir > 0 ? w * 0.14 : w * 0.86, h * 0.12, 22 * s, 0, 7); ctx.fill()
  cloud(ctx, w * (dir > 0 ? 0.56 : 0.2), h * 0.16, s); cloud(ctx, w * (dir > 0 ? 0.08 : 0.7), h * 0.36, s * 0.8)
  if (!hills) return
  torn(ctx, w, h, (x) => groundY - h * 0.13 + Math.sin(x / 110 + 1) * h * 0.02, HILLS[1], 3)
  torn(ctx, w, h, (x) => groundY - h * 0.06 + Math.sin(x / 150 + 4) * h * 0.025, HILLS[2], 4)
  torn(ctx, w, h, (x) => groundY + Math.sin(x / 200) * 3, HILLS[3], 5)
  torn(ctx, w, h, (x) => groundY + (h - groundY) * 0.55 + Math.sin(x / 130 + 2) * 5, HILLS[4], 6)
}

// Bakes a still backdrop once for a given size, and blits it after that.
export function baked() {
  let key = '', sheet = null
  return (ctx, box, id, paintIt) => {
    const k = `${id}|${box.w}|${box.h}|${box.dpr}`
    if (k !== key) {
      key = k
      sheet = document.createElement('canvas')
      sheet.width = Math.round(box.w * box.dpr); sheet.height = Math.round(box.h * box.dpr)
      const c = sheet.getContext('2d')
      c.scale(box.dpr, box.dpr)
      paintIt(c, box)
    }
    ctx.drawImage(sheet, 0, 0, box.w, box.h)
  }
}
