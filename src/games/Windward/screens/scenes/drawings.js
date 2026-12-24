// Paper things lying about in a scene, each drawn once and kept as a picture. What the
// teachers give is their own drawing from look/cast, so it is the same in the hand and on
// the grass.

import { paper } from '../../look'
import { PEOPLE } from '../../look/cast/people.js'
import { cutter } from '../../look/cast/cut.js'

const { TRACING, SHADOWS, drawSheet, sheet } = paper
const PAD = 3

const GIVEN = { spool: ['kitemaker', 'spool'], bell: ['bellkeeper', 'bell'], log: ['forecaster', 'page'], slips: ['operator', 'slips'], book: ['operator', 'book'] }
const OWN = {
  // the tracing sheet, folded twice
  folded: { w: 112, h: 30, draw(ctx, grain) {
    drawSheet(ctx, sheet(102, 11, { x: 4, y: 14, edge: 'cut', seed: 'f1' }), { fill: TRACING, grain, seed: 'f1' })
    drawSheet(ctx, sheet(98, 10, { x: 7, y: 5, edge: 'cut', seed: 'f2' }), { fill: '#f1f4ef', grain, shadow: SHADOWS.flat, seed: 'f2' })
  } },
}
function drawingOf(name) {
  if (OWN[name]) return OWN[name]
  const [who, id] = GIVEN[name] ?? []
  const prop = PEOPLE[who]?.props?.[id]
  if (!prop) return null
  const [x0, y0, x1, y1] = prop.box
  return {
    w: x1 - x0 + PAD * 2, h: y1 - y0 + PAD * 2,
    draw(ctx, grain, hour, unit) {
      ctx.translate(PAD - x0, PAD - y0)
      ctx.save(); ctx.fillStyle = 'rgba(30, 32, 52, 0.22)'
      ctx.beginPath(); ctx.ellipse((x0 + x1) / 2, y1 - 1, (x1 - x0) * 0.46, 2.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore()
      prop.draw(cutter(ctx, { hour, grain, unit, seed: `lying:${id}` }), 1)
    },
  }
}

export const isDrawn = (name) => name in OWN || name in GIVEN
export const shapeOf = (name) => { const d = drawingOf(name); return d ? d.w / d.h : 1 }

// The picture's address, baked `tall` CSS px high.
export function pictureOf(name, hour, tall = 150) {
  const d = drawingOf(name)
  if (!d) return Promise.resolve('')
  const k = tall / d.h, dpr = paper.deviceDensity()
  return paper.bakedURL(`scene|${name}|${hour}|${tall}|${dpr}`, () => paper.bake(d.w * k, d.h * k, (ctx) => {
    ctx.scale(k, k)
    d.draw(ctx, paper.grainTile({ dpr }), hour, k)
  }, { dpr }))
}
