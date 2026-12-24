// A small hill at one hour, drawn with the paper tools. It is the worked example for
// scenery: bands far to near, each a torn sheet with its cream core, a shadow and grain.

import { band, circle, cloud, loop } from './edges.js'
import { rng } from './rng.js'
import { drawSheet, grainOver, grainTile, printed } from './draw.js'
import { CREAM, SHADOWS, STOCKS } from './stocks.js'

export function drawHour(ctx, { w, h, dpr }, hour = 'morning', { seed = 'hill' } = {}) {
  const st = STOCKS[hour]
  const grain = grainTile({ dpr, tone: st.dark ? 'dark' : 'light' })
  const r = rng(`${seed}:${hour}`)
  const core = st.dark ? '#c9c6c0' : CREAM

  // sky: three sheets, the upper ones overlapping the lower
  ctx.fillStyle = st.sky[2]
  ctx.fillRect(0, 0, w, h)
  grainOver(ctx, null, grain)
  for (const [i, at] of [[1, 0.42], [0, 0.2]]) {
    ctx.save()
    ctx.translate(0, h * at); ctx.scale(1, -1)       // torn along its lower edge
    drawSheet(ctx, band({ x1: w, top: (x) => Math.sin(x / (60 + i * 30) + i) * 3, bottom: h, seed: `${seed}:sky${i}`, rough: 4, lip: 4 }),
      { fill: st.sky[i], core, grain, shadow: SHADOWS.flat, seed: `sky${i}` })
    ctx.restore()
  }

  const sunR = Math.min(w, h) * 0.085
  const sunAt = { morning: [0.3, 0.2], noon: [0.52, 0.12], overcast: [0.6, 0.2], dusk: [0.74, 0.44], night: [0.76, 0.18] }[hour]
  printed(ctx, circle(w * sunAt[0], h * sunAt[1], sunR), { fill: st.sun, grain, seed: `${seed}:sun`, ink: st.dark ? '#8d8a82' : undefined })
  if (st.dark) {
    ctx.fillStyle = CREAM
    for (let i = 0; i < 26; i++) {                    // stars are cut, so they are square-edged
      const x = r() * w, y = r() * h * 0.5, d = 1 + r() * 1.6
      ctx.beginPath(); ctx.moveTo(x, y - d); ctx.lineTo(x + d, y); ctx.lineTo(x, y + d); ctx.lineTo(x - d, y); ctx.fill()
    }
  }

  for (const [cx, cy, cw] of [[0.16, 0.3, 0.2], [0.62, 0.34, 0.16], [0.9, 0.14, 0.14]]) {
    drawSheet(ctx, loop(cloud(w * cx, h * cy, w * cw, w * cw * 0.3, { seed: `${seed}:c${cx}` }), { seed: `${seed}:cl${cx}`, rough: 1.6, lip: 0 }),
      { fill: st.cloud, grain, shadow: SHADOWS.near, seed: `c${cx}` })
  }

  const tops = [
    (x) => h * 0.56 + Math.sin(x / (w * 0.22) + 1) * h * 0.03,
    (x) => h * 0.64 - Math.sin(x / (w * 0.3)) * h * 0.035,
    (x) => h * 0.75 + Math.sin(x / (w * 0.18) + 2) * h * 0.02,
    (x) => h * 0.88 - Math.sin(x / (w * 0.4) + 0.5) * h * 0.015,
  ]
  tops.forEach((top, i) => {
    if (i === 2) {
      const patch = []
      for (let k = 0; k <= 20; k++) patch.push([w * (0.5 + 0.5 * (k / 20)), h * 0.7 - Math.sin((k / 20) * Math.PI) * h * 0.03])
      patch.push([w * 1.05, h * 0.78], [w * 0.5, h * 0.76])
      drawSheet(ctx, loop(patch, { seed: `${seed}:field`, rough: 2.5, lip: 3 }), { fill: st.field, core, grain, shadow: SHADOWS.flat, seed: 'field' })
    }
    drawSheet(ctx, band({ x1: w, top, bottom: h + 20, seed: `${seed}:land${i}`, rough: 4 + i, lip: 4 + i }),
      { fill: st.land[i], core, grain, shadow: SHADOWS.near, seed: `land${i}` })
  })

  // grass: a few short pale strokes on the nearest sheets
  ctx.strokeStyle = st.dark ? 'rgba(246, 239, 224, 0.25)' : 'rgba(246, 239, 224, 0.6)'
  ctx.lineWidth = 1.5; ctx.lineCap = 'round'
  for (let i = 0; i < 22; i++) {
    const x = r() * w, y = h * (0.8 + r() * 0.2), len = 8 + r() * 14
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + len / 2, y - 2, x + len, y); ctx.stroke()
  }
}
