// Baking each piece of a puppet once, and laying the baked pieces down for a pose.
// A redraw is some thirty drawImage calls and happens only on a step in which something moved.

import { grainTile } from '../paper/index.js'
import { cutter } from './cut.js'
import { apply, mul, rot, sc, solve, tr } from './rig.js'

const HEAD = new Set(['head', 'face', 'tuft'])
const PAD = 5                       // rig units of margin round a piece, for its shadow
const cache = new Map()
const MAX = 900

function bakePiece(def, side, { scale, dpr, hour, mode, haze }, seed) {
  const [x0, y0, x1, y1] = def.box
  const k = scale * dpr
  const w = Math.max(1, Math.ceil((x1 - x0 + PAD * 2) * k)), h = Math.max(1, Math.ceil((y1 - y0 + PAD * 2) * k))
  const face = document.createElement('canvas')
  face.width = w; face.height = h
  const ctx = face.getContext('2d')
  ctx.setTransform(k, 0, 0, k, (PAD - x0) * k, (PAD - y0) * k)
  const grain = mode === 'full' ? grainTile({ dpr, tone: hour === 'night' ? 'dark' : 'light' }) : null
  const g = cutter(ctx, { mode, hour, grain, unit: scale, haze, seed })
  def.draw(g, side)

  let shadow = null
  if (mode === 'full' && def.shadow !== false && g.shapes.length) {
    shadow = document.createElement('canvas')
    shadow.width = w; shadow.height = h
    const s = shadow.getContext('2d')
    const FAR = 4000                                         // draw off the canvas; only the shadow lands on it
    s.setTransform(k, 0, 0, k, (PAD - x0) * k - FAR, (PAD - y0) * k)
    s.shadowOffsetX = FAR
    s.fillStyle = '#000'
    for (const [blur, alpha] of [[0.5, 0.3], [2.2, 0.2]]) {
      s.shadowColor = `rgba(30, 32, 52, ${alpha})`
      s.shadowBlur = blur * k
      for (const line of g.shapes) {
        s.beginPath()
        line.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])))
        s.closePath(); s.fill()
      }
    }
  }
  return { face, shadow, x: x0 - PAD, y: y0 - PAD, w: x1 - x0 + PAD * 2, h: y1 - y0 + PAD * 2 }
}

function sprite(person, kind, id, side, o) {
  const key = `${person.id}|${kind}|${id}|${side}|${o.scale}|${o.dpr}|${o.hour}|${o.mode}|${o.haze ?? ''}`
  let s = cache.get(key)
  if (!s) {
    if (cache.size > MAX) cache.clear()
    s = bakePiece(person[kind][id], side, o, `${person.id}:${id}:${side}`)
    cache.set(key, s)
  }
  return s
}

// Which pieces a pose shows, far to near: [{ id, kind, side, bone, z, m }]
export function layers(person, pose) {
  const m = solve(person.dims, pose)
  const list = []
  for (const [id, def] of Object.entries(person.pieces)) {
    if (def.when && !def.when(pose)) continue
    for (const side of def.sides ?? ['']) {
      const hand = def.hand ? (pose.hands?.[side] ?? 'rest') : null
      if (def.hand && def.hand !== hand) continue
      const sign = side === 'L' ? -1 : 1
      const k = HEAD.has(def.bone) ? person.dims.headScale ?? 1 : 1
      list.push({ id, kind: 'pieces', side: sign, bone: def.bone + side, z: pose.z?.[id + side] ?? pose.z?.[id] ?? def.z, m: m[def.bone + side], k })
    }
  }
  for (const p of pose.props ?? []) {
    const def = person.props[p.id]
    const base = m[p.bone]
    const at = p.at ?? [0, 0]
    const k = p.scale ?? 1
    const mm = mul(p.upright
      ? mul(tr(...apply(base, at)), rot(p.rot ?? 0))
      : mul(mul(base, tr(at[0], at[1])), rot(p.rot ?? 0)), sc(k, k))
    list.push({ id: p.id, kind: 'props', side: 1, bone: p.bone, z: p.z ?? def.z ?? 84, m: mm, k })
  }
  return list.sort((a, b) => a.z - b.z)
}

// Draw one figure. ox, oy: where the middle of the feet goes, in CSS px. scale: px per rig unit.
export function drawFigure(ctx, person, pose, { scale, dpr = 1, hour = 'morning', mode = 'full', haze = null, ox = 0, oy = 0, flip = false, ground = true }) {
  const o = { scale, dpr, hour, mode, haze }
  const k = scale * dpr
  const base = [flip ? -k : k, 0, 0, k, ox * dpr, oy * dpr]
  const lean = flip ? -0.5 : 0.5
  for (const it of layers(person, pose)) {
    if (it.id === 'ground' && !ground) continue
    const s = sprite(person, it.kind, it.id, it.side, it.k === 1 ? o : { ...o, scale: Math.round(scale * it.k * 1000) / 1000 })
    if (s.shadow) {
      ctx.setTransform(...mul(base, mul(tr(lean, 1.5), it.m)))
      ctx.drawImage(s.shadow, s.x, s.y, s.w, s.h)
    }
    ctx.setTransform(...mul(base, it.m))
    ctx.drawImage(s.face, s.x, s.y, s.w, s.h)
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
}
