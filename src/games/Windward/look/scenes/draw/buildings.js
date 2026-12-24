// The shed, the weather hut and the relay hut. Each is drawn in its own units (see sizes.js),
// so the hut seen from the fence is the same hut you stand beside later, only smaller.
// near: draw the small marks too. Leave it off for a thing far away.

import { SHADOWS, circle, rng, strokePencil } from '../../paper/index.js'
import { frameFor, outline } from '../../kite/geometry.js'
import { HUT, RELAY, SHED } from '../sizes.js'
import { mix } from './brush.js'
import { PLANS, flyKite, pinnedPlan, poly } from './kites.js'

export const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
export function ground(b, rx, ry = 6, x = 5) {
  b.ctx.fillStyle = b.pal.night ? 'rgba(8, 10, 24, 0.34)' : 'rgba(38, 42, 61, 0.17)'
  b.ctx.beginPath(); b.ctx.ellipse(x, 1, rx, ry, 0, 0, Math.PI * 2); b.ctx.fill()
}

// A wall of boards, each its own strip of paper, a hair apart.
function boards(b, x, y, w, h, n, seed, { across = false, tones = b.pal.plank, backing = b.pal.post, shadow = SHADOWS.lifted, uneven = 2.4 } = {}) {
  const r = rng(seed)
  b.board(x, y, w, h, backing, { seed: `${seed}back`, shadow })
  let last = -1
  for (let i = 0; i < n; i++) {
    let k = Math.floor(r() * tones.length)
    if (k === last) k = (k + 1) % tones.length
    last = k
    const long = (r() - 0.5) * uneven
    if (across) b.board(x + (r() - 0.5) * uneven, y + (h / n) * i + 0.4, w + long, h / n - 0.8, tones[k], { seed: `${seed}${i}` })
    else b.board(x + (w / n) * i + 0.45, y, w / n - 0.9, h + long, tones[k], { seed: `${seed}${i}` })
  }
}

export function shed(b, { open = true, plans = true, near = true } = {}) {
  const { ctx, pal } = b
  const { w, door } = SHED
  const L = -w / 2
  ground(b, w * 0.56)
  boards(b, L, -126, w, 126, near ? 10 : 6, 'shed')
  if (near) {
    const r = rng('shednails')
    for (let i = 0; i < 10; i++) { const x = L + 7.5 + i * 15; b.dot(x, -8 - r() * 3, 0.8, pal.line); b.dot(x, -114 + r() * 3, 0.8, pal.line) }
    b.ink([[L + 24, -42], [L + 25, -30]], 0.8, { alpha: 0.35 }); b.ink([[L + 97, -74], [L + 98.5, -60]], 0.8, { alpha: 0.35 })
  }
  const [dx, dy, dw, dh] = door
  b.board(dx - 3.5, dy - 4, dw + 7, dh + 4, pal.post, { seed: 'frame' })
  b.board(dx, dy, dw, dh, pal.door, { seed: 'door' })
  if (open) {
    // inside: rolls of paper on a shelf, a kite hung to dry, the end of the bench
    const lit = mix(pal.glow, pal.wood, pal.low ? 0.12 : 0.45)
    ctx.save(); poly(ctx, rect(dx, dy, dw, dh)); ctx.clip()
    b.board(dx + 3, dy + 3, dw - 3, dh - 3, mix(pal.door, pal.glow, pal.low ? 0.55 : 0.2), { seed: 'in' })
    b.board(dx + 2, dy + 22, dw, 3, lit, { seed: 'shelf' })
    for (const [i, c] of ['#e77fa3', '#aed5cc', '#e3ac3f', '#c8cdec'].entries()) {
      b.dot(dx + 12 + i * 8, dy + 18, 3.6, c); ctx.strokeStyle = pal.line; ctx.lineWidth = 0.7; ctx.stroke()
      b.dot(dx + 12 + i * 8, dy + 18, 1.1, pal.line)
    }
    flyKite(b, dx + 25, dy + 43, { parts: PLANS.wide, colour: 'rose', size: 26, tail: false, turn: 0.1 })
    b.board(dx + 4, dy + 62, dw, 4, lit, { seed: 'bench' }); b.board(dx + 32, dy + 66, 3, 24, lit, { seed: 'leg' })
    ctx.restore()
    // the leaf, folded back against the wall
    b.cut([[dx + dw + 1, dy - 1], [dx + dw + 14, dy + 4], [dx + dw + 14, dh + dy + 5], [dx + dw + 1, dh + dy]], pal.post, { shadow: SHADOWS.near, seed: 'leaf' })
    b.ink([[dx + dw + 2, dy + 18], [dx + dw + 13, dy + 22]], 1.1, { alpha: 0.6 }); b.ink([[dx + dw + 2, dy + dh - 16], [dx + dw + 13, dy + dh - 12]], 1.1, { alpha: 0.6 })
  } else {
    b.ink([[dx + dw * 0.36, dy + 2], [dx + dw * 0.35, dy + dh]], 0.8, { alpha: 0.5 }); b.ink([[dx + dw * 0.68, dy + 2], [dx + dw * 0.69, dy + dh]], 0.8, { alpha: 0.5 })
    b.dot(dx + 6, dy + dh * 0.54, 2, pal.brass)
  }
  if (plans) {
    pinnedPlan(b, -49, -110, 31, 38, PLANS.square, -0.05)
    pinnedPlan(b, -14, -105, 25, 40, PLANS.even, 0.04)
    if (near) {
      // a coil of string on a nail
      ctx.strokeStyle = mix(pal.sheet, pal.wood, 0.25); ctx.lineWidth = 1.6
      for (const k of [0, 1.6, 3.2]) { ctx.beginPath(); ctx.ellipse(-58, -46 + k * 0.5, 6.4 - k * 0.5, 9 - k * 0.4, 0.1, 0, Math.PI * 2); ctx.stroke() }
      b.dot(-58, -55, 1.4, pal.line)
    }
  }
  // the roof: two strips of torn card, the upper over the lower
  const strip = (y0, y1, over, fill, seed) => b.torn([[L - over, y0 + 7], [w / 2 + over, y0], [w / 2 + over + 2, y1], [L - over - 1, y1 + 6]], fill, seed, { rough: 1.6, lip: 0, shadow: SHADOWS.near, step: 2.5 })
  strip(-138, -120, 9, pal.roofDark, 'roof2')
  strip(-152, -131, 12, pal.roof, 'roof1')
  if (near) {
    ctx.save(); ctx.strokeStyle = pal.line; ctx.globalAlpha = 0.55; ctx.lineWidth = 1; ctx.setLineDash([4, 3.4])
    ctx.beginPath(); ctx.moveTo(L - 9, -135.5); ctx.lineTo(w / 2 + 10, -141.5); ctx.stroke(); ctx.restore()
  }
}

// The weather hut: pale boards laid across, a steep slate gable, short stilts.
// chart: how many of the nine squares are marked. board: 'chalked', 'done', 'cloth' or 'blank'.
export function weatherHut(b, { near = true, board = 'chalked', chart = 9, still = true } = {}) {
  const { ctx, pal } = b
  const L = -86, R = 86, floor = -26, eave = -112
  ground(b, 100)
  ctx.fillStyle = pal.night ? '#141a30' : mix(pal.land[3], pal.line, 0.42)
  poly(ctx, rect(L + 6, floor, 160, 22)); ctx.fill()
  for (const x of [L + 2, -36, 30, R - 10]) b.board(x, floor, 8, 28, pal.post, { seed: `stilt${x}`, shadow: SHADOWS.flat })
  b.board(44.5, -222, 3.4, 90, pal.post, { seed: 'pole', shadow: SHADOWS.flat })     // goes up behind the roof
  boards(b, L, eave, R - L, floor - eave, near ? 9 : 5, 'hutwall', { across: true, tones: [pal.white, pal.whiteDark, mix(pal.white, pal.whiteDark, 0.5)], backing: mix(pal.whiteDark, pal.line, 0.45), uneven: 1.2 })
  for (const x of [L, R - 6]) b.board(x, eave, 6, floor - eave, pal.whiteDark, { seed: `corner${x}`, shadow: SHADOWS.flat })
  b.board(L - 8, floor - 3, R - L + 16, 6, pal.plank[2], { seed: 'deck', shadow: SHADOWS.near })

  b.torn([[L - 2, eave + 2], [0, -172], [R + 2, eave + 2]], pal.whiteDark, 'gable', { rough: 0.8, lip: 0 })
  if (near) for (const y of [-124, -136, -148]) { const half = ((y + 172) / 60) * 82; b.ink([[-half + 3, y], [half - 3, y]], 0.8, { alpha: 0.35 }) }
  b.print(circle(0, -138, 9, 26), pal.low ? pal.glow : mix(pal.sky[1], pal.line, 0.25), 'round', { off: [1, -0.7], width: 1.6 })
  if (near) { b.ink([[-9, -138], [9, -138]], 1.1); b.ink([[0, -147], [0, -129]], 1.1) }
  const slope = (sx) => [[sx * 100, eave + 11], [sx * 104, eave + 1], [sx * -3, -186], [sx * -3, -169]]
  b.torn(slope(1), pal.slate, 'slope1', { rough: 1.1, lip: 0, shadow: SHADOWS.near, step: 2.5 })
  b.torn(slope(-1), mix(pal.slate, pal.line, 0.16), 'slope0', { rough: 1.1, lip: 0, shadow: SHADOWS.near, step: 2.5 })

  const [dx, dy, dw, dh] = HUT.door
  b.board(dx - 3, dy - 3, dw + 6, dh + 3, pal.whiteDark, { seed: 'hframe', shadow: SHADOWS.flat })
  b.board(dx, dy, dw, dh, mix(pal.slate, pal.line, 0.1), { seed: 'hdoor' })
  b.board(dx + 6, dy + 7, dw - 12, 22, pal.low ? pal.glow : mix(pal.sky[2], pal.slate, 0.25), { seed: 'pane' })
  if (near) { b.ink(rect(dx + 6, dy + 7, dw - 12, 22), 1.1, { closed: true }); b.ink([[dx + dw / 2, dy + 7], [dx + dw / 2, dy + 29]], 1); b.dot(dx + dw - 6, dy + 44, 1.9, pal.brass) }
  forecastBoard(b, board, near)
  windChart(b, chart, near)
  for (const [i, y] of [-20, -12, -4].entries()) b.board(-22 - i * 2, y, 42 + i * 4, 6, i % 2 ? pal.plank[0] : pal.plank[2], { seed: `step${i}`, shadow: SHADOWS.flat })
  if (near) {
    b.line([[46, -202], [28, -206]], 2.2); b.cut([[28, -206], [19, -212], [21, -206], [19, -200]], pal.roof, { seed: 'vane' })
    b.line([[46, -202], [58, -203]], 2.2); b.cut([[63, -203], [55, -206.5], [55, -199.5]], pal.line, { seed: 'vane2' })
  }
  if (still) cups(b, HUT.hub[0], HUT.hub[1])
}

// The anemometer seen from the side. turn runs 0 to 1.
export function cups(b, x, y, turn = 0.1) {
  for (const d of [0, 1 / 3, 2 / 3]) {
    const c = Math.cos((turn + d) * Math.PI * 2) * 17
    b.line([[x, y], [x + c, y]], 1.6); b.dot(x + c, y + 0.6, 4, b.pal.roof)
  }
  b.dot(x, y, 2.2, b.pal.line)
}

function forecastBoard(b, state, near) {
  const { ctx, pal } = b
  const [x, y, w, h] = HUT.board
  b.board(x - 3, y - 3, w + 6, h + 6, pal.plank[2], { seed: 'bframe', shadow: SHADOWS.near })
  b.board(x, y, w, h, pal.night ? '#1b2032' : '#343a47', { seed: 'slate', paper: b.paperGrain })
  if (state === 'cloth') {
    b.torn([[x - 5, y - 5], [x + w + 5, y - 6], [x + w + 3, y + h * 0.78], [x + w * 0.6, y + h * 0.7], [x + w * 0.3, y + h * 0.82], [x - 4, y + h * 0.72]], pal.sheet, 'cloth', { rough: 1, lip: 0, shadow: SHADOWS.near })
    for (const k of [0.24, 0.5, 0.77]) b.ink([[x + w * k, y + 2], [x + w * (k + 0.02), y + h * 0.6]], 0.8, { alpha: 0.3 })
    return
  }
  if (state !== 'blank') {
    // the day's six, in chalk
    ctx.save()
    ctx.strokeStyle = '#f3efe2'; ctx.lineWidth = near ? 1.3 : 1.8; ctx.lineJoin = 'round'; ctx.globalAlpha = state === 'done' ? 0.55 : 0.95
    ;[PLANS.square, PLANS.left, PLANS.even, PLANS.right, PLANS.tail, PLANS.top].forEach((parts, i) => {
      const cw = w / 3, ch = (h - 8) / 2
      const f = frameFor(parts, cw - 4, ch - 3, 1)
      poly(ctx, outline(parts, { u: f.u, cx: x + (i % 3) * cw + 2 + f.cx, cy: y + 5 + Math.floor(i / 3) * ch + f.cy })); ctx.stroke()
    })
    ctx.restore()
    if (state === 'done') b.ink([[x + 5, y + h * 0.62], [x + w * 0.34, y + h - 8], [x + w - 6, y + 9]], 3, { colour: '#f6cd6c' })
  } else b.ink([[x + 8, y + 14], [x + 24, y + 10]], 4, { colour: '#6a7080', alpha: 0.4 })
  if (near) { b.board(x + 4, y + h + 1, w - 8, 3, pal.plank[0], { seed: 'ledge' }); b.board(x + 12, y + h - 1.4, 8, 2.6, '#f3efe2', { seed: 'chalk' }) }
}

function windChart(b, marked, near) {
  const { ctx, pal } = b
  const [x, y, w, h] = HUT.chart
  b.board(x, y, w, h, pal.sheet, { seed: 'chart', edge: 'deckle', shadow: SHADOWS.near, paper: b.paperGrain })
  const tones = ['#e77fa3', '#e3ac3f', '#55a39c', '#858ed0', '#8ba65b']
  const kinds = [PLANS.square, PLANS.tail, PLANS.even]
  for (let i = 0; i < 9; i++) {
    const cw = (w - 10) / 3 - 2, ch = (h - 11) / 3 - 2
    const cx = x + 5 + (i % 3) * ((w - 10) / 3), cy = y + 7 + Math.floor(i / 3) * ((h - 11) / 3)
    const f = frameFor(kinds[i % 3], cw, ch, 1.5)
    const edge = outline(kinds[i % 3], { u: f.u, cx: cx + f.cx, cy: cy + f.cy })
    if (i < marked) { poly(ctx, edge); ctx.fillStyle = tones[(i * 2) % 5]; ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 0.9; ctx.stroke() }
    else strokePencil(ctx, edge, { closed: true, dash: [1.8, 1.6], width: 0.9 })
  }
  if (near) { b.pin(x + 5, y + 4, 2.3); b.pin(x + w - 5, y + 4, 2.3) }
}

// The relay hut: a low round-backed roof of tarred card, one lit window, the door ajar.
export function relayHut(b, { near = true, open = true, figure = true } = {}) {
  const { ctx, pal } = b
  const w = RELAY.w
  ground(b, w * 0.58, 7)
  const arch = (r, k) => Array.from({ length: 29 }, (_, i) => { const a = Math.PI - (i / 28) * Math.PI; return [Math.cos(a) * r, -40 - Math.pow(Math.sin(a), 0.8) * k] })
  const tar = pal.night ? '#4d4467' : mix(pal.roof, pal.line, 0.25)
  b.torn([[-w / 2 - 6, 0], ...arch(w / 2 + 6, 78), [w / 2 + 6, 0]], tar, 'barrel', { rough: 1.4, lip: near ? 2.4 : 1, shadow: SHADOWS.lifted })
  ctx.save(); poly(ctx, [[-w / 2 + 5, 0], ...arch(w / 2 - 5, 64), [w / 2 - 5, 0]]); ctx.clip()
  boards(b, -w / 2, -112, w, 114, near ? 12 : 7, 'relay', { shadow: false, tones: pal.night ? ['#5b5574', '#514b69', '#665f80', '#49435f'] : pal.plank })
  ctx.restore()
  b.ink(arch(w / 2 - 5, 64), 1.4, { alpha: 0.6 })
  b.board(39, -140, 9, 40, pal.slate, { seed: 'pipe', shadow: SHADOWS.near }); b.cut([[34, -139], [53, -139], [43.5, -147]], pal.slate, { seed: 'cowl', shadow: SHADOWS.flat })
  const frame = pal.night ? '#8d84a6' : pal.postLight
  const [x, y, ww, wh] = RELAY.window
  b.board(x - 4, y - 4, ww + 8, wh + 8, frame, { seed: 'wframe', shadow: SHADOWS.near })
  b.board(x, y, ww, wh, pal.glow, { seed: 'glass' })
  b.board(x + 2, y + 2, ww - 4, wh * 0.45, pal.glowPale, { seed: 'glass2' })
  if (figure) {
    // whoever is at the set: a head, headphones, one hand on the dial
    const ink = '#3a2c3a'
    ctx.save(); poly(ctx, rect(x, y, ww, wh)); ctx.clip()
    ctx.fillStyle = ink
    ctx.beginPath(); ctx.ellipse(x + 17, y + 15.5, 6, 7.2, 0, 0, Math.PI * 2); ctx.fill()
    poly(ctx, [[x + 5, y + wh + 2], [x + 7, y + 28], [x + 14, y + 23.5], [x + 21, y + 23.5], [x + 27, y + 28], [x + 35, y + 32], [x + 37, y + wh + 2]]); ctx.fill()
    ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + 17, y + 13.5, 8, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke()
    b.dot(x + 9.4, y + 16, 2.8, ink); b.dot(x + 24.6, y + 16, 2.8, ink)
    b.board(x + 33, y + 26, 14, 15, ink, { seed: 'set' }); b.dot(x + 40, y + 31, 2, pal.glowPale)
    ctx.restore()
  }
  b.board(x + ww / 2 + 4, y, 2.6, wh, frame, { seed: 'mull' }); b.board(x, y + wh * 0.16, ww, 2.2, frame, { seed: 'bar' })
  const [dx, dy, dw, dh] = RELAY.door
  b.board(dx - 3, dy - 3, dw + 6, dh + 3, frame, { seed: 'rframe', shadow: SHADOWS.flat })
  b.board(dx, dy, dw, dh, open ? mix(pal.glow, pal.wood, 0.2) : pal.door, { seed: 'rdoor' })
  if (open) {
    b.board(dx + 2, dy + 2, dw - 4, dh * 0.4, pal.glowPale, { seed: 'rin' })
    if (near) {
      b.board(dx + 3, dy + 34, dw - 6, 3, pal.post, { seed: 'rshelf' })
      for (const [i, c] of ['#93285c', '#55a39c', '#858ed0'].entries()) b.board(dx + 8 + i * 6, dy + 24, 4.6, 10, c, { seed: `log${i}` })
    }
    b.cut([[dx - 1, dy - 1], [dx - 14, dy + 4], [dx - 14, 4], [dx - 1, 0]], pal.night ? '#6a6285' : pal.post, { shadow: SHADOWS.near, seed: 'rleaf' })
  } else b.dot(dx + dw - 6, dy + dh * 0.52, 2, pal.brass)
}
