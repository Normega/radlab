// C. The ridge. Each breath is torn into one stretch of a ridge line; six make a strip,
// and the strip becomes the nearest hill. Nothing flies. It moves only in steps.

import { ridgeOf } from '../ridge.js'
import { drawYard, baked, drawRidge, HILLS, CREAM } from '../paint.js'
import { layoutOf, flyer, drawLive, drawFlyer, drawPeg, clamp01 } from './common.js'

const DRAW_S = 1.8, SETTLE_S = 2.4
const stepped = (x, n) => Math.floor(clamp01(x) * n) / n
const shiftOf = (id) => ((id * 0.381966) % 1 + 1) % 1

// Hills one behind another, nearest first in `layers`; `back` moves them all back by
// that many places (0 to 1) to make room for a new one.
export function drawHills(ctx, layers, { w, top, bottom, back = 0, places = 7 }) {
  const gap = (bottom - top) / (places + 0.6)
  for (let k = Math.min(layers.length, places) - 1; k >= 0; k--) {
    const at = k + back
    if (at > places - 0.5) continue
    drawRidge(ctx, layers[k].ridge.pts, {
      x: 0, w, bottom, y: bottom - gap * (at + 0.5), h: gap * 1.5 * (1 - 0.07 * at),
      colour: HILLS[Math.max(0, HILLS.length - 1 - Math.round(at))], shift: shiftOf(layers[k].id),
      swell: gap * 0.45, phase: layers[k].id * 2.4,
    })
  }
}

export const hillLayers = (rounds) => [...rounds].reverse().map((r, i) => ({ id: r.id ?? i, ridge: ridgeOf(r.kites, { seed: (r.id ?? i) + 1 }) }))

export function createRidge({ wind, still, earlier = [] }) {
  const kites = []
  const times = []
  const bg = baked()
  const layers = hillLayers(earlier)
  let over = null
  return {
    kiteDone(kite, t) { kites.push(flyer(kite, kites.length, t)); times.push(t) },
    roundDone(t) { over = t },
    steers: () => false,
    pointer() {},
    draw(ctx, box, t, live) {
      const base = layoutOf(box.w, box.h, wind)
      const lay = { ...base, peg: { x: box.w / 2, y: box.h * 0.5 }, live: { x: box.w / 2, y: box.h * 0.5 - 7 * base.u * 0.9 }, u: base.u * 0.9 }
      bg(ctx, box, 'sky', (c) => drawYard(c, { ...base, dir: wind.dir, hills: false }))
      const top = box.h * 0.66, bottom = box.h
      const settle = over === null ? 0 : still ? 1 : stepped((t - over - 0.8) / SETTLE_S, 6)
      drawHills(ctx, layers, { w: box.w, top, bottom, back: settle, places: 5 })

      // The sheet the ridge is cut on.
      const card = { x: box.w * 0.05, w: box.w * 0.9, y: box.h * 0.52, h: box.h * 0.2 }
      const ridge = ridgeOf(kites.map((k) => k.parts), { seed: 99 })
      const done = kites.length
      const newest = done ? (still ? 1 : stepped((t - times[done - 1]) / DRAW_S, 6)) : 1
      const inked = done ? ridge.spans[done - 1 - (newest < 1 ? 1 : 0)]?.[1] ?? 0 : 0
      if (settle < 1) {
        ctx.fillStyle = 'rgba(38,42,61,0.12)'; ctx.fillRect(card.x + 2, card.y + 3, card.w, card.h)
        ctx.fillStyle = CREAM; ctx.fillRect(card.x, card.y, card.w, card.h)
        ctx.fillStyle = 'rgba(38,42,61,0.4)'
        for (const [x0] of ridge.spans.slice(1)) ctx.fillRect(card.x + x0 * card.w, card.y + card.h - 7, 1, 5)
      }
      const gap = (bottom - top) / 5.6
      const strip = {
        x: card.x * (1 - settle), w: card.w + (box.w - card.w) * settle,
        y: (card.y + card.h - 4) + (bottom - gap * 0.5 - (card.y + card.h - 4)) * settle,
        h: card.h * 0.82 + (gap * 1.5 - card.h * 0.82) * settle,
      }
      if (done) {
        const span = ridge.spans[done - 1]
        if (newest < 1) drawRidge(ctx, ridge.pts, { ...strip, bottom: strip.y + 3, colour: CREAM, pencil: true, upTo: span[0] + (span[1] - span[0]) * newest })
        if (inked > 0) drawRidge(ctx, ridge.pts, { ...strip, bottom: settle ? bottom : strip.y + 3, colour: HILLS[5], upTo: settle ? 1 : inked })
      }
      if (over === null) { drawPeg(ctx, lay.peg.x, lay.peg.y); drawLive(ctx, lay, live, still) }
      else if (kites.length) {
        // The last kite stays up over the new hill.
        const f = { ...kites.at(-1), slot: 1, colour: 'rose' }
        const peg = { x: box.w * (wind.dir > 0 ? 0.3 : 0.7), y: box.h * 0.5 }
        drawFlyer(ctx, f, { peg, reach: box.h * 0.36, us: lay.u * 0.6, wind, t: still ? 3 : t })
        drawPeg(ctx, peg.x, peg.y)
      }
    },
  }
}
