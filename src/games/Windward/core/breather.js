// A synthetic breather: a scripted player on a virtual clock. It holds and lets go
// through createRound's own calls, exactly as the page does, and sees nothing a
// person could not. Seeded, so a run repeats.
//
// It breathes as it is told to. It says what the rules do with a given breath, not
// how people breathe: every rate that comes out of it is only as true as its traits.

import { RULES, PARTS, wholeOf, planOf } from './rules.js'
import { createRound, createLoad } from './round.js'
import { tolFor } from './scoring.js'

export function seeded(seed) {
  let a = seed >>> 0
  const next = () => {                                 // mulberry32
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    chance: (p) => p > 0 && next() < p,
    between: (lo, hi) => lo + (hi - lo) * next(),
    pick: (list) => list[Math.floor(next() * list.length)],
    normal: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()),
  }
}

export const TRAITS = {
  own: { rest: 600, in: 2600, pause: 400, out: 3000 }, // their own breath, ms
  spread: 0.08,        // sd of in and out, as a share of the part
  spreadStill: 60,     // sd of rest and pause, ms
  always: {},          // parts they breathe their own way whatever is asked, e.g. { pause: 200 }
  skill: null,         // null: follow the plan and see. 0 to 1: that share of kites is meant to succeed
  tap: 0,              // chance a kite has a stray 60 to 200 ms tap in its rest
  lift: 0, liftMs: [40, 200], // chance the finger lifts mid in-breath, and for how long
  forgetTurn: 0,       // chance they never let go between in and out
  stuck: 0,            // chance a hold goes on for up to 30 s
  wander: 0,           // chance they stop pressing mid-kite for up to 30 s
  stop: 0,             // chance of the stop button in a kite
  hide: 0,             // chance the phone hides the page in a kite
  dizzy: 0,            // chance of "dizzy or short of air" in a kite
  smaller: 0,          // chance they ask for a smaller kite between kites
  wait: [600, 4000],   // easy breathing before begin, ms
}

// Level 1 rows are breathed as the plan of the same name; these two have none.
const RECIPE = {
  slow: 'even', matched: 'even',
}

export function createBreather(seed, traits = {}) {
  const me = { ...TRAITS, ...traits }
  const rng = seeded(seed)

  function aim(spec, size) {
    const from = spec.kind === 'own' ? me.own : planOf(RECIPE[spec.row] ?? spec.row, size)
    const parts = { ...from, ...me.always }
    if (me.skill === null) {
      for (const p of PARTS) {
        const sd = p === 'in' || p === 'out' ? me.spread * parts[p] : me.spreadStill
        parts[p] = Math.max(p === 'in' || p === 'out' ? 200 : 0, parts[p] + sd * rng.normal())
      }
    } else {
      // Inside every tolerance or well outside it, so skill is the success rate.
      for (const p of PARTS) parts[p] += rng.between(-40, 40)
      if (!rng.chance(me.skill)) parts.in = RULES.clean.breathMax + tolFor(6000) + rng.between(100, 900)
    }
    return Object.fromEntries(PARTS.map((p) => [p, Math.round(parts[p])]))
  }

  // One round from time t. Returns the time it ended.
  function fly(round, t) {
    const pads = round.control === 'one' ? ['one', 'one'] : ['in', 'out']
    const until = (to) => { round.advance(to); t = to }
    const go = (ms) => { until(t + ms); return round.kiteOpen }
    const hold = (pad, ms) => {
      round.press(pad, t)
      const open = go(rng.chance(me.stuck) ? rng.between(ms, 30000) : ms)
      round.release(pad, t)
      return open
    }
    const still = (ms) => go(rng.chance(me.wander) ? rng.between(ms, 30000) : ms)

    const kite = () => {
      const size = round.view(t).size
      if (rng.chance(me.smaller) && size !== 'small') round.setSize(size === 'full' ? 'medium' : 'small', t)
      const parts = aim(round.spec, round.view(t).size)
      round.begin(t)
      const cut = rng.chance(me.dizzy) ? 'dizzy' : rng.chance(me.stop) ? 'stop' : rng.chance(me.hide) ? 'hidden' : null
      const cutAt = cut ? t + rng.between(0, wholeOf(parts)) : Infinity
      const cutNow = () => {
        if (t < cutAt) return false
        if (cut === 'dizzy') round.end('dizzy', t)
        else round.letGo(cut, t)
        return true
      }
      if (rng.chance(me.tap) && parts.rest > 400) {
        const ms = Math.min(rng.between(60, 200), parts.rest / 3)
        go(parts.rest / 3); round.press(pads[0], t); go(ms); round.release(pads[0], t)
        if (!go(parts.rest * 2 / 3 - ms)) return
      } else if (!still(parts.rest)) return
      if (cutNow()) return
      if (rng.chance(me.forgetTurn)) { hold(pads[0], parts.in + parts.pause + parts.out); return }
      if (rng.chance(me.lift)) {
        const lift = rng.between(...me.liftMs)
        const first = parts.in * rng.between(0.3, 0.7)
        hold(pads[0], first); go(lift); hold(pads[0], parts.in - first)
      } else if (!hold(pads[0], parts.in)) return
      if (cutNow() || !still(parts.pause)) { if (!round.kiteOpen && !cut) hold(pads[1], parts.out); return }
      hold(pads[1], parts.out)
      cutNow()
    }
    while (!round.over) { go(rng.between(...me.wait)); kite() }
    return t
  }
  return { fly, rng, traits: me }
}

// Many page loads by one breather. choose(rng) names each round. Rounds go on until
// the load refuses one. Returns every round's record, for an auditor to go through.
export function flyCareer(seed, { traits, loads = 3, maxRounds = 12, choose, caps }) {
  const breather = createBreather(seed, traits)
  const rounds = []
  for (let l = 0; l < loads; l++) {
    const load = createLoad({ caps })
    let t = 0
    for (let n = 0; n < maxRounds; n++) {
      const pick = choose(breather.rng)
      const blocked = load.blocks(pick.spec)
      if (blocked) { rounds.push({ load: l, blocked, spec: pick.spec }); break }
      const round = createRound({ ...pick, load, caps })
      t = breather.fly(round, t) + 20000
      rounds.push({ load: l, ...round.result() })
    }
  }
  return rounds
}
