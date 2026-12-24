// What the three scenes share: where things stand, the live kite, and a flock of kites
// flying from one peg (used by "let go" and by the packaged sky).

import { flightPose, tailShape, traitsOf, partsOf } from '../flight.js'
import { drawKite, drawPlan, drawPeg, INK, CREAM } from '../paint.js'
import { stampKite, stampTail, stampString, inkFor, COLOURS } from '../paperKite.js'

export const clamp01 = (x) => Math.max(0, Math.min(1, x))
export const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
export const lerp = (a, b, t) => a + (b - a) * t
export const LAUNCH_S = 2.8
// A rise that starts at once: half way to its place in the first 0.6 s of 2.8.
export const easeOut = (x) => 1 - Math.pow(1 - x, 3)

// peg: where the kites tie on, as shares of the box: { x, y, side, room }. Given one, the
// kites lean to the side with more room; without one the wind picks the side.
export function layoutOf(w, h, wind, pegAt) {
  const groundY = Math.round(h * 0.82)
  const u = Math.min(h * 0.03, w * 0.045)               // px per second of breath, live kite
  const peg = pegAt ? { x: pegAt.x * w, y: pegAt.y * h } : { x: Math.round(w * (wind.dir > 0 ? 0.3 : 0.7)), y: groundY }
  const room = pegAt?.room ? pegAt.room * w : wind.dir > 0 ? w - peg.x : peg.x
  const reach = Math.min((pegAt ? peg.y : h) * 0.72, room * 1.12)
  return { w, h, groundY, u, us: Math.max(4.5, Math.min(12, reach * 0.027)), peg, live: { x: peg.x, y: groundY - 7 * u }, reach }
}
// The wind as it blows in a box whose tie-on point is fixed by the scenery.
// `side` (1 right, -1 left) says which way they lean there; `room` is the share of the
// width they may use on that side, when something stands in it.
export const windAt = (wind, pegAt) => (pegAt ? { ...wind, dir: pegAt.side ?? (pegAt.x <= 0.5 ? 1 : -1) } : wind)

export const flyer = (kite, slot, t0, colour) => ({
  parts: partsOf(kite), traits: traitsOf(kite), slot, t0, colour: colour ?? COLOURS[slot % COLOURS.length], px: 0, py: 0,
})

// The kite being made. `live`: { open, parts, plan, bead, colour }. Spars grow; the sail
// comes when the kite is whole, so nothing here says how a breath is going.
export function drawLive(ctx, lay, live, still, ink = inkFor()) {
  const { x, y } = lay.live
  stampString(ctx, lay.peg.x, lay.peg.y - 12, x + 4, (y + lay.peg.y) / 2, x, y, ink)
  if (ink.dark) { ctx.fillStyle = 'rgba(246,239,224,0.9)'; ctx.fillRect(x - lay.u * 5, y - lay.u * 7, lay.u * 10, lay.u * 14) }
  if (live.plan) drawPlan(ctx, live.plan, { x, y, u: lay.u })
  if (live.open && live.parts) {
    const parts = still ? Object.fromEntries(Object.entries(live.parts).map(([p, ms]) => [p, Math.floor(ms / 500) * 500])) : live.parts
    drawKite(ctx, parts, { x, y, u: lay.u, sail: false, max: lay.peg.y - y - 6 })
    ctx.fillStyle = INK
    ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill()
  }
  if (live.bead && live.plan) {
    const dir = { in: [0, -1], out: [0, 1], pause: [1.5, 0], rest: [-1.5, 0] }[live.bead.part]
    const d = live.bead.through * live.plan[live.bead.part] / 1000 * lay.u
    ctx.fillStyle = CREAM; ctx.strokeStyle = INK; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.arc(x + dir[0] * d, y + dir[1] * d, 5, 0, 7); ctx.fill(); ctx.stroke()
  }
}

// One kite of a flock. `rise` 0 to 1 is how far it has got from `from` to its place.
export function drawFlyer(ctx, f, { peg, reach, us, from, fromU, wind, t, amp = 1, rise = 1, quick = false, tail = true, line = true, ink = inkFor(), pegTop = 12 }) {
  const pose = flightPose(f.traits, wind, t, { slot: f.slot, amp, pullX: f.px, pullY: f.py })
  const tx = peg.x + reach * pose.len * Math.sin(pose.a), ty = peg.y - reach * pose.len * Math.cos(pose.a)
  const p = quick ? easeOut(rise) : ease(rise)
  const x = from ? lerp(from.x, tx, p) : tx, y = from ? lerp(from.y, ty, p) : ty
  const u = from ? lerp(fromU ?? us, us, p) : us
  const rot = pose.rot * p
  if (line) stampString(ctx, peg.x, peg.y - pegTop, lerp(peg.x, x, 0.55) + (x - peg.x) * 0.08, lerp(peg.y, y, 0.55) + reach * 0.06 * p, x, y, ink)
  // The tail goes down first, so the kite's cream edge sits over where it is tied.
  const down = (f.parts.in > 0 && f.parts.out > 0 ? f.parts.out / 1000 : 1.3) * u
  if (tail && p > 0.05) {
    const sx = x - Math.sin(rot) * down, sy = y + Math.cos(rot) * down
    const far = Math.hypot(peg.x - x, peg.y - y) || 1
    let dx = (peg.x - x) * 0.45 / far, dy = 0.8 + (peg.y - y) * 0.45 / far
    const d = Math.hypot(dx, dy); dx /= d; dy /= d
    const unit = u * 8 * p
    const pts = tailShape(f.traits, wind, t, { slot: f.slot, amp }).map(([along, across]) => [sx + (dx * along - dy * across) * unit, sy + (dy * along + dx * across) * unit])
    stampTail(ctx, pts, f.colour, u * 0.5, ink)
  }
  stampKite(ctx, f.parts, f.colour, { x, y, u, rot })
  return { x, y }
}

export { drawPeg }
