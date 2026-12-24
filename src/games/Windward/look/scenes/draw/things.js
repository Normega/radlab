// Everything on the hill that is not a building: fence, bells, gate, wall, tree, mast, the workbench.
// Drawn in its own units like the buildings; see sizes.js.

import { SHADOWS, noise1, rng } from '../../paper/index.js'
import { sag, spline } from '../curve.js'
import { FRAME, GATE, MAST } from '../sizes.js'
import { mix } from './brush.js'
import { PLANS, pinnedPlan, poly } from './kites.js'
import { ground } from './buildings.js'

// Spars leaning on a wall to their left.
export function spars(b) {
  const { pal } = b
  const c = [pal.plank[2], pal.postLight, pal.plank[0], pal.plank[2]]
  for (const [i, x] of [0, 6, 11, 17].entries()) b.cut([[x, 0], [x + 2.6, 0], [x - 12 + i, -84 + i * 7], [x - 14.6 + i, -84 + i * 7]], c[i], { shadow: SHADOWS.flat, seed: `spar${i}` })
  b.ink([[-6, -38], [11, -34]], 2.2, { colour: '#c65a83' })
}

export function bench(b) {
  const { ctx, pal } = b
  ground(b, 60, 4.5, 0)
  for (const x of [-44, 36]) b.cut([[x, -30], [x + 7, -30], [x + 10, 0], [x + 4, 0]], pal.post, { seed: `leg${x}` })
  b.board(-38, -16, 80, 4, pal.post, { seed: 'rail' })
  b.board(-56, -36, 112, 8, pal.plank[2], { seed: 'top', shadow: SHADOWS.near })
  b.ink([[-50, -32], [-12, -31.6]], 0.8, { alpha: 0.3 }); b.ink([[4, -31], [46, -32]], 0.8, { alpha: 0.3 })
  // a roll of paper lying along it, and the kettle
  b.board(-50, -46, 44, 10, '#e9a7bf', { seed: 'roll', shadow: SHADOWS.flat })
  b.dot(-6, -41, 5, pal.sheet); ctx.strokeStyle = pal.line; ctx.lineWidth = 1; ctx.stroke(); b.dot(-6, -41, 1.6, pal.line)
  b.print([[18, -36], [15, -44], [19, -53], [31, -53], [35, -44], [32, -36]], mix('#4f7f92', pal.land[3], pal.night ? 0.5 : 0.1), 'kettle', { off: [1, -0.8], width: 1.4 })
  b.ink([[34, -46], [42, -53]], 2.4)
  ctx.strokeStyle = pal.line; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(25, -53, 7.5, Math.PI, 0); ctx.stroke()
}

// Five bars between two posts, with a cleat on each post for a tether.
export function gate(b) {
  const { pal } = b
  ground(b, 72, 5, 2)
  for (const [i, y] of [-58, -46, -34, -23, -12].entries()) b.board(-53, y, 106, 6.4, pal.plank[(i * 2 + 2) % 4], { seed: `bar${i}`, shadow: SHADOWS.flat })
  b.cut([[-52, -9], [-45, -9], [50, -56], [50, -51], [43, -51]], pal.plank[2], { seed: 'brace', shadow: SHADOWS.flat })
  for (const x of [-53, -3, 47]) b.board(x, -60, 6, 56, pal.plank[2], { seed: `stile${x}`, shadow: SHADOWS.flat })
  for (const [i, [x]] of GATE.ties.entries()) {
    b.board(x - 5.5, -76, 11, 78, pal.post, { seed: `post${i}`, shadow: SHADOWS.near })
    b.board(x - 7.5, -79, 15, 5, pal.postLight, { seed: `cap${i}`, shadow: SHADOWS.flat })
    b.ink([[x - 7, -67], [x + 7, -69]], 2.6)
  }
}

// One bell hung by its strap at 0,0; r is half its mouth. The tongue is a moving part unless `tongue`.
export function bell(b, r, { tongue = true } = {}) {
  const { ctx, pal } = b
  const h = r * 1.75
  b.line([[0, -r * 0.3], [0, r * 0.4]], Math.max(1.2, r * 0.16))
  if (tongue) { b.line([[0, r], [0, h + r * 0.5]], Math.max(1, r * 0.11)); b.dot(0, h + r * 0.55, r * 0.2, pal.line) }
  const side = [[0.2, 0.26], [0.46, 0.34], [0.6, 0.62], [0.68, 1.2], [0.82, 1.6], [1.04, 1.92]].map(([x, y]) => [x * r, y * r])
  b.print([...side, ...side.map(([x, y]) => [-x, y]).reverse()], pal.brass, `bell${r}`, { off: [r * 0.1, -r * 0.08], width: Math.max(1, r * 0.11) })
  b.line([[-r * 0.78, r * 1.52], [0, r * 1.62], [r * 0.78, r * 1.52]], Math.max(0.8, r * 0.07), pal.line, 0.6)
  b.line([[-r * 0.36, r * 0.62], [-r * 0.44, r * 1.24]], r * 0.13, '#fbeec4', pal.night ? 0.25 : 0.55)
  ctx.globalAlpha = 1
}

// The bell-keeper's frame: a beam on two posts with four bells, the lowest note the largest.
export function bellFrame(b, { tongues = true } = {}) {
  const { ctx, pal } = b
  const half = FRAME.w / 2
  ground(b, half + 8, 5, 0)
  for (const [i, x] of [-half + 6, half - 6].entries()) {
    b.board(x - 6, -FRAME.h, 12, FRAME.h + 2, pal.post, { seed: `fpost${i}`, shadow: SHADOWS.near })
    const d = i ? -1 : 1
    b.cut([[x + d * 6, -86], [x + d * 6, -96], [x + d * 28, -119], [x + d * 20, -119]], pal.plank[0], { seed: `strut${i}`, shadow: SHADOWS.flat })
  }
  b.board(-half - 8, FRAME.beam - 9, FRAME.w + 16, 12, pal.plank[2], { seed: 'beam', shadow: SHADOWS.near, turn: -0.008 })
  b.torn([[-half - 14, -137], [half + 14, -141], [half + 11, -128], [-half - 11, -125]], pal.roof, 'fcap', { rough: 1.2, lip: 0, shadow: SHADOWS.near, step: 2.5 })
  for (const [x, r] of FRAME.bells) { ctx.save(); ctx.translate(x, FRAME.beam + FRAME.hang); bell(b, r, { tongue: tongues }); ctx.restore() }
}

// A run of posts, each { x, y, s } with s its height in px, two wires, and a small bell in every other gap.
export function fence(b, posts, { bells = true, seed = 'fence', lean = 0.05 } = {}) {
  const { pal } = b
  const r = rng(seed)
  const tops = posts.map((p) => ({ ...p, turn: (r() - 0.5) * lean * 2 }))
  const wire = (f, dip) => tops.slice(1).forEach((p, i) => {
    const q = tops[i]
    b.line(sag([q.x + q.turn * q.s * f, q.y - q.s * f], [p.x + p.turn * p.s * f, p.y - p.s * f], Math.abs(p.x - q.x) * dip, 8), Math.max(0.9, Math.min(1.7, (p.s + q.s) / 70)), pal.line, 0.8)
  })
  wire(0.52, 0.02)
  for (const [i, p] of tops.entries()) {
    const wide = Math.max(2.2, p.s * 0.115)
    b.at(p.x, p.y, 1, () => b.board(-wide / 2, -p.s, wide, p.s + 2, i % 3 ? pal.post : pal.plank[3], { seed: `${seed}${i}`, shadow: p.s > 16 ? SHADOWS.near : SHADOWS.flat }), p.turn)
  }
  wire(0.86, 0.03)
  if (bells) tops.slice(0, -1).forEach((p, i) => {
    if (i % 2 === 0) return
    const q = tops[i + 1]
    b.at((p.x + q.x) / 2, (p.y + q.y) / 2 - ((p.s + q.s) / 2) * 0.86 + Math.abs(q.x - p.x) * 0.03, 1, () => bell(b, Math.max(2.4, p.s * 0.085)))
  })
}

// The white louvred box on legs that weather readings are taken from.
export function screenBox(b) {
  const { pal } = b
  ground(b, 28, 4, 2)
  for (const [x, lean] of [[-18, -4], [14, 4]]) b.cut([[x, -46], [x + 4, -46], [x + 4 + lean, 0], [x + lean, 0]], pal.whiteDark, { seed: `bl${x}`, shadow: SHADOWS.flat })
  b.line([[-19, -14], [17, -36]], 1.8, pal.whiteDark)
  b.board(-25, -88, 50, 44, mix(pal.whiteDark, pal.line, 0.45), { seed: 'boxback', shadow: SHADOWS.near })
  for (let i = 0; i < 7; i++) b.board(-22, -85.5 + i * 5.7, 44, 4.2, pal.white, { seed: `lv${i}` })
  b.board(-1.5, -88, 3, 44, pal.whiteDark, { seed: 'mid' })
  b.cut([[-31, -90], [31, -94], [30, -87], [-30, -84]], pal.white, { seed: 'lid', shadow: SHADOWS.near })
}

// A sock on a pole, filled from the left.
export function windsock(b) {
  const { pal } = b
  b.board(-2, -150, 4, 152, pal.post, { seed: 'sockpole', shadow: SHADOWS.near })
  const rings = [[0, 12], [13, 10.6], [26, 9.2], [39, 7.8], [52, 6.4]]
  rings.slice(0, -1).forEach(([x, r], i) => {
    const [x2, r2] = rings[i + 1], y = -143 + i * i * 0.9, y2 = -143 + (i + 1) * (i + 1) * 0.9
    b.cut([[x + 2, y - r], [x2 + 2, y2 - r2], [x2 + 2, y2 + r2], [x + 2, y + r]], i % 2 ? pal.sheet : pal.roof, { seed: `ring${i}`, shadow: SHADOWS.flat })
  })
}

// The lattice mast. stays: how far each side its wires are pegged, or 0.
export function mast(b, { near = true, lamp = true, stays = 120 } = {}) {
  const { pal } = b
  const c = pal.night ? '#8f95b4' : pal.low ? '#54466a' : mix(pal.line, pal.sky[0], 0.25)
  const lw = near ? 2.6 : 8
  const half = (y) => 3 + (MAST.foot / 2) * (1 - y / MAST.h)
  if (stays) for (const [d, at] of [[-1, 0.62], [1, 0.62], [-0.72, 0.95], [0.72, 0.95]]) b.line([[0, -MAST.h * at], [d * stays, 2]], near ? 1.1 : 3.4, c, 0.7)
  for (const d of [-1, 1]) b.line([[d * half(0), 0], [d * half(MAST.h), -MAST.h]], lw, c)
  const n = near ? 13 : 5
  for (let i = 0; i < n; i++) {
    const y = (MAST.h / n) * i, y2 = (MAST.h / n) * (i + 1), a = half(y), z = half(y2)
    b.line([[-a, -y], [z, -y2]], lw * 0.6, c)
    if (near) b.line([[a, -y], [-z, -y2]], lw * 0.6, c)
    b.line([[-z, -y2], [z, -y2]], lw * 0.6, c)
  }
  for (const [y, k] of [[-MAST.h * 0.9, 34], [-MAST.h * 0.78, 24]]) {
    b.line([[-k, y], [k, y]], lw * 1.1, c)
    if (near) for (const x of [-k, k]) { b.dot(x, y - 4, 3, pal.white); b.dot(x, y - 9, 2.2, pal.white) }
  }
  b.line([[0, -MAST.h], [0, -MAST.h - 14]], lw, c)
  if (lamp) { b.dot(0, -MAST.h - 18, near ? 10 : 26, 'rgba(246, 205, 108, 0.3)'); b.dot(0, -MAST.h - 18, near ? 5 : 13, pal.glow) }
}

// The old tree on the crest, bent by years of the same wind. It marks the ridge from anywhere on the hill.
export function tree(b, { near = true } = {}) {
  const { pal } = b
  const trunk = spline([[0, 4], [1, -30], [-3, -66], [12, -96], [40, -118]], 6)
  const wide = trunk.map((_, i) => (near ? 9 : 13) * (1 - (i / trunk.length) * 0.7))
  const ring = [...trunk.map(([x, y], i) => [x - wide[i] / 2, y]), ...trunk.map(([x, y], i) => [x + wide[i] / 2, y + 2]).reverse()]
  if (near) ground(b, 40, 5, 12)
  b.torn([[-24, 6], [-7, -8], ...ring.slice(1, -1), [9, -8], [22, 6]], pal.post, 'trunk', { rough: near ? 1.2 : 0.4, lip: 0, shadow: near ? SHADOWS.near : false })
  if (near) for (const pts of [[[6, -88], [26, -86], [52, -92]], [[-2, -72], [14, -78], [30, -76]], [[24, -108], [22, -124], [34, -136]]]) b.ink(spline(pts, 6), 3.4, { colour: pal.post })
  // foliage: ragged wedges, thick by the trunk and streaming away with the wind
  const n = noise1('leaves')
  const leaves = (x, y, w, h, fill, seed) => {
    const top = [], low = []
    for (let i = 0; i <= 26; i++) {
      const t = i / 26, body = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.75)
      const lump = 0.72 + 0.28 * Math.abs(Math.sin(t * 9.5 + x)) + 0.12 * n(t * 7 + x)
      top.push([x + t * w, y - t * h * 0.32 - body * h * lump])
      low.push([x + t * w, y - t * h * 0.32 + body * h * 0.16 * (1 + n(t * 9 + y))])
    }
    b.torn([...top, ...low.reverse()], fill, seed, { rough: near ? 3 : 1.2, lip: near && !pal.low ? 1.8 : 0, shadow: near ? SHADOWS.near : false, step: 2.5 })
  }
  leaves(-6, -124, 96, 34, pal.leaf[0], 'leaf1')
  leaves(24, -98, 92, 28, pal.leaf[2], 'leaf3')
  leaves(-34, -100, 70, 24, pal.leaf[1], 'leaf2')
  if (near) leaves(12, -78, 62, 17, pal.leaf[0], 'leaf4')
}

// A dry wall between x0 and x1 (in px), standing on at(x), h px high.
export function stoneWall(b, x0, x1, at, h, { seed = 'wall', rows = 3, long = 1.9 } = {}) {
  const { ctx, pal } = b
  const r = rng(seed)
  const line = Array.from({ length: 41 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / 40; return [x, at(x)] })
  b.cut([...line.map(([x, y]) => [x, y - h * 0.92]), ...line.slice().reverse().map(([x, y]) => [x, y + 3])], mix(pal.stone[3], pal.line, 0.42), { shadow: SHADOWS.near, seed: `${seed}back` })
  const rh = h / (rows + 0.35)
  const stone = (x, y, w, sh, cap) => {
    const k = Math.min(w, sh) * 0.24, j = () => (r() - 0.5) * sh * 0.2
    const pts = [[x + k, y + j()], [x + w * 0.5, y + j() - sh * 0.05], [x + w - k, y + j()], [x + w, y + sh * 0.4 + j()], [x + w - k * 0.6, y + sh], [x + w * 0.45, y + sh + j() * 0.6], [x + k * 0.6, y + sh], [x, y + sh * 0.55 + j()]]
    b.torn(pts, pal.stone[Math.floor(r() * 4)], `${seed}${x.toFixed(0)}:${y.toFixed(0)}`, { rough: Math.min(1.3, sh * 0.05), lip: 0, shadow: cap ? SHADOWS.flat : false, step: 2.5 })
    ctx.save(); ctx.strokeStyle = pal.line; ctx.globalAlpha = 0.28; ctx.lineWidth = 0.9; poly(ctx, pts); ctx.stroke(); ctx.restore()
  }
  for (let row = 0; row < rows; row++) {
    let x = x0 + (row % 2 ? -rh * 0.7 : 0)
    while (x < x1) {
      const w = rh * (long * 0.62 + r() * long * 0.8)
      const a = Math.max(x, x0), z = Math.min(x + w - 1, x1)
      if (z - a > rh * 0.35) stone(a, at((a + z) / 2) - rh * (row + 1), z - a, rh - 0.8, false)
      x += w
    }
  }
  for (let x = x0 - 2; x < x1;) {
    const w = rh * (0.62 + r() * 0.5)
    stone(x, at(x + w / 2) - h - rh * 0.05, Math.min(w, x1 + 3 - x) - 0.6, rh * 0.62, true)
    x += w
  }
}

// A panel of old boards that keeps the wind off, with up to three plans pinned to it.
export function windbreak(b, { w = 190, h = 104, plans } = {}) {
  const { pal } = b
  for (const x of [-w / 2 + 4, -4, w / 2 - 12]) b.board(x, -h - 6, 9, h + 8, pal.post, { seed: `wb${x}`, shadow: SHADOWS.near })
  const r = rng('break')
  for (let i = 0; i < 6; i++) b.board(-w / 2 + (r() - 0.5) * 8, -h + 2 + i * (h - 14) / 6, w + (r() - 0.5) * 10, (h - 14) / 6 - 1.2, pal.plank[(i * 3) % 4], { seed: `wbb${i}`, shadow: SHADOWS.flat, turn: (r() - 0.5) * 0.012 })
  ;(plans ?? [PLANS.square, PLANS.tail, PLANS.top]).slice(0, 3).forEach((p, i) => pinnedPlan(b, (i - 1) * w * 0.31, -h + 9 + (i % 2) * 3, w * 0.24, h * 0.66, p, [-0.04, 0.02, 0.05][i]))
}

// A pole with cleats, for tying kites to.
export function tyingPole(b, h = 96) {
  const { pal } = b
  b.board(-3, -h, 6, h + 2, pal.post, { seed: `pole${h}`, shadow: SHADOWS.near })
  b.board(-9, -h + 5, 18, 4, pal.postLight, { seed: `arm${h}`, shadow: SHADOWS.flat })
  b.dot(0, -h, 3.4, pal.brass)
}
