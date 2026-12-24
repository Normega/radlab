// Made-up people for testing the controls. Each breathes to a script and works the
// control as told, with shaky timing, slips and a drifting pace. What comes out says
// what a control does with a breath, not what people will do: every figure rests on
// the guesses below, and no person was measured to make them.

import { createLoad, createRound, PARTS } from '../core/index.js'
import { seeded } from '../core/breather.js'
import { createBegin } from './begin.js'
import { createFlow } from './flow.js'
import { createTaps, createTouches } from './marks.js'
import { createThumb } from './thumb.js'
import { createBelly } from './belly.js'

export const GUESSES = {
  shake: 70,              // sd of when a hand moves, ms, around the person's own delay
  delay: [0, 120],
  still: [100, 400],      // natural pause and rest, ms
  drift: 0.03, spread: 0.08,
  forget: 0.01,           // chance that any one press is left out
  lift: 0.04, liftMs: [40, 250],
  stray: 0.03, strayMs: [60, 200],
  stall: 0.05, stallMs: [200, 500],  // the thumb stops on its way
  quickest: 150,          // between two taps of one finger, ms
  tapMs: 60,              // the shortest touch
  heart: [0.03, 0.1], hiss: 0.08, shift: 0.02,       // belly: shares of a breath's movement
  ordinary: 0.25,         // chance of stopping after a kite for 1 to 4 ordinary breaths
}

const SHAPES = {
  natural: null,
  square: { rest: 3000, in: 3000, pause: 3000, out: 3000 },
}

function script(rng, shape, g, ordinary) {
  const own = { in: rng.between(2000, 3400) }
  own.out = own.in * rng.between(1, 1.4)
  let pace = 1
  const breath = (from) => {
    pace *= 1 + g.drift * rng.normal()
    const wide = (ms) => ms * pace * (1 + g.spread * rng.normal())
    return from
      ? { rest: from.rest + 200 * rng.normal(), in: from.in + 200 * rng.normal(), pause: from.pause + 200 * rng.normal(), out: from.out + 200 * rng.normal() }
      : { rest: rng.between(...g.still), in: wide(own.in), pause: rng.between(...g.still), out: wide(own.out) }
  }
  const list = []
  let t = 1000
  const add = (from, follow) => {
    const b = breath(from)
    list.push({ ...b, at: t, follow, inAt: t + b.rest, inEnd: t + b.rest + b.in, outAt: t + b.rest + b.in + b.pause, end: t += b.rest + b.in + b.pause + b.out })
  }
  add(null, false)
  for (let n = 0; n < 8; n++) {
    if (n && rng.chance(ordinary)) for (let k = rng.between(1, 5); k >= 1; k--) add(null, false)
    add(SHAPES[shape], true)
  }
  add(null, false)
  return list
}

// -> events [{ t, do }] for the hands of one person over a whole script
function hands(id, rng, breaths, g, act) {
  const delay = rng.between(...g.delay)
  const at = (t) => t + delay + g.shake * rng.normal()
  const list = []
  const put = (t, fn) => list.push({ t, fn })
  const forgot = () => rng.chance(g.forget)
  const hold = (pad, from, to) => {
    if (forgot()) return
    let a = at(from)
    const b = Math.max(a + g.tapMs, at(to))
    if (rng.chance(g.lift)) {
      const cut = a + (b - a) * rng.between(0.2, 0.8)
      const back = cut + rng.between(...g.liftMs)
      put(a, () => act.press(pad)); put(cut, () => act.release(pad))
      a = back
    }
    if (a < b) { put(a, () => act.press(pad)); put(b, () => act.release(pad)) }
    if (rng.chance(g.stray)) {
      const other = pad === 'in' ? 'out' : 'in'
      const s = from + (to - from) * rng.between(0.2, 0.8)
      put(s, () => act.press(other)); put(s + rng.between(...g.strayMs), () => act.release(other))
    }
  }
  let tapped = -Infinity
  const tap = (t) => { if (!forgot()) { tapped = Math.max(at(t), tapped + g.quickest); put(tapped, () => act.tap()) } }
  const touch = (where, from, to) => {
    if (forgot()) return
    const a = at(from)
    put(a, () => act.down(where)); put(Math.max(a + g.tapMs, at(to)), () => act.up(where))
  }
  const stray = (b) => {
    if (!rng.chance(g.stray)) return
    const s = rng.between(b.at, b.end)
    if (id === 'taps') put(s, () => act.tap())
    else { const w = rng.pick(['top', 'bottom']); put(s, () => act.down(w)); put(s + rng.between(...g.strayMs), () => act.up(w)) }
  }

  breaths.forEach((b, n) => {
    const before = breaths[n - 1]
    const after = breaths[n + 1]
    if (id === 'begin') {
      if (!b.follow) return
      // Begin is in the way of the thumb for a moment, so it is pressed first.
      const from = act.beginAt ? b.at - rng.between(...act.beginAt) : b.at
      const t = Math.max(at(from), before?.follow ? before.end + delay + 120 : 0)
      if (!forgot()) put(t, () => act.begin())
    }
    if (id === 'begin' || id === 'flow') {
      if (b.follow) hold('in', b.inAt, b.inEnd)
      // the run-in: the out-breath before a kite that follows an unpressed one
      if (b.follow || (id === 'flow' && after?.follow)) hold('out', b.outAt, b.end)
    } else if (id === 'taps') {
      if (b.follow) {
        if (!before.follow) tap(b.at)
        tap(b.inAt); tap(b.inEnd); tap(b.outAt); tap(b.end)
        stray(b)
      }
    } else if (id === 'touches') {
      if (b.follow) {
        if (!before.follow) touch('bottom', b.at, b.inAt)
        touch('top', b.inEnd, b.outAt)
        touch('bottom', b.end, after.inAt)
        stray(b)
      }
    }
  })
  return list.sort((a, b) => a.t - b.t)
}

// How far in the breath is, 0 to 1. ease 0 moves at one speed, 1 fades at both ends.
function lungs(breaths, t, ease) {
  const b = breaths.find((x) => t < x.end)
  if (!b) return 0
  const go = (p) => { const q = Math.min(1, Math.max(0, p)); return q + ease * (q * q * (3 - 2 * q) - q) }
  if (t < b.inAt) return 0
  if (t < b.outAt) return go((t - b.inAt) / b.in)
  return 1 - go((t - b.outAt) / b.out)
}

// One made-up person flies one round. -> { breaths, result }
export function flyPerson(id, seed, { shape = 'natural', guesses = {}, spec = { kind: 'own' }, size = 'full', beginAt = null } = {}) {
  const g = { ...GUESSES, ...guesses }
  const rng = seeded(seed)
  const round = createRound({ spec, size, control: 'two', load: createLoad() })
  const breaths = script(rng, shape, g, id === 'belly' ? 0 : id === 'begin' ? 1 : g.ordinary)
  let t = 0
  let play = id === 'begin' ? createBegin(round) : round
  let events = []
  let each = () => {}
  if (id === 'begin') {
    events = hands(id, rng, breaths, g, {
      beginAt, begin: () => play.begin(t), press: (p) => play.press(p, t), release: (p) => play.release(p, t),
    })
  } else if (id === 'flow') {
    play = createFlow(round)
    events = hands(id, rng, breaths, g, { press: (p) => play.press(p, t), release: (p) => play.release(p, t) })
  } else if (id === 'taps' || id === 'touches') {
    play = createFlow(round, { lazyIn: true })
    const marks = (id === 'taps' ? createTaps : createTouches)(play)
    events = hands(id, rng, breaths, g, { tap: () => marks.tap(t), down: (w) => marks.down(w, t), up: (w) => marks.up(w, t) })
  } else if (id === 'thumb') {
    play = createThumb(round)
    // The thumb's own idea of when the breath turned, with the stops it makes on the way.
    const delay = rng.between(...g.delay)
    const shaky = breaths.map((b) => {
      const [inAt, inEnd, outAt, end] = [b.inAt, b.inEnd, b.outAt, b.end].map((x) => x + delay + g.shake * rng.normal())
      const o = Math.max(outAt, inEnd)
      return { follow: b.follow, inAt, in: inEnd - inAt, outAt: o, out: end - o, end }
    })
    const reach = rng.between(110, 220)
    const ease = rng.between(0.2, 0.8)
    const stalls = shaky.flatMap((b) => [[b.inAt, b.in], [b.outAt, b.out]].filter(() => rng.chance(g.stall))
      .map(([from, ms]) => ({ from: from + ms * rng.between(0.2, 0.7), ms: rng.between(...g.stallMs) })))
    let wander = 0
    let y = null
    let on = false
    let next = 0
    each = () => {
      if (t < next) return
      next += 16.7
      const n = shaky.findIndex((b) => t < b.end)
      // on for a followed breath and the out-breath before one
      const want = n >= 0 && (shaky[n].follow || (shaky[n + 1]?.follow && t > shaky[n].outAt - 200) || (shaky[n - 1]?.follow && t < shaky[n].inAt - 20))
      wander += -wander * 0.1 + rng.normal() * 0.6
      const stall = stalls.find((s) => t >= s.from && t < s.from + s.ms)
      const x = lungs(shaky, stall ? stall.from : t, ease) * reach + wander
      const at = Math.round(400 - x)
      if (want && !on) { on = true; y = at; play.thumb.down(t, at) } else if (!want && on) { on = false; play.thumb.up(t) }
      else if (on && at !== y) { y = at; play.thumb.move(t, at) }
    }
  } else {
    play = createBelly(round)
    const ease = rng.between(0.6, 1)
    const heart = rng.between(...g.heart)
    const rate = rng.between(0.9, 1.4) / 1000
    const shifts = breaths.filter(() => rng.chance(g.shift)).map((b) => ({ t: rng.between(b.at, b.end), by: rng.between(-0.6, 0.6) }))
    let drift = 0
    let next = 0
    each = () => {
      if (t < next) return
      next += 16.7
      drift += rng.normal() * 0.004
      const beat = heart * (Math.sin(2 * Math.PI * rate * t) + 0.5 * Math.sin(4 * Math.PI * rate * t))
      const shift = shifts.reduce((sum, s) => sum + (t > s.t ? s.by : 0), 0)
      play.belly.feel(t, lungs(breaths, t, ease) + beat + drift + shift + g.hiss * rng.normal())
    }
  }

  const stop = breaths.at(-1).end + 3000
  let frame = 0
  let i = 0
  const tips = []                                      // each tip as it first shows
  let tip = null
  for (t = 0; t < stop && !play.over; t += 4) {
    while (i < events.length && events[i].t <= t) events[i++].fn()
    each()
    if (t >= frame) { play.advance(t); if (play.tip !== tip) { tip = play.tip; if (tip) tips.push({ t, tip }) } frame = t + (rng.chance(0.02) ? 120 : 16) }
  }
  play.end('stop', t)
  return { breaths, tips, result: play.result() }
}

// Someone who reads nothing and pokes at the glass: `holds` ms at a time, `gaps` apart,
// on any pad, or always on `only`. -> { first, tips, kites } with first: when they first let go
export function tapAt(id, seed, { taps = 9, holds = [60, 250], gaps = [150, 900], only = null } = {}) {
  const rng = seeded(seed)
  const round = createRound({ spec: { kind: 'own' }, control: 'two', load: createLoad() })
  const play = { begin: createBegin, flow: createFlow, thumb: createThumb, touches: (r) => createFlow(r, { lazyIn: true }) }[id](round)
  const marks = id === 'touches' ? createTouches(play) : null
  const names = marks ? ['top', 'bottom'] : ['in', 'out']
  const tips = []
  let first = null
  let t = 0
  const go = (ms) => {
    for (const end = t + Math.round(ms); t < end;) {
      t = Math.min(end, t + 16)
      play.advance(t)
      const { tip } = play.view(t)
      if ((tips.at(-1)?.tip ?? null) !== tip) tips.push({ t, tip })
    }
  }
  go(500)
  for (let n = 0; n < taps; n++) {
    const pad = only ?? rng.pick(names)
    const ms = rng.between(...holds)
    if (id === 'thumb') { play.thumb.down(t, 200); go(ms); play.thumb.up(t) }
    else if (marks) { marks.down(pad, t); go(ms); marks.up(pad, t) }
    else { play.press(pad, t); go(ms); play.release(pad, t) }
    first ??= t
    go(rng.between(...gaps))
  }
  return { first, tips, kites: play.kites.length }
}

// What became of each breath the person meant as a kite.
//   whole: one kite lies over it · split: more than one kite inside it · lost: none
//   off: for whole ones, kite minus breath for each part
export function compare({ breaths, result, tips }) {
  const kites = result.kites
  const usedUp = kites.length >= 6 ? kites.at(-1).end : Infinity
  const over = (k, b) => Math.max(0, Math.min(k.end, b.end) - Math.max(k.begin, b.at))
  const matched = new Set()
  const each = breaths.filter((b) => b.follow && b.end <= usedUp + 600).map((b) => {
    const inside = kites.filter((k) => over(k, b) > 0.5 * (k.end - k.begin))
    const like = kites.find((k) => k.ended === 'flown' && over(k, b) / (Math.max(k.end, b.end) - Math.min(k.begin, b.at)) >= 0.6)
    if (like) matched.add(like)
    return {
      is: inside.length > 1 ? 'split' : like ? 'whole' : 'lost',
      off: like && Object.fromEntries(PARTS.map((p) => [p, like[p] - b[p]])),
      flagged: !!like && Object.keys(like.flags).some((f) => f !== 'slip'),
    }
  })
  return { each, tips: tips.length, kites: kites.length, extra: kites.filter((k) => !matched.has(k)).length }
}
