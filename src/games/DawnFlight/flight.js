// ── flight.js ───────────────────────────────────────────────────────────────
//
// Dawn Flight: a duck that rises on the in-breath and sinks on the out-breath,
// past reeds to fly over and willow branches to fly under. Pure, React-free: the
// page draws it (scene.js), the tests fly it with invented players (breather.js).
// Design and reasons: docs/markdowns/dawn_flight_design.md
//
//   const f = createFlight({ seed, duck, open })
//       duck   'Quick' | 'Gentle' | 'Floaty': how it answers the breath (DUCKS)
//       open   true: no gates at all, to see how breathing goes without them
//   f.step(tMs, { live, found, fresh })    once a frame
//       live   createLiveBreath(); found: the camera has found the tiles that
//       breathe; fresh: pictures are arriving
//   f.phase   'finding' | 'learning' | 'lifting' | 'free' | 'course' | 'home' | 'done'
//   f.mode    'fly' | 'still' (no breath: the world waits) | 'lost' (cannot tell) | 'paused'
//   f.h       height drawn and judged, 0 = usual bottom of a breath, 1 = usual top
//   f.air     0 on the water, 1 flying
//   f.x       distance flown, in screen widths
//   f.mirror  0 rippled, 1 a mirror: grows while the camera can follow a moving breath
//   f.flock   1 the ducklings are together, 0 scattered by a movement; none is ever lost
//   f.guest   { kind, spot, x, born, left } an animal that came out on still water, or null
//
// Steering, not a pacer: nothing here says when to breathe. A gate is placed about two
// breaths ahead from the player's own recent rhythm, at a small random offset, and
// never moves. Gates come at uneven distances and heights, a breath or more apart, give or take a quarter.
// A gate on screen when the signal goes is given back, not judged.
import { median } from '../shared/breath/breathEvents.js'

export const GATES = 36, STRETCH = 12, REST = 2.5   // a longer gap, in breaths, after each stretch
// Height needed above, or below: easy, middling, far. No one height clears both sides,
// so a duck parked in the middle clears nothing.
export const OVER = [0.53, 0.57, 0.62], UNDER = [0.47, 0.43, 0.38]
export const KINDS = { over: ['reeds', 'rocks', 'heron'], under: ['willow', 'wisteria', 'lanterns'] }
export const BREATH_W = 0.375                   // screen widths flown in one breath
export const HALF_W = 0.06 * BREATH_W           // half the width an obstacle is drawn at, near its tip
// What counts is a little smaller than what is drawn: half the width, and the tip may be
// brushed. OVER and UNDER stay apart by more than two brushes, so the middle still clears nothing.
export const HIT_W = 0.5 * HALF_W, BRUSH = 0.02
export const DUCK_X = 0.25                      // where the duck sits, from the left
const SEEN = 1 - DUCK_X + 0.05                  // gates start this far ahead: just off screen
const LIFTS = 2                                 // in-breaths that lift the duck off the water
const KNOWN = 5                                 // breaths seen, before the flight or in it, before the first gate; they set P0
const SOON = 1.25                               // breaths ahead a gate may appear, fading in, when the sky is empty
// Breaths between gates and how often: one and a half is over then under. Never half a
// breath: over and under that close looked crowded (Norm, 2026-12-31). Slow breathers get
// fewer of the long ones, so that nobody waits long for the next.
const GAPS = [1, 1.5, 2], OFTEN = (p) => p < 4 ? [0.45, 0.4, 0.15] : p < 6 ? [0.5, 0.5, 0] : [0.65, 0.35, 0]
// Gates come sooner than the player's own turn as often as later. Version 0.1 only had
// later ones, so waiting with the breath held was always the easy answer (Norm, 2026-12-29).
const OVER_BY = [-0.10, 0.10], UNDER_BY = [-0.10, 0.15], OVER_SOONER = [-0.10, 0], UNDER_SOONER = [-0.20, -0.10]   // of a breath
const SLOWED = 1.10, KEEP = 0.90, FAR = 0.25, SETTLED = 0.20                             // of P0
const QUICK_S = 3, QUICK_P0_S = 3.3, NO_SOONER_S = 3.5
const LOST_MS = 500, PERCH_MS = 6500            // 'still' is itself 3.5 s, so the duck lands at 10 s
const MOVED = 0.15                              // change of height that ends a hold
const ASK_MS = 30000, ASK_FIRST_MS = 45000      // then the page offers help
const V_TAU = 0.4, LIMIT_S = 720, QUICK_FLIGHT_S = 120, OPEN_FLIGHT_S = 330
const PAUSED = 0.1                              // of the sky a second: slower than this is a pause
// tau: seconds of each of two smoothings. fill: share of the sky a usual breath crosses.
// Less of both means less push up and down: on ten recordings the sharpest pushes of
// Gentle are half those of version 0.3, whose Gentle was about what Quick is now.
export const DUCKS = { Quick: { tau: 0.2, fill: 0.9 }, Gentle: { tau: 0.35, fill: 0.6 }, Floaty: { tau: 0.55, fill: 0.5 } }
export const DUCK = 'Gentle'
// A pause this much longer than the player's own lets the duck drift to the middle.
const REST_MORE_S = 1, REST_MAX_S = 1.5, DRIFT_TAU = 0.8, MIDDLE = 0.5
const STIR_S = 0.3                              // movement shorter than this is a flicker of the signal, not the end of a pause
const MIRROR_S = 20, FADE_S = 8, RIPPLE_S = 1.2                                          // to clear; to dull in a hold; to break
export const GUESTS = ['otter', 'swan', 'fawn', 'turtle', 'frog', 'fish']
const GUEST_MS = 14000, GUEST_GAP_MS = 8000, SEEN_MS = 2000
const TRACE_LAG_MS = 188                        // liveBreath dates a turn this much before its sample

export function rng(seed) {
  let s = (Math.floor(Math.abs(seed)) % 2147483646) + 1
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
}

// Height from the live trace. The bottom and the size of a breath change only when
// a breath turns, so holding still keeps the duck level. A bigger breath than usual
// goes no higher than just past the top.
export function createHeight() {
  let lows = [], sizes = [], lo = NaN, S = NaN, seenOn = null, seenPeak = null, h = 0
  return {
    get h() { return h },
    get sizes() { return sizes.length },
    // after a gap the bottom is new; after learning new tiles the size is too
    reset(all) { lows = []; lo = NaN; seenOn = null; seenPeak = null; if (all) { sizes = []; S = NaN } },
    // held: no breath is under way, so nothing that turns now says where a breath lies
    step(live, dt, held = false) {
      const { t, v } = live.trace, i = v.length - 1, c = live.current
      if (i < 0) return h
      if (held && c) { seenOn = c.on; seenPeak = c.peak }
      if (c && c.on !== seenOn) { seenOn = c.on; seenPeak = null; lows.push(c.low); if (lows.length > 3) lows.shift() }
      if (c && c.peak != null && c.peak !== seenPeak) {
        seenPeak = c.peak
        let top = -Infinity
        for (let k = i; k >= 0 && t[k] >= c.on + TRACE_LAG_MS; k--) top = Math.max(top, v[k])
        if (top > c.low) { sizes.push(top - c.low); if (sizes.length > 5) sizes.shift() }
      }
      if (!lows.length) return h
      const lo1 = median(lows), S1 = Math.max(0.5 * live.depth, 0.9 * (sizes.length ? median(sizes) : live.depth))
      if (Number.isNaN(lo)) lo = lo1
      if (Number.isNaN(S)) S = S1
      const a = 1 - Math.exp(-dt / 1.5)
      lo += a * (lo1 - lo); S += a * (S1 - S)
      const slope = i > 8 ? (v[i] - v[i - 8]) / 0.4 : 0
      const x = (v[i] - lo) / S + Math.max(-0.08, Math.min(0.08, 0.15 * slope / S))
      h = x > 0.9 ? 0.9 + 0.15 * Math.tanh((x - 0.9) / 0.15) : x < 0.1 ? 0.1 - 0.15 * Math.tanh((0.1 - x) / 0.15) : x
      return h
    },
  }
}

// The duck answers the breath a little late and smooths it twice, so it is pushed up and
// down gently, and quick small breaths bob it less and need not be replaced by a hold.
export function createResponse(duck = DUCK) {
  const { tau, fill } = DUCKS[duck], MID = 0.47
  let a = null, b = null
  const lim = (x) => x > 0.9 ? 0.9 + 0.15 * Math.tanh((x - 0.9) / 0.15) : x < 0.1 ? 0.1 - 0.15 * Math.tanh((0.1 - x) / 0.15) : x
  return {
    lagS: (P) => 2 * Math.atan(2 * Math.PI / P * tau) * P / (2 * Math.PI),
    reset() { a = b = null },
    copy() { const r = createResponse(duck); r.put(a, b); return r },
    put(x, y) { a = x; b = y },
    step(goal, dt, P) {
      a ??= goal; b ??= goal
      const k = 1 - Math.exp(-dt / tau)
      a += (goal - a) * k; b += (a - b) * k
      return lim(MID + fill * (1 + (2 * Math.PI / P * tau) ** 2) * (b - MID))
    },
  }
}

const clear = (g, h) => g.side > 0 ? h >= g.need - BRUSH : h <= g.need + BRUSH

// The same gates slid along the flight that was flown: what luck alone would clear.
// Breathing in time without looking does better than this, as gates follow the rhythm.
export function luck(record, path) {
  const up = path.filter(p => p.air > 0.9)
  if (record.length < 10 || up.length < 100) return NaN
  const from = record[0].x, span = record[record.length - 1].x - from, N = 40
  let n = 0, ok = 0
  for (const g of record) for (let k = 0; k < N; k++) {
    const at = from + span * (k + 0.5) / N, near = up.filter(p => Math.abs(p.x - at) <= HIT_W)
    if (near.length < 2) continue
    n++; if (near.every(p => clear(g, p.h))) ok++
  }
  return n > 100 ? ok / n : NaN
}

export function createFlight({ seed = 1, gates: total = GATES, duck = DUCK, open = false } = {}) {
  const rand = rng(seed * 104729 + 7), luckOf = rng(seed * 7 + 3), height = createHeight(), answer = createResponse(duck)
  let phase = 'finding', mode = 'fly', air = 0, h = 0, x = 0, v = 0, V = BREATH_W / 4.5
  let last = null, firstT = null, began = null, lift = 0, lifts = 0, seenOn = null, lastEnd = -Infinity, freeN = 0
  let badAt = null, badWhy = '', stillAt = null, stillH = 0, quietAt = null, waitAt = null, needSizes = 0
  let P0 = NaN, firstP0 = NaN, off = null, rebased = false, quick = false, homeAt = null, endedWhy = null
  let gates = [], lastT = -Infinity, gap = 1, lastSide = 0, lastKind = '', cleared = 0, judged = 0, givenBack = 0, id = 0, joinedAt = -Infinity
  let ghosts = [], ghostN = 0, ghostOk = 0, ghostNext = 0
  let lostS = 0, stillS = 0, flownS = 0, offS = 0, pauseS = 0, driftS = 0, mirrorS = 0
  let rest = 0, stirred = 0, longest = 0, drift = 0, mirror = 0, flock = 1, guest = null, guestAt = -Infinity, order = []
  const rests = [], seen = []                   // rests: the longest pause in each of the first breaths
  const stops = [], goals = []                  // stops: { min, why, gates }: each time the world stopped
  const lens = [], path = [], record = []       // lens: { min, s, course, pause }, path: { x, h, air }

  const pending = () => gates.filter(g => g.state === 'ahead')
  const pick = (a) => a[Math.floor(rand() * a.length)]
  const recent = (n) => lens.slice(-n).map(b => b.s)
  const pace = () => lens.length < 3 ? 4.5 : median(recent(6))
  const P = () => {
    const p = Math.max(QUICK_S, Math.min(9, pace()))
    return Number.isNaN(P0) ? p : Math.max(KEEP * P0, p)         // gates follow a slower breath, not a quicker one
  }
  // The player's own pause, from the first six breaths of the flight and then fixed, so
  // that a habit of holding does not stretch it.
  const restLimit = () => REST_MORE_S + Math.min(REST_MAX_S, rests.length < 3 ? 0.15 * P() : median(rests))
  const arrival = (g, t) => t + 1000 * (g.x - x + (V - v) * V_TAU) / V

  function giveBack(why) {
    if (phase !== 'done') stops.push({ min: flownS / 60, why, gates: pending().length })
    for (const g of gates) if (g.state === 'ahead') { g.state = 'gone'; g.at = last; givenBack++ }
    ghosts = []; lastT = -Infinity
  }

  // A little sooner or later than the player's own turn, in breaths.
  function offset(side) {
    const p = P(), slow = !Number.isNaN(P0) && pace() > SLOWED * P0
    const [a, c] = side > 0 ? (slow ? OVER_SOONER : OVER_BY) : (slow ? UNDER_SOONER : UNDER_BY), d = a + (c - a) * rand()
    return p < NO_SOONER_S ? Math.abs(d) : d
  }
  // The time (ms) of the first over or under turn at least `from`, moved by d.
  function target(live, from, side, d) {
    const p = P(), b = live.breaths.slice(-6), top = b.length < 3 ? 0.42 * p : median(b.map(q => q.inhaleS))
    let at = live.current.on / 1000 + (side > 0 ? top + 0.03 * p : -0.07 * p) + d * p + answer.lagS(p)
    while (at * 1000 < from) at += p
    return at * 1000
  }
  const need = (side) => (side > 0 ? OVER : UNDER)[Math.floor(rand() * 3)]

  function place(live, t) {
    const waiting = pending(), placed = judged + waiting.length, p = P(), stale = Math.abs(V * p / BREATH_W - 1) > 0.2
    if (!waiting.length) V = BREATH_W / p                       // speed changes only over open water
    if (phase !== 'course' || off || quick || open || placed >= total || !live.current || height.sizes < needSizes) return
    if (waiting.length && stale) return                         // let the sky empty, then change speed
    // never so close that a breath under 3 s would be needed
    const least = lastT + 1000 * Math.max(p * (gap - 0.25), QUICK_S)
    if (least > t + 1000 * Math.max(2 * p, (SEEN + (V - v) * V_TAU) / V)) return
    const side = !lastSide || !waiting.length ? pick([1, -1]) : gap % 1 ? -lastSide : lastSide
    const d = offset(side), h1 = need(side)
    const far = h1 === OVER[2] || h1 === UNDER[2]
    const at = target(live, Math.max(least, t + 1000 * SOON * p), side, far ? d / 2 : d)
    lastKind = pick((side > 0 ? KINDS.over : KINDS.under).filter(k => k !== lastKind))
    gates.push({ id: id++, side, need: h1, kind: lastKind, x: x + V * (at - t) / 1000 - (V - v) * V_TAU, ok: true, state: 'ahead', P: p, born: t })
    lastT = at; lastSide = side
    if ((placed + 1) % STRETCH === 0) { gap = REST; return }
    const [a, b] = OFTEN(p), u = rand()
    gap = u < a ? GAPS[0] : u < a + b ? GAPS[1] : GAPS[2]
  }

  // Gates nobody sees, on a flight without any: what breathing without looking would
  // have cleared, by the same rule.
  function ghostly(live, t) {
    if (open && phase === 'course' && live.current && t >= ghostNext) {
      ghostNext = t + 300
      const side = rand() < 0.5 ? 1 : -1, p = P()
      ghosts.push({ side, need: need(side), at: target(live, t + 2000 * p, side, offset(side)), half: 1000 * p * HIT_W / BREATH_W, ok: true })
    }
    ghosts = ghosts.filter(g => {
      if (Math.abs(t - g.at) <= g.half && !clear(g, h)) g.ok = false
      if (t <= g.at + g.half) return true
      ghostN++; if (g.ok) ghostOk++
      return false
    })
  }

  function onBreaths(live, t, held = false) {
    for (const b of live.breaths) {
      if (b.end <= lastEnd) continue
      lastEnd = b.end
      if (held) continue
      const before = b.end < firstT                             // seen while getting ready
      if (before && b.end < firstT - 45000) continue
      lens.push({ min: flownS / 60, s: (b.end - b.on) / 1000, course: phase === 'course', pause: pauseS, before })
      if (!before && rests.length < 6) rests.push(longest)
      pauseS = 0; longest = 0
      if (phase === 'free') freeN++
      if (phase === 'free' && lens.length >= KNOWN) {
        P0 = median(recent(6))
        if (Number.isNaN(firstP0)) firstP0 = P0
        quick = P0 < QUICK_P0_S
        phase = 'course'
      }
      if (phase === 'course' && off) off.n++
    }
    const c = live.current
    if (c && !held && c.on !== seenOn) {
      seenOn = c.on
      if (phase === 'learning') { phase = 'lifting'; began = t; v = 0 }
      if (phase === 'lifting' && ++lifts > LIFTS) phase = 'free'
    }
  }

  // Breathing that has become much quicker gets open water, not gates. If it stays
  // there, it is the player's new rhythm: start from it, once. A slower breath keeps
  // its gates: they follow it, and come a little sooner than its turns (offset).
  function guard() {
    if (phase !== 'course' || quick || open) return
    const far = 1 - pace() / P0, quickNow = recent(3).every(s => s < QUICK_S)
    if (!off && (quickNow || far > FAR)) off = { n: 0 }
    else if (off && !quickNow && far < SETTLED) off = null
    else if (off && off.n >= 6 && !pending().length) {
      if (rebased) { endedWhy = 'pace'; phase = 'home'; return }
      rebased = true; P0 = median(recent(6)); quick = P0 < QUICK_P0_S; off = null
    }
  }

  // The pond answers sitting still and breathing, never holding: a mirror while the camera
  // follows a moving breath, dull in a long pause, broken by a movement. Animals come out
  // on the mirror and slip away when it breaks. The ducklings scatter and swim back.
  function pond(t, dt) {
    const resting = rest > restLimit() || mode === 'still'
    mirror = Math.max(0, Math.min(1, mirror + dt * (mode === 'lost' ? -1 / RIPPLE_S : resting ? -1 / FADE_S : 1 / MIRROR_S)))
    flock = Math.max(0, Math.min(1, flock + dt * (mode === 'lost' ? -1 / 0.8 : 1 / (1.25 * P()))))
    if (mirror > 0.9) mirrorS += dt
    if (guest) {
      if (!guest.left && (mirror < 0.5 || t - guest.born > GUEST_MS)) { guest.left = t; guestAt = t }
      if (!guest.left && !guest.counted && t - guest.born > SEEN_MS) { guest.counted = true; if (!seen.includes(guest.kind)) seen.push(guest.kind) }
      if (guest.left && t - guest.left > 2000) guest = null
    } else if (mirror === 1 && t - guestAt > GUEST_GAP_MS && phase !== 'home') {
      if (!order.length) order = GUESTS.map(k => [luckOf(), k]).sort((a, b) => a[0] - b[0]).map(q => q[1])
      guest = { kind: order.pop(), spot: 0.55 + 0.3 * luckOf(), x, born: t, left: null, counted: false }
    }
  }

  function judge(t) {
    for (const g of gates) {
      if (g.state !== 'ahead') continue
      const d = x - g.x
      if (Math.abs(d) <= HIT_W && !clear(g, h)) g.ok = false
      if (d <= HIT_W) continue
      g.state = g.ok ? 'cleared' : 'missed'; g.at = t; judged++
      record.push({ x: g.x, side: g.side, need: g.need, ok: g.ok })
      if (g.ok) { cleared++; joinedAt = t }
    }
    gates = gates.filter(g => x - g.x < 1.2 || g.state === 'ahead')
  }

  const api = {
    get phase() { return phase }, get mode() { return mode }, get h() { return h }, get air() { return air }, get x() { return x },
    get gates() { return gates }, get cleared() { return cleared }, get judged() { return judged }, get total() { return total },
    get joinedAt() { return joinedAt }, get path() { return path }, get record() { return record }, get quick() { return quick }, get open() { return !!off },
    get mirror() { return mirror }, get flock() { return flock }, get guest() { return guest },
    // the camera has been no use for so long that the page should offer help
    get stuck() { return waitAt != null && last - waitAt > (phase === 'finding' || phase === 'learning' ? ASK_FIRST_MS : ASK_MS) },
    keepTrying() { if (waitAt != null) waitAt = last },
    pause() { if (mode !== 'paused' && phase !== 'done') { giveBack('Stop pressed'); mode = 'paused'; badAt = null } },
    resume(t) { if (mode === 'paused') { last = t; mode = 'lost'; badAt = -Infinity; badWhy = ''; waitAt = t; height.reset(false); seenOn = null } },
    ahead: (t) => pending().map(g => ({ t: arrival(g, t), side: g.side, need: g.need, P: g.P })),

    step(t, { live, found = true, fresh = true }) {
      const dt = last == null ? 0 : Math.max(0, Math.min(0.25, (t - last) / 1000))
      last = t; firstT ??= t
      if (phase === 'done' || mode === 'paused') return
      const usable = !!live && fresh && live.state !== 'learning' && live.state !== 'unknown'

      if (phase === 'finding' || phase === 'learning') {
        waitAt ??= t
        phase = found ? 'learning' : 'finding'
        if (usable) onBreaths(live, t)
        if (phase !== 'lifting') return
        waitAt = null; mode = 'fly'
      }

      // Can the breath be seen, and is there one?
      if (!usable) {
        if (badAt == null) { badAt = t; badWhy = '' }
        if (live?.reason === 'Recalibrating' || live?.state === 'learning') badWhy = 'new'
        if (mode !== 'lost' && t - badAt > LOST_MS) { mode = 'lost'; waitAt ??= t; giveBack(!fresh ? 'No picture' : live?.reason || 'Not sure') }
      } else if (badAt != null) {
        if (mode !== 'lost') badAt = null
        else if (live.current && live.state === 'inhale') {     // up again on the next clear in-breath
          height.reset(badWhy === 'new'); answer.reset(); pauseS = 0; rest = longest = drift = 0; goals.length = 0; needSizes = badWhy === 'new' ? 2 : 0
          mode = 'fly'; badAt = null; waitAt = null; stillAt = null; seenOn = null
          if (phase === 'lifting') lifts = Math.max(0, lifts - 1)
        }
      }
      let goal = h
      if (usable && mode !== 'lost') goal = height.step(live, dt, mode === 'still') * (phase === 'lifting' ? lift : 1)
      if (usable && mode !== 'lost' && phase !== 'home') {
        if (live.state === 'still') {
          // someone who breathes slowly rests this long anyway: wait a little more for them
          quietAt ??= t
          if (mode !== 'still' && t - quietAt >= Math.max(0, 300 * (P() - 5))) { mode = 'still'; stillAt = t; stillH = goal; waitAt = t; giveBack('No breath') }
        } else quietAt = null
        // In a long hold the detector looks for ever smaller breaths and finds drift. So
        // the hold is over when the height has really changed, not when it says so.
        if (mode === 'still' && Math.abs(goal - stillH) > MOVED) { mode = 'fly'; stillAt = null; waitAt = null; quietAt = null }
      }

      if (phase !== 'home') {
        if (mode === 'lost') lostS += dt
        else if (mode === 'still') stillS += dt
        else if (off) offS += dt
        flownS += dt
      }

      if (usable && mode !== 'lost') {
        onBreaths(live, t, mode === 'still')
        lift += (Math.min(1, lifts / LIFTS) - lift) * (1 - Math.exp(-dt / 0.8))
        goals.push([t, goal])
        while (goals[0][0] < t - 400) goals.shift()
        if (goals.length > 3 && Math.abs(goal - goals[0][1]) < PAUSED * 0.4) { pauseS += dt; stirred = 0 } else stirred += dt
        if (goals.length > 3 && stirred < STIR_S) { rest += dt; longest = Math.max(longest, rest) } else rest = 0
        // Waiting with the breath held is not a way to fly: the duck drifts to the middle.
        // What it has drifted wears off as the breath moves, so it always goes with the breath.
        const over = rest > restLimit()
        if (over && phase !== 'home') driftS += dt
        drift += ((over ? MIDDLE - goal : 0) - drift) * (1 - Math.exp(-dt / DRIFT_TAU))
        h += (answer.step(goal + drift, dt, P()) - h) * (1 - Math.exp(-dt / 0.04))            // the trace has 20 steps a second, the screen 60
      }

      pond(t, dt)
      const down = mode === 'lost' || (mode === 'still' && t - stillAt > PERCH_MS) || (phase === 'home' && homeAt != null && t - homeAt > 5000)
      air += ((down ? 0 : 1) - air) * (1 - Math.exp(-dt / (down ? 0.6 : 0.4)))
      const V1 = mode === 'fly' && !(phase === 'home' && down) ? V * (phase === 'lifting' ? lift : 1) : 0
      // exact for a speed easing towards V1, so gates arrive when they were placed to
      const k = 1 - Math.exp(-dt / V_TAU)
      x += V1 * dt - (V1 - v) * V_TAU * k
      v += (V1 - v) * k

      if (mode === 'fly' && badAt == null) {
        judge(t); guard(); place(live, t); ghostly(live, t)
        if (phase === 'course' && judged >= total) phase = 'home'
      }
      if (phase === 'course' && (flownS > LIMIT_S || (quick && flownS > QUICK_FLIGHT_S) || (open && flownS > OPEN_FLIGHT_S)) && !pending().length) { endedWhy = open ? null : quick ? 'quick' : 'time'; phase = 'home' }
      if (phase === 'home') {
        homeAt ??= t
        if (t - homeAt > 8500) phase = 'done'
      }
      const p = path[path.length - 1]
      if (!p || t - p.t >= 60) path.push({ t, x, h, air })
    },

    finish() { if (phase !== 'done') { endedWhy = 'stopped'; giveBack('Finished'); phase = 'done' } },

    // One line at most, and never when to breathe.
    message() {
      if (mode === 'paused') return ''
      if (phase === 'finding') return 'Sit easy. Finding your shoulders.'
      if (phase === 'learning') return 'Breathe as you like. Learning your breath.'
      if (mode === 'lost') return 'Finding your breath again. Sit as you are.'
      if (mode === 'still' && last - stillAt > PERCH_MS) return 'Breathe whenever you like.'
      if (phase === 'lifting') return lifts < LIFTS ? 'Breathing in lifts the duck.' : 'Breathing out lets it sink.'
      if (phase === 'free') return freeN < 3 ? 'Small, easy breaths are enough.' : ''
      if (phase === 'home') return 'Home.'
      if (quick) return 'Just open water this time.'
      if (open) return ''
      if (off) return 'Open water. Your own pace is enough.'
      const g = pending()[0]
      if (g && judged < 6) {                                    // the first of each side, in words
        const met = gates.some(q => q.side === g.side && (q.state === 'cleared' || q.state === 'missed'))
        if (!met) return `Fly ${g.side > 0 ? 'over' : 'under'} the ${g.kind}.`
      }
      return ''
    },

    summary() {
      const flown = lens.filter(b => !b.before), course = flown.filter(b => b.course), S = course.map(b => b.s), first = flown.slice(0, 6), base = firstP0, byMinute = []
      for (const b of flown) (byMinute[Math.floor(b.min)] ??= []).push(b.s)
      return {
        cleared, judged, total, givenBack, endedWhy, quick, rebased, duck, open, stops, guests: [...seen],
        byMinute: Array.from(byMinute, m => m ? median(m) : NaN),
        pauseStart: first.length >= 3 ? median(first.map(b => b.pause)) : NaN, pauseCourse: course.length >= 3 ? median(course.map(b => b.pause)) : NaN,
        ignoring: ghostN >= 10 ? ghostOk / ghostN : NaN, ghostN, luck: luck(record, path),
        perMin: flownS ? judged / (flownS / 60) : NaN,
        startS: base, courseS: S.length >= 3 ? median(S) : NaN, endS: S.length >= 6 ? median(S.slice(-6)) : NaN,
        drift: flownS ? driftS / flownS : NaN, mirror: flownS ? mirrorS / flownS : NaN,
        lost: flownS ? lostS / flownS : NaN, still: flownS ? stillS / flownS : NaN, noGates: flownS ? offS / flownS : NaN,
        minutes: began == null ? 0 : flownS / 60,
      }
    },
  }
  return api
}
