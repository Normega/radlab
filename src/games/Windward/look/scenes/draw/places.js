// The six places, painted far to near. Each is a generator that rests between pieces,
// so a slow phone can paint one over several frames without a stutter.

import { SHADOWS, rng } from '../../paper/index.js'
import { COLOURS } from '../../kite/colourways.js'
import { curve, sag, spline } from '../curve.js'
import { hillLine } from '../hillLine.js'
import { MAST } from '../sizes.js'
import { mix } from './brush.js'
import { relayHut, shed, weatherHut } from './buildings.js'
import { SAMPLE_KITES, flyKite, poly } from './kites.js'
import { farFigure } from './people.js'
import { bellFrame, bench, fence, gate, mast, screenBox, spars, stoneWall, tree, tyingPole, windbreak, windsock } from './things.js'

const put = (b, t, draw, ...args) => t && b.at(t.x, t.y, t.s, () => draw(b, ...args))
const patch = (b, l, pts) => pts.map(([x, y]) => [x * l.w, y * l.h])

function* heavens(b, l, { sun = true } = {}) {
  const [a, z] = l.points.sky
  b.sky(l.points.horizon * l.h, [a, z], `${l.place}sky`)
  yield
  if (b.pal.night) b.stars({ x: 0, y: 0, w: l.w, h: l.points.horizon * l.h * 0.96 }, l.wide ? 90 : 60)
  if (sun) b.sun(l.sun.x, l.sun.y, l.sun.r)
  for (const [i, c] of l.clouds.entries()) b.cloud(c.x, c.y, c.w, `${l.place}c${i}`, b.pal.hour === 'overcast' && i % 2 ? { fill: mix(b.pal.cloud, b.pal.sky[0], 0.55) } : {})
  yield
}

// Kites the player has earned, flown from the nearest tie.
function flown(b, l, kites, turns = [0.22, 0.3, 0.12, 0.26, 0.18]) {
  kites?.slice(0, l.kiteSpots.length).forEach((k, i) => {
    const p = l.kiteSpots[i], tie = l.ties[i % l.ties.length]
    b.line(sag([tie.x, tie.y], [p.x, p.y], Math.hypot(p.x - tie.x, p.y - tie.y) * 0.12, 24), Math.max(0.9, l.S), b.pal.night ? b.pal.kiteCore : b.pal.line, 0.7)
    flyKite(b, p.x, p.y, { ...k, size: p.size, turn: turns[i % turns.length] })
  })
}

const people = (b, l, who) => who?.forEach((id) => { const f = l.figures[id]; if (f) farFigure(b, id, f, f.x > l.w * 0.6) })
const tufts = (b, l, z = 1) => ({ size: l.S * z * (l.wide ? 1.35 : 1), every: 2100 })

// One stretch of the path that climbs the whole hill, from the sheet it is trodden on.
function way(b, l, name, options) {
  const pts = l.points.way[name].map(([x, y, z]) => [x * l.w, y * l.h, z * l.S])
  b.path(pts, `${l.place}way${name}`, options)
  return pts
}

// The nearest sheet: grass, the path coming in from below, and what grows at its corners.
function nearest(b, l) {
  const { pal } = b, { S, w, h, ground: g } = l
  b.land(g.front, pal.land[3], `${l.place}front`, { rough: 6 * S, lip: 6 * S })
  // the same path again on this sheet, a little darker, so it runs straight on across the tear
  const edge = Array.from({ length: 41 }, (_, i) => [(w * i) / 40, g.front((w * i) / 40) + 3 * S])
  b.ctx.save(); poly(b.ctx, [...edge, [w, h + 9], [0, h + 9]]); b.ctx.clip()
  const near = way(b, l, 'main', { lip: l.place === 'relay' ? 2 : 2.4, fill: mix(pal.path, pal.land[3], 0.16) })
  b.ctx.restore()
  const mid = spline(near.map(([x, y]) => [x, y]), 8)
  const onPath = (x, y) => mid.some(([px, py], i) => Math.abs(py - y) < 9 * S && Math.abs(px - x) < 16 * S + near.at(-1)[2] * 0.5 * (i / mid.length))
  b.grass(g.front, h, `${l.place}front`, { ...tufts(b, l, 1.2), every: 1700, skip: onPath })
  const Z = S * (l.wide ? 1.5 : 1)
  clump(b, w * 0.02, h + 4 * Z, 1.05 * Z, l.place, 'l'); clump(b, w * 0.985, h + 4 * Z, 1.25 * Z, l.place, 'r')
  if (l.wide) { clump(b, w * 0.115, h + 10 * Z, 0.8 * Z, l.place, 'l2'); clump(b, w * 0.9, h + 12 * Z, 0.85 * Z, l.place, 'r2') }
}

// Tall grass cut blade by blade, with the flower that grows at this height.
const GROWS = {
  shed: ['daisy', '#f6efe0', '#e3ac3f'], home: ['daisy', '#f6efe0', '#e3ac3f'], fence: ['poppy', '#d9583f', '#262a3d'],
  hut: ['seed', '#c9b67a', '#a08d57'], ridge: ['heather', '#d98aa8', '#b7668f'], relay: ['seed', '#8f95b4', '#6a7199'],
}
function clump(b, x, y, s, place, seed) {
  const { pal } = b, r = rng(`clump:${place}:${seed}`)
  const [kind, a, z] = GROWS[place], dim = (c) => (pal.night ? mix(c, pal.land[2], 0.45) : pal.low ? mix(c, pal.land[2], 0.2) : c)
  const tones = [mix(pal.land[3], pal.line, 0.16), mix(pal.land[2], pal.land[3], 0.5), mix(pal.land[3], pal.line, 0.3), pal.land[2]]
  b.at(x, y, s, () => {
    for (let i = 0; i < 13; i++) {
      const x0 = (r() - 0.5) * 62, tall = 34 + r() * 44, lean = 10 + r() * 24, wide = 3.4 + r() * 2.6
      const tip = [x0 + lean, -tall]
      const side = (d) => spline([[x0 + d * wide, 6], [x0 + d * wide * 0.8 + lean * 0.22, -tall * 0.55], tip], 7)
      b.cut([...side(-1), ...side(1).reverse()], tones[i % 4], { seed: `${seed}${i}`, shadow: SHADOWS.flat })
    }
    for (let i = 0; i < 4; i++) {
      const x0 = -26 + i * 17 + r() * 8, tall = 56 + r() * 34, x1 = x0 + 12 + r() * 12
      b.line(spline([[x0, 4], [x0 + 3, -tall * 0.5], [x1, -tall]], 7), 1.7, mix(pal.land[3], pal.line, 0.42))
      if (kind === 'daisy') {
        for (let k = 0; k < 8; k++) b.at(x1, -tall, 1, () => { b.ctx.fillStyle = dim(a); b.ctx.beginPath(); b.ctx.ellipse(0, -5, 2, 4.2, 0, 0, Math.PI * 2); b.ctx.fill() }, (k / 8) * Math.PI * 2)
        b.dot(x1, -tall, 2.7, dim(z))
      } else if (kind === 'poppy') {
        b.torn([[x1 - 8, -tall - 5], [x1, -tall - 9], [x1 + 8, -tall - 5], [x1 + 6, -tall + 5], [x1 - 6, -tall + 5]], dim(a), `pop${i}`, { rough: 1.4, lip: 0, step: 2 }); b.dot(x1, -tall - 1, 2.4, dim(z))
      } else for (let k = 0; k < 7; k++) {
        const f = k / 7, d = k % 2 ? 1 : -1
        b.dot(x1 - f * 5 + d * (1.2 + f * 2), -tall + f * 22, 2.1 + f * 0.7, dim(k % 2 ? a : z))
      }
    }
  })
}

// Fields far below, sewn edge to edge.
function fields(b, l, y0, y1, seed, x1 = l.w) {
  const { pal } = b, r = rng(seed)
  const tones = [pal.land[0], mix(pal.field, pal.land[0], 0.25), pal.land[1], mix(pal.land[0], pal.sky[2], 0.35), mix(pal.field, pal.land[1], 0.6), pal.land[2]]
  const rows = 3
  for (let i = 0; i < rows; i++) {
    const a = y0 + ((y1 - y0) * i * i) / (rows * rows) * 1.2, z = y0 + ((y1 - y0) * (i + 1) * (i + 1)) / (rows * rows) * 1.2 + 6 * l.S
    let x = -20 * l.S * (1 + r()), k = Math.floor(r() * 6)
    while (x < x1) {
      const w = (34 + r() * 46) * l.S * (0.8 + i * 0.5) * (l.wide ? 1.7 : 1), lean = (z - a) * (0.5 + r() * 0.5)
      b.torn([[x, a + r() * 3 * l.S], [x + w + 3, a + r() * 3 * l.S], [x + w + 3 + lean, z], [x + lean, z]], tones[k % 6], `${seed}${i}${Math.round(x)}`, { rough: 1 * l.S, lip: 1.5 * l.S, shadow: false })
      if (i > 0 && k % 6 !== 0) {
        b.ctx.save(); b.ctx.globalAlpha = 0.22; b.ctx.strokeStyle = pal.line; b.ctx.lineWidth = 0.8 * l.S; b.ctx.beginPath()
        for (let f = 0.16; f < 0.95; f += 0.16) { b.ctx.moveTo(x + w * f + lean * 0.12, a + (z - a) * 0.2); b.ctx.lineTo(x + w * f + lean * 0.86, z - (z - a) * 0.12) }
        b.ctx.stroke(); b.ctx.restore()
      }
      x += w; k += 1 + Math.floor(r() * 3)
    }
  }
}

// The top of the hill as it looks from lower down: the crest, its wall and its tree.
function summit(b, l, o, { wallTo = 0.16 } = {}) {
  const on = l.ground.crest, t = l.things.tree
  b.land(on, b.pal.land[0], 'crest', { rough: 3.6 * l.S, lip: 4 * l.S })
  if (o.mast && l.place !== 'hut') {
    const p = { x: Math.min(l.w * 0.985, l.w * (l.wide ? 0.985 : 0.98)), s: t.s * 0.42 }
    b.at(p.x, on(p.x) + 3 * l.S, p.s, () => mast(b, { near: false, stays: 60 }))
  }
  const x0 = t.x + 26 * t.s, x1 = t.x + wallTo * l.w
  if (t.s > 0.36) stoneWall(b, x0, x1, (x) => on(x) + 3 * l.S, 24 * t.s, { rows: 2, seed: 'crestwall' })
  put(b, { ...t, y: t.y + 1 }, tree, { near: t.s > 0.42 })
}

export function* shedYard(b, l, o) {
  const { pal } = b, { ground: g, things: t, S, w } = l
  yield* heavens(b, l)
  b.land(g.far, mix(pal.land[0], pal.sky[2], 0.45), 'far', { rough: 3 * S, lip: 3.4 * S })
  yield
  summit(b, l, o)
  way(b, l, 'crest', { lip: 1, rough: 0.8 })
  b.grass(g.crest, g.terrace, 'crest', { ...tufts(b, l, 0.62), tufts: 0 })
  b.land(g.shelf, mix(pal.land[0], pal.land[1], 0.5), 'shelf', { x0: l.points.shelf[0][0] * w, rough: 3.6 * S, lip: 4 * S })
  way(b, l, 'shelf', { lip: 1.2, rough: 0.9 })
  put(b, t.farHut, weatherHut, { near: t.farHut.s > 0.45 })
  people(b, l, o.figures?.filter((f) => f === 'forecaster'))
  yield
  b.land(g.terrace, pal.land[1], 'terrace', { rough: 4 * S, lip: 4.6 * S })
  way(b, l, 'terrace', { lip: 1.6, rough: 1.2 })
  b.grass(g.terrace, g.ground, 'terrace', { ...tufts(b, l, 0.8), tufts: 0.12 })
  yield
  fence(b, l.posts, { seed: 'farfence' })
  people(b, l, o.figures?.filter((f) => f === 'bellkeeper'))
  b.torn(spline(patch(b, l, l.points.field), 6), pal.field, 'field', { rough: 3 * S, lip: 3.4 * S, shadow: SHADOWS.near })
  yield
  b.land(g.ground, pal.land[2], 'ground', { rough: 5 * S, lip: 5.4 * S })
  way(b, l, 'up', { lip: 2.4 })
  way(b, l, 'main', { lip: 2.4 })
  b.grass(g.ground, g.front, 'ground', tufts(b, l))
  yield
  put(b, t.shed, shed, { open: o.open !== false })
  yield
  put(b, t.spars, spars)
  people(b, l, o.figures?.filter((f) => f === 'kitemaker'))
  put(b, t.bench, bench)
  yield
  nearest(b, l)
  flown(b, l, o.kites)
}

export function* fenceLine(b, l, o) {
  const { pal } = b, { ground: g, things: t, S, w, h } = l
  yield* heavens(b, l)
  b.land(g.far, mix(pal.land[0], pal.sky[1], 0.4), 'far', { rough: 2.6 * S, lip: 3 * S })
  const under = l.points.horizon * h
  b.land(() => under + 4 * S, pal.land[0], 'low', { rough: 2 * S, lip: 2 * S })
  yield
  fields(b, l, under + 7 * S, h * (l.wide ? 0.68 : 0.535), 'fields', w * 0.86)
  put(b, t.shed, shed, { near: false })
  yield
  summit(b, l, o, { wallTo: 0.14 })
  way(b, l, 'crest', { lip: 1.2, rough: 0.9 })
  b.grass(g.crest, g.terrace, 'crest', { ...tufts(b, l, 0.66), tufts: 0, x0: w * 0.4 })
  yield
  b.land(g.terrace, pal.land[1], 'terrace', { x0: l.points.terrace[0][0] * w, rough: 4 * S, lip: 4.6 * S })
  way(b, l, 'terrace', { lip: 1.6, rough: 1.2 })
  b.grass(g.terrace, g.ground, 'terrace', { ...tufts(b, l, 0.8), x0: w * 0.5, tufts: 0.12 })
  put(b, t.farHut, weatherHut, { near: t.farHut.s > 0.5 })
  people(b, l, o.figures?.filter((f) => f === 'forecaster'))
  yield
  fence(b, patch(b, l, l.points.up).map(([x, y], i) => ({ x, y, s: l.points.up[i][2] * S })), { seed: 'upfence', bells: false })
  // barley, standing right up to the fence
  b.torn(spline(patch(b, l, l.points.field), 6), pal.field, 'barley', { rough: 4 * S, lip: 4.4 * S, shadow: SHADOWS.near })
  barley(b, l)
  yield
  b.land(g.ground, pal.land[2], 'ground', { rough: 5 * S, lip: 5.4 * S })
  way(b, l, 'main', { lip: 2.4 })
  b.grass(g.ground, g.front, 'ground', tufts(b, l))
  yield
  fence(b, l.posts, { seed: 'nearfence' })
  yield
  people(b, l, o.figures?.filter((f) => f === 'bellkeeper'))
  put(b, t.frame, bellFrame, { tongues: !!o.still })
  yield
  nearest(b, l)
  flown(b, l, o.kites)
}

function barley(b, l) {
  const { ctx, pal } = b, r = rng('barley'), S = l.S * (l.wide ? 1.4 : 1)
  const pts = l.points.field, top = curve(pts.slice(0, 4), l.w, l.h), end = pts[3][0] * l.w
  ctx.save(); ctx.lineCap = 'round'
  for (let i = 0; i < (l.wide ? 420 : 210); i++) {
    const x = r() * end, y = top(x) + (7 + r() * 46) * S
    if (y > l.ground.ground(x) - 2) continue
    ctx.strokeStyle = r() < 0.5 ? mix(pal.field, pal.line, 0.34) : mix(pal.field, '#fff6d8', 0.55); ctx.lineWidth = 1.2 * S
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 1 * S, y - 5 * S, x + 4 * S, y - 8 * S); ctx.stroke()
  }
  ctx.restore()
}

export function* hutYard(b, l, o) {
  const { pal } = b, { ground: g, things: t, S, w, h } = l
  yield* heavens(b, l, { sun: false })
  rain(b, l)
  b.land(g.far, mix(pal.land[0], pal.sky[1], 0.45), 'far', { rough: 2.6 * S, lip: 3 * S })
  yield
  fields(b, l, l.points.horizon * h + 7 * S, h * (l.wide ? 0.74 : 0.55), 'below')
  yield
  summit(b, l, o)
  const [wx0, wx1, wh] = l.points.wall
  stoneWall(b, wx0 * w, wx1 * w, (x) => g.crest(x) + 4 * S, wh * S, { rows: 2, seed: 'upwall' })
  b.grass(g.crest, g.terrace, 'crest', { ...tufts(b, l, 0.72), tufts: 0.05, x1: w * 0.75 })
  way(b, l, 'crest', { lip: 1.4, rough: 1 })
  yield
  b.land(g.terrace, pal.land[1], 'terrace', { rough: 4 * S, lip: 4.6 * S })
  way(b, l, 'terrace', { lip: 1.8, rough: 1.2 })
  b.grass(g.terrace, g.ground, 'terrace', { ...tufts(b, l, 0.85), tufts: 0.2 })
  put(b, t.sock, windsock)
  yield
  b.land(g.ground, pal.land[2], 'ground', { rough: 5 * S, lip: 5.4 * S })
  way(b, l, 'main', { lip: 2.4 })
  b.grass(g.ground, g.front, 'ground', tufts(b, l))
  put(b, t.screen, screenBox)
  yield
  put(b, t.hut, weatherHut, { board: o.board ?? 'chalked', chart: o.chart ?? 9, still: !!o.still })
  yield
  people(b, l, o.figures)
  puddle(b, l)
  nearest(b, l)
  flown(b, l, o.kites)
}

// Rain a long way off: ruled strokes under one cloud.
function rain(b, l) {
  const { ctx, pal } = b, r = rng('rain'), S = l.S * (l.wide ? 1.5 : 1)
  const c = l.clouds[l.clouds.length > 2 ? 1 : 0], y0 = c.y + c.w * 0.2, y1 = l.points.horizon * l.h
  ctx.save(); ctx.strokeStyle = mix(pal.sky[0], pal.line, 0.3); ctx.lineCap = 'round'; ctx.lineWidth = 1.1 * S; ctx.globalAlpha = 0.5
  for (let i = 0; i < 80; i++) {
    const x = c.x + (r() - 0.5) * c.w * 0.86, y = y0 + r() * (y1 - y0) * 0.86, len = (10 + r() * 16) * S
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len * 0.3, y + len); ctx.stroke()
  }
  ctx.restore()
}

function puddle(b, l) {
  const t = l.things.hut, S = t.s, x = t.x - (l.wide ? 96 : 60) * S, y = t.y + 26 * S
  b.torn(Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return [x + Math.cos(a) * 34 * S, y + Math.sin(a) * 6 * S] }), b.pal.sky[1], 'puddle', { rough: 1.6 * S, lip: 2 * S, shadow: false })
  b.line([[x - 14 * S, y - 1 * S], [x + 8 * S, y - 1.6 * S]], 1.2 * S, b.pal.cloud, 0.9)
}

function sea(b, l, y0, y1, { glint } = {}) {
  const { ctx, pal } = b, S = l.S * (l.wide ? 1.5 : 1), r = rng('sea')
  b.land(() => y0, pal.water[0], 'sea0', { rough: 0.7 * S, lip: 1.4 * S, shadow: SHADOWS.flat })
  b.land((x) => y0 + (y1 - y0) * 0.45 + Math.sin(x / (40 * S)) * 1.6 * S, pal.water[1], 'sea1', { rough: 1.6 * S, lip: 1.8 * S, shadow: false })
  ctx.save(); ctx.lineCap = 'round'
  for (let i = 0; i < 46; i++) {
    const k = r(), y = y0 + 4 * S + k * (y1 - y0 - 4 * S)
    ctx.strokeStyle = pal.core; ctx.globalAlpha = 0.16 + 0.2 * r(); ctx.lineWidth = (0.8 + k) * S
    const x = r() * l.w, len = (6 + r() * 14) * S * (0.6 + k)
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke()
  }
  if (glint) for (let i = 0; i < 22; i++) {
    // what the sun leaves on the water: strips of its own paper
    const k = i / 22, y = y0 + 3 * S + k * (y1 - y0 - 3 * S), half = glint.r * (0.95 - 0.35 * k) * (0.35 + 0.65 * r())
    ctx.strokeStyle = r() < 0.6 ? glint.fill : pal.core; ctx.globalAlpha = 0.85; ctx.lineWidth = (1.2 + k * 1.4) * S
    const x = glint.x + (r() - 0.5) * glint.r * 0.7
    ctx.beginPath(); ctx.moveTo(x - half, y); ctx.lineTo(x + half, y); ctx.stroke()
  }
  ctx.restore()
}

export function* theRidge(b, l, o) {
  const { pal } = b, { ground: g, things: t, S, w, h } = l
  const y0 = l.points.horizon * h
  yield* heavens(b, l)
  sea(b, l, y0, h * (l.wide ? 0.73 : 0.57), { glint: { x: l.sun.x, r: l.sun.r, fill: pal.sun } })
  yield
  b.land(g.far, mix(pal.land[0], pal.sky[1], 0.25), 'cape', { x1: l.points.far.at(-1)[0] * w, bottom: y0 + 5 * S, rough: 2 * S, lip: 2.4 * S, shadow: SHADOWS.flat })
  // the next rise
  b.land(g.rise, pal.land[1], 'rise', { x0: l.points.rise[0][0] * w, rough: 4 * S, lip: 4.6 * S })
  b.grass(g.rise, g.ground, 'rise', { ...tufts(b, l, 0.7), tufts: 0, x0: w * 0.62 })
  yield
  if (o.mast) {
    put(b, t.mast, mast, { near: t.mast.s > 0.5 })
    put(b, t.relay, relayHut, { near: false, open: false, figure: false })
      way(b, l, 'rise', { lip: 1.2, rough: 1 })
  }
  b.land(g.ground, pal.land[2], 'ground', { rough: 5 * S, lip: 5.4 * S })
  yield
  const [x0, x1, high] = l.points.wall
  const on = (x) => g.ground(x) + (l.wide ? 34 : 20) * S
  stoneWall(b, x0 * w, x1 * w, on, high * S, { rows: 3 })
  yield
  way(b, l, 'main', { lip: 2.4 })
  b.grass((x) => on(x) + 2 * S, g.front, 'ground', { ...tufts(b, l), tufts: 0.5 })
  for (const p of l.poles) put(b, p, tyingPole)
  put(b, t.windbreak, windbreak, { plans: o.plans })
  yield
  put(b, t.tree, tree)
  heath(b, l)
  yield
  nearest(b, l)
  flown(b, l, o.kites)
}

// Heather: short stems with a dab of colour.
function heath(b, l) {
  const { ctx, pal } = b, r = rng('heath'), S = l.S * (l.wide ? 1.6 : 1)
  for (let i = 0; i < (l.wide ? 34 : 20); i++) {
    const x = r() * l.w, y = l.ground.ground(x) + (l.wide ? 60 : 34) * l.S + r() * (l.ground.front(x) - l.ground.ground(x) - 60 * l.S)
    if (y > l.ground.front(x) - 4 * S) continue
    for (let k = 0; k < 4; k++) {
      const dx = (k - 1.5) * 3 * S, tall = (8 + r() * 6) * S
      b.line([[x, y], [x + dx, y - tall]], 1 * S, pal.line, 0.5)
      b.dot(x + dx, y - tall, 1.8 * S, k % 2 ? '#d98aa8' : '#b7668f')
    }
  }
  ctx.globalAlpha = 1
}

export function* relayNight(b, l, o) {
  const { pal, ctx } = b, { ground: g, things: t, S, w, h } = l
  const y0 = l.points.horizon * h
  yield* heavens(b, l)
  b.land(g.far, mix(pal.sky[2], pal.land[0], 0.5), 'cape', { x0: w * 0.42, bottom: y0 + 5 * S, rough: 2 * S, lip: 2.2 * S, shadow: SHADOWS.flat })
  // a harbour under the cape
  const r = rng('harbour')
  for (let i = 0; i < 15; i++) { const x = w * (0.62 + r() * 0.36); b.dot(x, y0 - (1 + r() * 7) * S, (0.9 + r() * 0.8) * S * (l.wide ? 1.5 : 1), i % 4 ? pal.glow : '#f0a9a0') }
  sea(b, l, y0 + 2 * S, h * (l.wide ? 0.74 : 0.57))
  ctx.save(); ctx.globalAlpha = 0.5
  for (let i = 0; i < 9; i++) { const y = y0 + (6 + i * 4.4) * S * (l.wide ? 1.4 : 1), half = l.sun.r * (0.3 + r() * 0.6); b.line([[l.sun.x - half, y], [l.sun.x + half, y]], 1.5 * S, pal.sun, 0.4) }
  ctx.restore()
  yield
  // the ridge you came from, below
  b.land(g.crest, mix(pal.land[0], pal.land[1], 0.4), 'crest', { rough: 3.6 * S, lip: 4 * S })
  stoneWall(b, t.tree.x + 14 * S, t.tree.x + w * (l.wide ? 0.16 : 0.2), (x) => g.crest(x) + 4 * S, 9 * S * (l.wide ? 2 : 1), { rows: 2, seed: 'belowwall' })
  put(b, t.tree, tree, { near: t.tree.s > 0.42 })
  b.grass(g.crest, g.ground, 'crest', { ...tufts(b, l, 0.7), tufts: 0 })
  yield
  b.land(g.ground, pal.land[1], 'ground', { rough: 5 * S, lip: 5.4 * S })
  way(b, l, 'main', { lip: 2 })
  // light on the grass, cut from thinner paper
  const m = t.relay, q = (x, y) => [m.x + x * m.s, m.y + y * m.s]
  const spill = (pts, seed, a) => { ctx.save(); ctx.globalAlpha = a; b.torn(pts, mix(pal.land[1], pal.glow, 0.62), seed, { rough: 1.4 * S, lip: 0, shadow: false }); ctx.restore() }
  spill([q(-54, 0), q(-18, 0), q(-36, 26), q(-112, 26)], 'spill1', 0.7)
  spill([q(8, 6), q(70, 6), q(84, 25), q(-8, 25)], 'spill2', 0.34)
  b.grass(g.ground, g.front, 'ground', tufts(b, l))
  yield
  put(b, t.mast, mast, { lamp: !!o.still })
  // the lead from the mast to the hut
  const top = [t.mast.x + 24 * t.mast.s, t.mast.y - MAST.h * 0.78 * t.mast.s]
  b.line(sag(top, q(-20, -112), 26 * S, 20), 1.2 * S * (l.wide ? 1.4 : 1), '#8f95b4', 0.8)
  yield
  put(b, t.relay, relayHut, { figure: !o.bare && !o.figures?.includes('operator') })
  yield
  people(b, l, o.figures)
  nearest(b, l)
  flown(b, l, o.kites)
}

export function* theHill(b, l, o) {
  const { pal } = b, { ground: g, things: t, S, w } = l
  const small = tufts(b, l, 0.62)
  yield* heavens(b, l)
  b.land(g.far, mix(pal.land[0], pal.sky[2], 0.5), 'far', { rough: 2.6 * S, lip: 3 * S })
  b.land(g.rise, mix(pal.land[0], pal.sky[2], 0.18), 'rise', { x0: l.points.rise[0][0] * w, rough: 3 * S, lip: 3.6 * S })
  if (o.mast) {
    put(b, t.mast, mast, { near: t.mast.s > 0.4 })
    put(b, t.relay, relayHut, { near: false, open: false, figure: false })
    people(b, l, o.figures?.filter((f) => f === 'operator'))
  }
  yield
  // the crest, with the tree, the wall and the pole the line of kites goes up from
  b.land(g.crest, pal.land[0], 'crest', { rough: 3.6 * S, lip: 4.2 * S })
  const [wx0, wx1, wh] = l.points.wall
  stoneWall(b, wx0 * w, wx1 * w, (x) => g.crest(x) + 3 * S, wh * S, { rows: 2, seed: 'homewall' })
  put(b, t.tree, tree, { near: t.tree.s > 0.42 })
  put(b, t.pole, tyingPole)
  b.grass(g.crest, g.terrace, 'crest', { ...small, tufts: 0 })
  way(b, l, 'crest', { lip: 1.2, rough: 0.9 })
  yield
  line(b, l, o)
  yield
  b.land(g.terrace, mix(pal.land[0], pal.land[1], 0.6), 'terrace', { rough: 4 * S, lip: 4.6 * S })
  b.grass(g.terrace, g.middle, 'terrace', { ...small, tufts: 0.1 })
  way(b, l, 'terrace', { lip: 1.4, rough: 1 })
  put(b, t.hut, weatherHut, { board: o.board ?? 'chalked', chart: o.chart ?? 9, still: !!o.still, near: true })
  people(b, l, o.figures?.filter((f) => f === 'forecaster'))
  yield
  b.land(g.middle, mix(pal.land[1], pal.land[2], 0.35), 'middle', { rough: 4.4 * S, lip: 5 * S })
  way(b, l, 'middle', { lip: 1.8, rough: 1.2 })
  b.grass(g.middle, g.ground, 'middle', { ...tufts(b, l, 0.8), tufts: 0.2 })
  yield
  fence(b, l.posts, { seed: 'homefence' })
  people(b, l, o.figures?.filter((f) => f === 'bellkeeper'))
  b.torn(spline(patch(b, l, l.wide ? [[0.62, 0.79], [0.74, 0.735], [0.88, 0.718], [1.03, 0.725], [1.03, 0.82], [0.62, 0.82]] : [[0.56, 0.71], [0.7, 0.655], [0.86, 0.637], [1.05, 0.642], [1.05, 0.72], [0.56, 0.72]]), 6), pal.field, 'field', { rough: 3 * S, lip: 3.4 * S, shadow: SHADOWS.near })
  yield
  b.land(g.ground, pal.land[2], 'ground', { rough: 5 * S, lip: 5.4 * S })
  way(b, l, 'up', { lip: 2.2 })
  way(b, l, 'main', { lip: 2.2 })
  b.grass(g.ground, g.front, 'ground', tufts(b, l))
  put(b, t.shed, shed, { open: o.open !== false })
  yield
  people(b, l, o.figures?.filter((f) => f === 'kitemaker'))
  put(b, t.gate, gate)
  tethered(b, l, o)
  yield
  nearest(b, l)
}

// The hill total, strung over the crest.
function line(b, l, o) {
  const { pal } = b
  const { strings, kites } = hillLine(o.total, l.line.box, l.line.foot)
  // one kind of kite, many times over, takes each paper in turn
  const given = o.kites?.length ? o.kites : SAMPLE_KITES
  const own = given.length > 2 ? given : COLOURS.map((colour, i) => ({ ...given[i % given.length], colour: i < given.length ? given[i].colour : colour }))
  if (!strings.length) { b.line(sag(l.line.foot, [l.line.foot[0] + 26 * l.S, l.things.pole.y - 8 * l.S], 6 * l.S, 8), l.S, pal.line, 0.7); return }
  for (const s of strings) b.line(s, Math.max(0.8, 0.9 * l.S), pal.night ? pal.kiteCore : pal.line, 0.6)
  for (const k of kites) flyKite(b, k.x, k.y, { ...own[k.i % own.length], size: k.size, turn: k.turn, tail: k.size > 19 * l.S && kites.length < 21 })
}

// The two tethers at the gate: a pencil kite until one is picked, the kite itself after.
function tethered(b, l, o) {
  for (const [i, id] of ['calm', 'lively'].entries()) {
    const f = l.flags[i], tie = l.ties[i], kite = o[id]
    if (kite === null) continue
    b.line(sag([tie.x, tie.y + 8 * l.things.gate.s], [f.x, f.y + f.size * 0.1], 5 * l.S, 14), Math.max(1, l.S), b.pal.low && !kite ? b.pal.core : b.pal.line, kite ? 0.8 : 0.4)
    flyKite(b, f.x, f.y, { ...(kite || { parts: undefined }), size: f.size, turn: 0.1 + i * 0.05, plan: !kite })
  }
}

export const PAINT = { shed: shedYard, fence: fenceLine, hut: hutYard, relay: relayNight, ridge: theRidge, home: theHill }
