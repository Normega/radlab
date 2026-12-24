// The teachers, small and far off, baked into the picture. They are the cast's own puppets at work,
// each on a cream edge so that a figure 25 px tall still reads against the hill.

import { PEOPLE } from '../../cast/people.js'
import { poseAt } from '../../cast/poses.js'
import { drawFigure } from '../../cast/stage.js'

export function farFigure(b, who, { x, y, height }, flip = false) {
  const person = PEOPLE[who]
  if (!person) return
  const { ctx, dpr, pal } = b
  const w = height * 1.1, h = height * 1.35, foot = height * 1.24
  const one = () => { const c = document.createElement('canvas'); c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr); return c }
  const figure = one(), edge = one()
  drawFigure(figure.getContext('2d'), person, poseAt(person, 'work', 0, { idle: false }), { scale: height / 200, dpr, hour: pal.hour, mode: 'far', ox: w / 2, oy: foot, flip, ground: false })
  const e = edge.getContext('2d')
  e.drawImage(figure, 0, 0)
  e.globalCompositeOperation = 'source-in'
  e.fillStyle = pal.kiteCore; e.fillRect(0, 0, edge.width, edge.height)
  const r = Math.max(0.9, Math.min(1.8, height / 34))
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    ctx.drawImage(edge, x - w / 2 + Math.cos(a) * r, y - foot + Math.sin(a) * r, w, h)
  }
  ctx.drawImage(figure, x - w / 2, y - foot, w, h)
}
