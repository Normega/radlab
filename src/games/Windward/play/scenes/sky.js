// The sky that holds many kites, and the home views of the other two answers.

import { meanTraits, middleKite } from '../flight.js'
import { drawYard, drawHill, baked } from '../paint.js'
import { inkFor, COLOURS } from '../paperKite.js'
import { layoutOf, windAt, flyer, drawFlyer, drawPeg, clamp01, LAUNCH_S } from './common.js'
import { drawTrain, windLead } from './train.js'
import { drawHills, hillLayers } from './ridge.js'

// Nearest first: where the peg stands (share of width, upwind side first), how far up
// the hill, and how small.
const TIERS = [
  { x: 0.3, lift: 0, s: 1, reach: 1 },
  { x: 0.52, lift: 0.05, s: 0.72, reach: 0.76 },
  { x: 0.1, lift: 0.09, s: 0.55, reach: 0.6 },
  { x: 0.66, lift: 0.12, s: 0.43, reach: 0.48 },
  { x: 0.4, lift: 0.14, s: 0.35, reach: 0.4 },
  { x: 0.2, lift: 0.155, s: 0.29, reach: 0.33 },
]
const hash = (n) => { const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s) }
const colourOf = (round, i) => COLOURS[(i + (round.id ?? 0)) % COLOURS.length]

function placeOf(tier, lay, wind, at) {
  const x = wind.dir > 0 ? tier.x : 1 - tier.x
  const peg = at ? { x: at.x * lay.w, y: at.y * lay.h } : { x: lay.w * x, y: lay.groundY - lay.h * tier.lift }
  const room = wind.dir > 0 ? lay.w - peg.x : peg.x
  return { peg, reach: Math.min(lay.reach * tier.reach, room * 1.1), us: lay.us * tier.s, s: tier.s }
}

// One kite a round, for the rounds before the last: where its peg stands and how small.
const MID = [
  { x: 0.56, lift: 0.05, s: 0.62, reach: 0.62 },
  { x: 0.04, lift: 0.08, s: 0.52, reach: 0.74 },
  { x: 0.7, lift: 0.1, s: 0.45, reach: 0.4 },
  { x: 0.16, lift: 0.12, s: 0.39, reach: 0.5 },
  { x: 0.42, lift: 0.135, s: 0.34, reach: 0.34 },
]
export const FAR_ROUNDS = 12

// rounds: oldest first, each { id, kites: [parts] }. The newest round flies whole, from
// the near peg. Each of the five before it sends up one kite, the middle of its six, and
// each of the 12 before those one small far kite with no tail. With `from`, the newest
// round's kites each leave that point as they are added (the play screen).
// peg, pegs: the tie-on points, as shares of the box, when the scenery fixes them.
export function createSky({ wind: dayWind, still, rounds = [], backdrop = true, steer = true, hour = 'morning', peg = null, pegs = [] }) {
  const wind = windAt(dayWind, peg)
  const ink = inkFor(hour)
  const bg = baked()
  const pull = { x: 0, y: 0, on: false }
  let near = [], nearId = null, mid = [], far = [], last = 0, calm = false, amp = 1
  // All on the same bearing, so their lines run side by side and do not cross.
  const one = (r) => flyer(middleKite(r.kites), 1, -Infinity, colourOf(r, 0))
  const scene = {
    set(next, t = -Infinity) {
      const newest = [...next].reverse()
      const r = newest[0]
      const same = !!r && nearId === (r.id ?? 0)
      near = r ? r.kites.map((k, i) => (same && near[i]) || flyer(k, i, same ? t : -Infinity, colourOf(r, i))) : []
      nearId = r ? r.id ?? 0 : null
      const before = newest.slice(1).filter((x) => x.kites.length)
      mid = before.slice(0, MID.length).map(one)
      far = before.slice(MID.length, MID.length + FAR_ROUNDS)
        .map((x, i) => ({ ...one(x, i), at: hash((x.id ?? i) + 1), up: hash((x.id ?? i) + 77) }))
    },
    calm(on) { calm = on },
    steers: () => steer,
    pointer(type, x, y, box) {
      if (!steer) return
      pull.on = type !== 'up'
      if (pull.on) { pull.x = Math.max(-1, Math.min(1, (x - box.w / 2) / (box.w / 2))); pull.y = Math.max(-1, Math.min(1, (y - box.h * 0.4) / (box.h * 0.4))) }
    },
    nudge(dx) { if (steer) { pull.on = dx !== 0; pull.x = Math.max(-1, Math.min(1, pull.x + dx * 0.34)) } },
    draw(ctx, box, t, { from, fromU, quick = false } = {}) {
      const lay = layoutOf(box.w, box.h, wind, peg)
      const dt = Math.min(0.1, Math.max(0, t - last)); last = t
      if (backdrop) bg(ctx, box, hour, (c, b) => drawHill(c, b, hour))
      else ctx.clearRect(0, 0, box.w, box.h)
      amp += ((calm ? 0.3 : 1) - amp) * (1 - Math.exp(-dt / 1.2))
      const follow = (f, slow) => {
        // A kite that hangs answers a pull slowly; the rest come round sooner.
        const k = 1 - Math.exp(-dt / ((0.35 + 1.1 * f.traits.hang) * slow))
        f.px += ((pull.on ? pull.x : 0) - f.px) * k
        f.py += ((pull.on ? pull.y : 0) - f.py) * k
      }
      // Far kites move in half-second steps, so only the near sky moves smoothly.
      const farT = still ? 2 : Math.floor(t * 2) / 2
      far.forEach((f, i) => {
        const far = { x: lay.w * (0.04 + 0.86 * f.at), y: lay.peg.y - lay.h * 0.15 }
        drawFlyer(ctx, f, { peg: far, reach: lay.reach * (0.14 + 0.34 * f.up), us: lay.us * 0.36, wind, t: farT + i * 3, tail: false, line: false, ink })
      })
      for (let i = mid.length - 1; i >= 0; i--) {
        const place = placeOf(MID[i], lay, wind, pegs[i])
        follow(mid[i], 2 + i * 0.4)
        drawFlyer(ctx, mid[i], { ...place, wind, t: still ? 4 + i : t + i * 7, amp: still ? 1 : amp, ink, pegTop: backdrop ? 12 * place.s : 0 })
        if (backdrop) drawPeg(ctx, place.peg.x, place.peg.y, Math.max(0.5, place.s))
      }
      const place = { peg: lay.peg, reach: lay.reach, us: lay.us }
      for (const f of near) {
        follow(f, 1)
        const rising = from && !still && f.t0 > -Infinity
        drawFlyer(ctx, f, {
          ...place, wind, t: still ? 3 + f.slot : t, amp: still ? 1 : amp, ink, pegTop: backdrop ? 12 : 0,
          from: rising ? { x: from.x * box.w, y: from.y * box.h } : null, fromU: fromU ?? lay.u,
          rise: rising ? clamp01((t - f.t0) / LAUNCH_S) : 1, quick,
        })
      }
      if (near.length && backdrop) drawPeg(ctx, place.peg.x, place.peg.y)
    },
  }
  scene.set(rounds)
  return scene
}

// Home for the train: each past round is one train, the newest nearest.
export function createTrainHome({ wind, still, rounds = [], hour = 'morning' }) {
  const bg = baked()
  const ink = inkFor(hour)
  const trains = [...rounds].reverse().slice(0, 5).map((r) => r.kites.map((k, i) => flyer(k, i, -Infinity, colourOf(r, i))))
  return {
    steers: () => false, pointer() {}, nudge() {},
    draw(ctx, box, t) {
      const lay = layoutOf(box.w, box.h, wind)
      bg(ctx, box, hour, (c, b) => drawHill(c, b, hour))
      for (let g = trains.length - 1; g >= 0; g--) {
        const place = placeOf(TIERS[g], lay, wind)
        const traits = meanTraits(trains[g].map((c) => c.traits))
        const at = still ? 4 + g : t + g * 5
        const lead = windLead(traits, wind, at, place, g)
        const lag = windLead(traits, wind, at - 1.1, place, g)
        const ctrl = { x: (place.peg.x + lag.x) / 2 + (lag.x - place.peg.x) * 0.16, y: (place.peg.y + lag.y) / 2 + place.reach * 0.09 }
        drawTrain(ctx, trains[g], { peg: place.peg, ctrl, lead, us: place.us, wind, t: at, ink })
        drawPeg(ctx, place.peg.x, place.peg.y, Math.max(0.5, place.s))
      }
    },
  }
}

// Home for the ridge: the hill is the last seven rounds, and one kite is up.
export function createRidgeHome({ wind, still, rounds = [] }) {
  const bg = baked()
  const layers = hillLayers(rounds)
  const lastKite = rounds.at(-1)?.kites.at(-1)
  const f = lastKite ? flyer(lastKite, 1, -Infinity, 'rose') : null
  return {
    steers: () => false, pointer() {}, nudge() {},
    draw(ctx, box, t) {
      const lay = layoutOf(box.w, box.h, wind)
      bg(ctx, box, 'sky', (c) => drawYard(c, { ...lay, dir: wind.dir, hills: false }))
      const peg = { x: box.w * (wind.dir > 0 ? 0.3 : 0.7), y: box.h * 0.52 }
      if (f) drawFlyer(ctx, f, { peg, reach: box.h * 0.4, us: lay.us, wind, t: still ? 3 : t })
      drawHills(ctx, layers, { w: box.w, top: box.h * 0.42, bottom: box.h, places: 7 })
    },
  }
}
