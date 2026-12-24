// B. The train. Every kite joins one line. Between breaths, and after the round, a
// finger may lead it; left alone it follows the wind.

import { flightPose, tailShape, meanTraits } from '../flight.js'
import { createTrain, stepTrain, onLine, placeOnLine } from '../train.js'
import { drawHill, baked, drawPeg } from '../paint.js'
import { stampKite, stampTail, inkFor } from '../paperKite.js'
import { layoutOf, flyer, drawLive, clamp01, ease, lerp, LAUNCH_S } from './common.js'

const TAU = Math.PI * 2

// The train drawn from a peg, a bend and a lead. Shared with the home view.
export function drawTrain(ctx, cars, { peg, ctrl, lead, us, wind, t, from, fromU, now, ink = inkFor() }) {
  ctx.strokeStyle = ink.string
  ctx.lineWidth = 0.9
  ctx.beginPath(); ctx.moveTo(peg.x, peg.y - 12); ctx.quadraticCurveTo(ctrl.x, ctrl.y, lead.x, lead.y); ctx.stroke()
  for (let i = cars.length - 1; i >= 0; i--) {
    const f = cars[i]
    const at = onLine(peg, ctrl, lead, placeOnLine(i))
    const p = from ? ease(clamp01((now - f.t0) / LAUNCH_S)) : 1
    const x = from ? lerp(from.x, at.x, p) : at.x, y = from ? lerp(from.y, at.y, p) : at.y
    const u = from ? lerp(fromU, us, p) : us
    const rot = (at.rot + 0.1 * (1 - f.traits.hang) * Math.sin(TAU * t / (2.2 + 2 * f.traits.tail) + i * 1.9)) * p
    const down = stampKite(ctx, f.parts, f.colour, { x, y, u, rot })
    const sx = x - Math.sin(rot) * down, sy = y + Math.cos(rot) * down
    const dx = -Math.sin(rot) * 0.6, dy = Math.cos(rot) * 0.6 + 0.5
    const d = Math.hypot(dx, dy), unit = u * 4.5 * p
    stampTail(ctx, tailShape(f.traits, wind, t, { slot: i, n: 6 }).map(([al, ac]) => [sx + (dx * al - dy * ac) / d * unit, sy + (dy * al + dx * ac) / d * unit]), f.colour, u * 0.45, ink)
  }
}

// Where the wind alone would put the lead.
export function windLead(traits, wind, t, { peg, reach }, slot = 1) {
  const pose = flightPose(traits, wind, t, { slot })
  return { x: peg.x + reach * pose.len * Math.sin(pose.a), y: peg.y - reach * pose.len * Math.cos(pose.a) }
}

export function createTrainScene({ wind, still, hour = 'morning' }) {
  const cars = []
  const ink = inkFor(hour)
  const state = createTrain()
  const bg = baked()
  let last = 0, open = false, over = false
  return {
    kiteDone(kite, t) { cars.push(flyer(kite, cars.length, t)) },
    roundDone() { over = true },
    steers: () => cars.length > 0 && !open,
    pointer(type, x, y) {
      if (!cars.length || open) { state.held = null; return }
      state.held = type === 'up' ? null : { x, y }
    },
    nudge(dx, dy) {
      if (!cars.length || open || !state.lead) return
      state.held = { x: state.lead.x + dx * 40, y: state.lead.y + dy * 40 }
    },
    draw(ctx, box, t, live) {
      const lay = layoutOf(box.w, box.h, wind)
      const dt = Math.min(0.1, Math.max(0, t - last)); last = t
      open = live.open
      if (open) state.held = null                        // hands belong to the breath
      bg(ctx, box, hour, (c, b) => drawHill(c, b, hour))
      if (cars.length) {
        const reach = lay.reach * (0.58 + 0.085 * cars.length)
        const auto = windLead(meanTraits(cars.map((c) => c.traits)), wind, still ? 4 : t, { peg: lay.peg, reach: reach / 0.92 })
        stepTrain(state, { peg: lay.peg, auto, reach, dt: still && !state.held ? 10 : dt, t })
        if (over && state.trace.length > 1) {
          ctx.strokeStyle = 'rgba(38,42,61,0.35)'; ctx.lineWidth = 1; ctx.setLineDash([1, 6]); ctx.lineCap = 'round'
          ctx.beginPath(); state.trace.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke()
          ctx.setLineDash([]); ctx.lineCap = 'butt'
        }
        drawTrain(ctx, cars, { peg: lay.peg, ctrl: state.ctrl, lead: state.lead, us: lay.us * 0.85, wind, t: still ? 4 : t, from: still ? null : lay.live, fromU: lay.u, now: t, ink })
      }
      drawPeg(ctx, lay.peg.x, lay.peg.y)
      if (!over) drawLive(ctx, lay, live, still, ink)
    },
  }
}
