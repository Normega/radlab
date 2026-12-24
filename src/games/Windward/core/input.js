// Raw presses in, kites out. Pure: the same log always gives the same kites, so
// a log flown under one rule can be read again under any other.
//
// THE LOG is one round's array, in time order. t is whole ms on any one clock.
//   { t, type: 'begin' }
//   { t, type: 'press' | 'release', pad: 'in' | 'out' | 'one', how? }
//     how: 'cancelled' the phone took the touch away · 'slide' the thumb slid from one
//     pad to the other · 'forced' the game let go for the person (stop, hidden page)
//   { t, type: 'note', what, pad?, how? }   kept for the record; makes no kite
//     what: 'second' | 'secondUp' another finger on a pad already held · 'ignored'
//   { t, type: 'close', why }     the game let the open kite go: unscored
//   { t, type: 'size', size }     a size change: also lets the open kite go
//   { t, type: 'run' | 'runEnd' }  breathing outside a kite begins and ends; makes no kite
//   { t, type: 'call', slot, value }            hidden rounds: how close it felt, 1 to 6
//   { t, type: 'answer', slot, right, choice? } listening rounds. slot: a kite's, or 'round'
// Any of them may carry late: ms, when it reached the page after its time was settled.
//
// A KITE is begin -> rest -> in -> pause -> out (W14). It ends when the out-breath
// is let go; that is settled 300 ms later, or sooner if begin is pressed, because
// a shorter lift is a slip.
//
//   { begin, end, rest, in, pause, out,     ms; null for a part never reached
//     ended: 'flown' | 'unfinished' | why,  why = the close event's reason
//     ms,                                   from the first begin press to the end
//     scored,                               false only for a close event
//     size, flags: { name: count } }
//
// FLAGS, where the log can show them:
//   slip         a tap or a short lift that was ignored
//   pauseLost    the turn from in to out was read as a slip, so two breaths fused.
//                Sure on a two-pad log. On a one-button log it means "may have been":
//                a short lift in the in-breath and a lost turn leave the same presses
//   turnUnsure   one button: the same doubt about a short lift in the out-breath
//   splitBreath  two pads: a lift of 300 ms or more in the in-breath
//   reversed     two pads: the kite began with an out-breath
//   followed     a press came within 1.5 s of the kite's end, with no begin
//   unfinished   begin was pressed, or the log ended, before an out-breath
//   overHeld     a pause or rest past 4 s, or a key held to its limit
//   sidesGuessed a one-button log read by `twoPads`
// inDoubt() gathers the ones after which a kite's parts may not be one breath.
//
// WHAT NO RULE CAN SEE. A log holds presses, not breaths. Pressing late, pressing
// the wrong pad all the way through, or pressing without breathing at all can look
// like good kites. Each rule's own blind spots are written above it.

import { normalizeSegments } from '../../Kite/breathShapes.js'
import { RULES, PARTS } from './rules.js'

const bump = (flags, name, n = 1) => { if (n > 0) flags[name] = (flags[name] ?? 0) + n }

// ── two pads ────────────────────────────────────────────────────────────────
// In and out have a pad each. The 300 ms slip rules apply to one side only, so a
// change of side is a real turn however short the pause, down to none at all.
// Blind spots: pressing the wrong pad for the breath being taken; a lift of
// 300 ms or more in the middle of an in-breath, which reads as a pause (flagged
// splitBreath, but the lungs may really have paused).
function readTwoPads(kite, now) {
  const down = { in: null, out: null }
  const dead = { in: false, out: false }
  const closed = []
  let active = null
  let since = kite.begin
  const turn = (to, t) => {
    if (t > since) closed.push({ phase: active ?? 'pause', t0: since, t1: t })
    active = to
    since = t
  }
  for (const e of kite.presses) {
    const pad = e.pad
    const other = pad === 'in' ? 'out' : 'in'
    if (e.type === 'press') {
      if (down[pad] !== null) continue
      down[pad] = e.t
      dead[pad] = false
      turn(pad, e.t)                                   // both down: the last one pressed wins
    } else if (down[pad] !== null) {
      const held = e.t - down[pad]
      down[pad] = null
      if (active !== pad) continue
      // Rollover (D60): fall back to the pad still held only after a slip.
      const back = down[other] !== null && !dead[other] && held < RULES.input.slipHold
      if (down[other] !== null && !back) dead[other] = true
      turn(back ? other : null, e.t)
    }
  }

  const flags = {}
  const segs = normalizeSegments(closed)
  const holds = (list) => list.filter((s) => s.phase !== 'pause').length
  bump(flags, 'slip', holds(closed) - holds(segs))
  if (now > since || active) {                         // the open part goes on as it is
    const open = { phase: active ?? 'pause', t0: since, t1: now }
    const last = segs[segs.length - 1]
    const before = segs[segs.length - 2]
    if (last?.phase === open.phase) last.t1 = now
    else if (active && last?.phase === 'pause' && before?.phase === active && last.t1 - last.t0 < RULES.input.slipGap) {
      segs.pop()
      before.t1 = now
    } else segs.push(open)
  }

  const parts = { rest: 0, in: 0, pause: 0, out: 0 }
  let seenIn = false, seenOut = false, outEnd = null, turnAt = null
  for (const s of segs) {
    const ms = s.t1 - s.t0
    if (s.phase === 'in') {
      if (seenOut) break
      if (seenIn && parts.pause > 0) bump(flags, 'splitBreath')
      seenIn = true
      parts.in += ms
    } else if (s.phase === 'out') {
      if (!seenIn) { bump(flags, 'reversed'); parts.rest += ms; continue }
      seenOut = true
      turnAt ??= s.t0
      parts.out += ms
      outEnd = s.t1
    } else if (!seenIn) parts.rest += ms
    else if (!seenOut) parts.pause += ms
  }
  const phase = active === 'in' && !seenOut ? 'in'
    : active === 'out' && seenIn ? 'out'
      : seenOut ? 'done' : seenIn ? 'pause' : 'rest'
  return {
    phase, parts, flags, seenIn, turnAt,
    outEnd: seenOut && active !== 'out' ? outEnd : null,
    held: active, heldSince: active ? since : null, quietSince: active ? null : since,
  }
}

// ── one button ──────────────────────────────────────────────────────────────
// The first hold is the in-breath and the second is the out-breath.
//
// oneButtonOrder: a gap of 80 ms or more after a hold of 1 s or more is the turn.
//   After a shorter hold the turn needs 300 ms, as in W15, so a tap is still a tap.
//   Blind spots: a finger lifted for 80 ms or more in the middle of an in-breath
//   splits it. If the real turn is slower than 300 ms the kite ends at the top of the
//   breath and the out-breath arrives with no kite open (followed). If it is quicker,
//   the rest of the in-breath joins the out-breath and the kite looks whole
//   (turnUnsure). A turn quicker than 80 ms fuses the breaths (pauseLost). A turn made
//   without lifting at all leaves one long hold and no flag. A person who starts by
//   breathing out gets every kite upside down and nothing in the log shows it.
// oneButton300 (W15 as written; for replay only): every gap under 300 ms is a slip.
//   Blind spot: a natural pause of 200 to 300 ms disappears, and in and out fuse.
//
// On a two-pad log the pads say when the breath really turned, so what went wrong is
// known. On a one-button log it can only be doubted, whatever the kite did next.
const readOneButton = (turnGap) => (kite, now) => {
  const { slipGap, slipHold, turnHold } = RULES.input
  const down = new Set()
  const holds = []
  let since = kite.begin
  for (const e of kite.presses) {
    if (e.type === 'press') {
      if (down.has(e.pad)) continue
      down.add(e.pad)
      if (down.size === 1) { holds.push({ t0: e.t, t1: null, pads: [e.pad] }); since = e.t }
      else holds[holds.length - 1].pads.push(e.pad)
    } else if (down.delete(e.pad) && down.size === 0) {
      holds[holds.length - 1].t1 = e.t
      since = e.t
    }
  }
  const held = down.size > 0
  const end = (h) => h.t1 ?? now
  const known = (h) => h.pads[0] !== 'one'
  const lastPad = (h) => h.pads[h.pads.length - 1]

  const flags = {}
  let a = null, b = null                               // the in-breath and the out-breath
  // Could this moment inside a hold have been a turn? Only between two real holds.
  const maybeTurn = (from, at, to) => at - from >= slipHold && to - at >= slipHold
  const fuse = (into, h, doubt) => {
    if (!known(h) && into.t1 - into.t0 >= slipHold && end(h) - h.t0 >= slipHold) flags[doubt] = 1
    else if (!known(h) || lastPad(into) === h.pads[0]) bump(flags, 'slip')
    into.t1 = h.t1
    into.pads = [...into.pads, ...h.pads]
  }
  for (const h of holds.map((x) => ({ ...x }))) {
    if (!a) a = h
    else if (!b) {
      const gap = h.t0 - a.t1
      const was = a.t1 - a.t0
      if (gap < slipGap && !(was >= turnHold && gap >= turnGap)) fuse(a, h, 'pauseLost')
      else if (was < slipHold) { bump(flags, 'slip'); a = h }
      else b = h
    } else if (h.t0 - b.t1 < slipGap) fuse(b, h, 'turnUnsure')
    else if (b.t1 - b.t0 < slipHold) { bump(flags, 'slip'); b = h }
  }
  if (a && known(a)) {
    const { turnAt } = readTwoPads(kite, now)
    if (turnAt !== null && turnAt >= a.t0 && turnAt <= end(a)) flags.pauseLost = 1
    if (a.pads[0] === 'out') flags.reversed = 1
    if (b && lastPad(a) === 'in' && b.pads[0] === 'in') flags.splitBreath = 1
  } else if (a) {
    // Two thumbs taking turns on the one button: the second lands before the first lifts.
    for (const n of kite.notes) {
      if (maybeTurn(a.t0, n.t, end(a))) flags.pauseLost = 1
      if (b && maybeTurn(b.t0, n.t, end(b))) flags.turnUnsure = 1
    }
  }

  const real = (h) => h && (h.t1 === null || h.t1 - h.t0 >= slipHold)
  const seenIn = !!real(a)
  const seenOut = !!(b && real(b))
  const parts = {
    rest: (a && seenIn ? a.t0 : now) - kite.begin,
    in: seenIn ? end(a) - a.t0 : 0,
    pause: seenIn && a.t1 !== null ? (seenOut ? b.t0 : now) - a.t1 : 0,
    out: seenOut ? end(b) - b.t0 : 0,
  }
  const phase = !seenIn ? 'rest' : a.t1 === null ? 'in' : !seenOut ? 'pause' : b.t1 === null ? 'out' : 'done'
  return {
    phase, parts, flags, seenIn,
    outEnd: seenOut && b.t1 !== null ? b.t1 : null,
    held: held ? holds[holds.length - 1].pads.at(-1) : null,
    heldSince: held ? since : null, quietSince: held ? null : since,
  }
}

const readers = {
  twoPads: readTwoPads,
  oneButtonOrder: readOneButton(RULES.input.turnGap),
  oneButton300: readOneButton(RULES.input.slipGap),
}
export const INPUT_RULES = Object.keys(readers)

// A one-button log does not say which side a hold was, so there is nothing for
// two pads to use. It is read in order and every kite says its sides are guessed.
export function readKite(kite, rule, now) {
  const guessed = rule === 'twoPads' && kite.presses.some((e) => e.pad === 'one')
  const r = readers[guessed ? 'oneButtonOrder' : rule](kite, now)
  if (guessed) r.flags.sidesGuessed = 1
  return r
}

// After any of these, a kite's four parts may not be the four parts of one breath.
export const inDoubt = ({ flags }) =>
  !!(flags.pauseLost || flags.turnUnsure || flags.splitBreath || flags.reversed || flags.followed)

// ── the reader ──────────────────────────────────────────────────────────────
// One reducer for live play and for replay, so the two cannot disagree.
// before: kites flown earlier in the same round, when it goes on after a reload.
export function createReader(rule, { size = 'full', slots = RULES.SLOTS_PER_ROUND, before = [] } = {}) {
  if (!readers[rule]) throw new Error(`windward: no input rule ${rule}`)
  const kites = [...before]
  let open = null
  let stray = null                                     // a hold with no kite open
  let outside = 0                                      // presses with no kite open
  let sizeNow = size

  const finish = (reading, ended, end) => {
    const { parts, flags, seenIn, outEnd } = reading
    const flown = ended === 'flown'
    const reached = { rest: true, in: seenIn, pause: seenIn && reading.phase !== 'in', out: outEnd !== null || reading.phase === 'out' }
    if (ended === 'unfinished') bump(flags, 'unfinished')
    if (parts.rest > RULES.caps.still || parts.pause > RULES.caps.still || ended === 'held') bump(flags, 'overHeld')
    const kite = { begin: open.begin, end, ms: end - open.first, size: open.size, ended, scored: flown || ended === 'unfinished', flags }
    for (const p of PARTS) kite[p] = reached[p] ? parts[p] : null
    kites.push(kite)
    // A press already under way when the kite ended belongs to what comes next.
    stray = flown && reading.held && reading.heldSince >= outEnd ? { t: reading.heldSince, pad: reading.held } : null
    if (stray) outside++
    open = null
  }
  // Has the open kite ended by time t? Its out-breath was let go 300 ms ago or more.
  const settle = (t) => {
    if (!open) return
    const r = readKite(open, rule, t)
    if (r.outEnd !== null && t - r.outEnd >= RULES.input.slipGap) finish(r, 'flown', r.outEnd)
  }
  const strayEnds = (t) => {
    const last = kites[kites.length - 1]
    const { slipHold, followOn } = RULES.input
    if (kites.length > before.length && last.ended === 'flown' && t - stray.t >= slipHold && stray.t - last.end < followOn) last.flags.followed = 1
    stray = null
  }

  return {
    kites,
    get outside() { return outside },
    get open() { return open },
    settle,
    read: (t) => (open ? readKite(open, rule, t) : null),
    push(e) {
      settle(e.t)
      if (e.type === 'begin') {
        const r = open && readKite(open, rule, e.t)
        if (r && (r.held || r.phase === 'rest')) {     // a second begin re-times the rest; a held pad wins
          if (!r.held) { open.begin = e.t; open.presses = []; open.notes = [] }
          return
        }
        if (r) finish(r, r.outEnd !== null ? 'flown' : 'unfinished', r.outEnd ?? e.t)
        stray = null
        if (kites.length < slots) open = { begin: e.t, first: e.t, size: sizeNow, presses: [], notes: [] }
      } else if (e.type === 'close' || e.type === 'size') {
        if (e.type === 'size') sizeNow = e.size
        if (open) {
          const r = readKite(open, rule, e.t)
          // an out-breath already let go is a whole kite, whatever comes next
          if (r.outEnd !== null) finish(r, 'flown', r.outEnd)
          else finish(r, e.type === 'size' ? 'size' : e.why, e.t)
        }
        stray = null
      } else if (e.type === 'note') {
        if (open && e.what === 'second') open.notes.push(e)
      } else if (['call', 'answer', 'run', 'runEnd'].includes(e.type)) {
        // about a kite, not part of one: scoring reads these
      } else if (open) open.presses.push(e)
      else if (e.type === 'press') { outside++; stray ??= { t: e.t, pad: e.pad } }
      else if (stray?.pad === e.pad) strayEnds(e.t)
    },
    // The log is over: a kite still open was never finished under this rule.
    end(t) {
      settle(t)
      if (stray) strayEnds(t)
      if (!open) return
      const r = readKite(open, rule, t)
      finish(r, r.outEnd !== null ? 'flown' : 'unfinished', r.outEnd ?? t)
    },
  }
}

// -> { kites, outside }   outside: presses made while no kite was open
export function readLog(log, rule, { size, slots, before, ended = true } = {}) {
  const reader = createReader(rule, { size, slots, before })
  for (const e of log) reader.push(e)
  if (ended && log.length) reader.end(log[log.length - 1].t)
  return { kites: reader.kites, outside: reader.outside }
}
