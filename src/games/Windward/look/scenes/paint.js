// Paint a place onto a canvas: all at once, or a little at a time.

import { deviceDensity } from '../paper/index.js'
import { brush } from './draw/brush.js'
import { PAINT } from './draw/places.js'
import { HOUR_OF, layoutFor } from './layout.js'

const MOST = 5e6      // device pixels in one picture: 20 MB, a large laptop at 1x

export function densityFor(w, h) {
  const d = deviceDensity()
  return w * h * d * d > MOST ? Math.max(1, Math.sqrt(MOST / (w * h))) : d
}

// Returns { canvas, layout, step(ms) }. step paints for about that long and says whether it is done.
export function painter({ place, w, h, hour = HOUR_OF[place], dpr = densityFor(w, h), ...options }) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * dpr))
  canvas.height = Math.max(1, Math.round(h * dpr))
  const ctx = canvas.getContext('2d')
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
  const layout = layoutFor(place, w, h)
  let work = null
  return {
    canvas, layout,
    step(ms = Infinity) {
      const until = performance.now() + ms
      work ??= PAINT[place](brush(ctx, { w, h, dpr, hour }), layout, options)
      while (!work.next().done) if (performance.now() >= until) return false
      return true
    },
  }
}

export function paintScene(options) {
  const p = painter(options)
  p.step()
  return p.canvas
}
