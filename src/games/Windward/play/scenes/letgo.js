// A. Let go. Each finished kite leaves the peg and flies as it was made. Nothing is
// asked of the player until the round is over, when a finger may lean the six.

import { drawHill, baked } from '../paint.js'
import { inkFor } from '../paperKite.js'
import { layoutOf, flyer, drawLive, drawFlyer, drawPeg, clamp01, LAUNCH_S } from './common.js'

export const CALM = 0.3                                   // how much the sky moves while a kite is being made

export function createLetGo({ wind, still, hour = 'morning' }) {
  const flown = []
  const ink = inkFor(hour)
  const bg = baked()
  const pull = { x: 0, y: 0, on: false }
  let amp = 1, over = false, last = 0
  return {
    kiteDone(kite, t) { flown.push(flyer(kite, flown.length, t)) },
    roundDone() { over = true },
    steers: () => over,
    pointer(type, x, y, box) {
      if (!over) return
      pull.on = type !== 'up'
      if (pull.on) { pull.x = Math.max(-1, Math.min(1, (x - box.w / 2) / (box.w / 2))); pull.y = Math.max(-1, Math.min(1, (y - box.h * 0.4) / (box.h * 0.4))) }
    },
    nudge(dx) { if (over) { pull.on = true; pull.x = Math.max(-1, Math.min(1, pull.x + dx * 0.34)) } },
    draw(ctx, box, t, live) {
      const lay = layoutOf(box.w, box.h, wind)
      const dt = Math.min(0.1, Math.max(0, t - last)); last = t
      bg(ctx, box, hour, (c, b) => drawHill(c, b, hour))
      amp += ((live.open ? CALM : 1) - amp) * (1 - Math.exp(-dt / 1.2))
      for (const f of flown) {
        // A kite that hangs answers a pull slowly; the rest come round sooner.
        const k = 1 - Math.exp(-dt / (0.35 + 1.1 * f.traits.hang))
        f.px += ((pull.on ? pull.x : 0) - f.px) * k
        f.py += ((pull.on ? pull.y : 0) - f.py) * k
        drawFlyer(ctx, f, { ...lay, from: lay.live, fromU: lay.u, wind, t: still ? 3 + f.slot : t, amp: still ? 1 : amp, rise: still ? 1 : clamp01((t - f.t0) / LAUNCH_S), ink })
      }
      drawPeg(ctx, lay.peg.x, lay.peg.y)
      if (!over) drawLive(ctx, lay, live, still, ink)
    },
  }
}
