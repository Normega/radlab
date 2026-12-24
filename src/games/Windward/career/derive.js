// Facts in, state out. Everything a screen shows, a cap decides or a door opens on is worked
// out here, each time, from what was stored (R52, R78). The facts are read in one order, so
// the order they arrived in changes nothing. A fact that cannot be understood is skipped and
// never stops the game; if it might have been about safety, the stricter reading wins (F10).
//
// How it stays quick. The career is folded over the facts in order, and everything before the
// last round is kept as a checkpoint. The next call takes up from there when it is given the
// same facts and a few more after them. Anything else, such as a fact that comes in late or a
// clock that changes what the old ones mean, starts from the beginning. Both ways run the same
// code: deriveAfresh() is derive() with nothing kept, and is what the tests compare it with.

import {
  RULES, SIZES, KINDS, PARTS, judgeRound, callsOf, slotsOf, slotMarks, isPatterned, ownPace, planFor, preselectSize, median, wholeOf,
} from '../core/index.js'
import { LIMITS, rankOf } from './limits.js'
import { createDays, dateOf, isoOf, nextDayAt } from './days.js'
import { LEVELS, ROW_KEYS, DAILY_KEYS, CORE_PLANS, keyOf, needsOf, partsOf } from './levels.js'
import { CELLS, startPass, beginCell, settleCell, defer, isComplete, leftIn, isQuicker, isCellPlan, paceOf } from './nine.js'
import { dailyKind } from './wind.js'

const DAY_ONE = 'windward-1'                           // the rules of a round that names none
const WRONG = LIMITS.WRONG_CLOCK_S * 1000
const LOST_MS = LIMITS.AIR_MAX_S * 1000                // what a kite of unknown length is taken to be
const SAFETY = new Set(['begun', 'kite', 'time', 'ended', 'dizzy'])
const TYPES = new Set([...SAFETY, 'call', 'answer', 'rating', 'script', 'fly', 'skip', 'size', 'offer', 'open', 'pass', 'aside', 'pick', 'quickerOn', 'seen', 'setting', 'account', 'clock'])
const ENDS = new Set(['flown', 'stop', 'dizzy', 'cap', 'time', 'quick', 'left', 'hidden', 'gone'])
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const byTime = (a, b) => a.at - b.at || cmp(a.id, b.id)

const isFact = (f) => !!f && typeof f.type === 'string' && Number.isFinite(f.at)
const isMs = (ms) => Number.isFinite(ms) && ms >= 0
const isKite = (k) => !!k && typeof k === 'object' && typeof k.ended === 'string' && typeof k.scored === 'boolean' && SIZES.includes(k.size)
  && isMs(k.ms) && PARTS.every((p) => (k.ended === 'flown' ? isMs(k[p]) : k[p] == null || isMs(k[p])))
// Time breathed that a fact stands for. One that says none is taken at its longest.
const breathedIn = (f) => (f.type === 'kite' ? (isMs(f.kite?.ms) ? f.kite.ms : LOST_MS) : f.type === 'time' ? (isMs(f.ms) ? f.ms : LOST_MS) : 0)
const isDizzy = (f) => f.type === 'dizzy' || (f.type === 'ended' && !(ENDS.has(f.how) && f.how !== 'dizzy'))

// Can this version make sense of the round at all?
function isReadable(f) {
  const { spec, key, size } = f
  if (!KINDS[spec?.kind] || typeof key !== 'string' || !SIZES.includes(size)) return false
  if (spec.cell !== undefined && !CELLS.includes(spec.cell)) return false
  if ((spec.kind === 'cell' || spec.kind === 'flight') && !(spec.cell && isCellPlan(spec.plan))) return false
  try {
    const slots = slotsOf(spec)
    if (!(slots >= 1 && slots <= 12)) return false
    for (let slot = 0; slot < slots; slot++) planFor(spec, size, slot)
  } catch { return false }
  return !spec.passages || (Array.isArray(spec.passages) && spec.passages.length >= slotsOf(spec))
}

// ── a clock that was wrong (F2) ─────────────────────────────────────────────
// A fact more than a day ahead was written under a wrong clock. A `clock` fact settles it: it
// names the stretches of time in which such facts were found, and they are read as if written
// at that moment, until the real clock has passed the last of them. Until there is a clock
// fact for it, that moment is now.
//
// One clock fact settles every fact ahead when it was made. So nothing here may ask how far
// apart the two are: a clock fact can itself be stamped nearly a day ahead, after the newest
// fact that is not.
const SPAN_GAP = 600000                                // ms with nothing written that part two stretches
function spansOf(times) {
  const spans = []
  for (const at of [...times].sort((a, b) => a - b)) {
    const last = spans.at(-1)
    if (last && at - last[1] <= SPAN_GAP) last[1] = at
    else spans.push([at, at])
  }
  return spans
}
const isSpan = (x) => Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1]) && x[0] <= x[1]
const settles = (f) => (f.type !== 'clock' ? [] : Array.isArray(f.spans) ? f.spans.filter(isSpan) : Number.isFinite(f.past) ? [[f.from ?? f.at + WRONG, f.past]] : [])
const endOf = (f) => settles(f).reduce((end, [, to]) => Math.max(end, to), -Infinity)
const covers = (m, f) => f.at > m.f.at && m.spans.some(([from, to]) => f.at >= from && f.at <= to)

// Add a clock fact to the markers in force, unless it is over or says nothing the others do
// not. One that falls in a stretch another has settled still counts, and speaks from there.
function withMarker(markers, f, now) {
  if (!(now < endOf(f))) return markers
  const spans = settles(f)
  const said = spans.every(([from, to]) => markers.some((m) => m.spans.some((x) => x[0] <= from && x[1] >= to)))
  const over = markers.find((m) => covers(m, f))
  return said ? markers : [...markers, { f, spans, root: over ? over.root ?? over : null }]
}

// ── the facts in order ──────────────────────────────────────────────────────

// Sorted facts -> items { f, at, tz, odd }, in the order the career is told. at: when it
// counts as written. odd: under a wrong clock. null if one belongs before the checkpoint.
function inOrder(sorted, now, base) {
  let { markers } = base
  const usual = []
  const far = []
  for (const f of sorted) {
    if (f.at > now + WRONG) { far.push(f); continue }
    usual.push(f)
    if (f.type === 'clock') markers = withMarker(markers, f, now)
  }
  const under = new Map()                              // marker -> the facts it speaks for
  const ahead = []
  const put = (f) => {
    const by = markers.length ? markers.find((x) => covers(x, f)) : null
    if (!by) return false
    const m = by.root ?? by
    if (base.markers.includes(m)) return null
    if (!under.has(m.f)) under.set(m.f, [])
    under.get(m.f).push(f)
    return true
  }
  const items = []
  const plain = []
  for (const f of usual) {
    const is = put(f)
    if (is === null) return null
    if (!is) plain.push(f)
  }
  for (const f of far) {
    const is = put(f)
    if (is === null) return null
    if (!is) ahead.push(f)
  }
  for (const f of plain) {
    for (const o of under.get(f) ?? []) items.push({ f: o, at: f.at, tz: f.tz, odd: true })
    items.push({ f, at: f.at, tz: f.tz, odd: false })
  }
  return { items, ahead: ahead.map((f) => ({ f, at: now, tz: f.tz, odd: true, ahead: true })), markers }
}

// ── rounds, and which facts are theirs ──────────────────────────────────────

// A round is judged again only when it has something new: its facts never change. A kite that
// is missing or cannot be read keeps its place, unscored, and the others stand (F10).
const judged = new WeakMap()
function judge(r) {
  const parts = [r.length, ...r.kiteFacts, ...r.callFacts, ...r.answerFacts, ...(r.ended?.followed ? [r.ended] : [])]
  const known = judged.get(r.begun)
  if (known && known.parts.length === parts.length && known.parts.every((p, i) => p === parts[i])) return known.value
  const calls = Object.fromEntries(r.callFacts.map((f) => [f.slot, f.value]))
  const answers = Object.fromEntries(r.answerFacts.map((f) => [f.slot, { right: f.right === true, choice: f.choice }]))
  const told = []
  for (let slot = 0; slot < r.length; slot++) {
    const f = r.kiteFacts.find((k) => k.slot === slot)
    const flags = { ...f?.kite.flags, ...(r.ended?.followed?.includes?.(slot) && { followed: 1 }) }
    told.push(f ? { ...f.kite, flags, ...(calls[slot] && { call: calls[slot] }) }
      : { begin: 0, end: 0, ms: 0, rest: null, in: null, pause: null, out: null, ended: 'lost', scored: false, size: told.at(-1)?.size ?? r.size, flags: {} })
  }
  const { kites, marks, earned, earnedSlot, heldSlot } = judgeRound(r.spec, told, answers, r.begun.rules ?? DAY_ONE)
  const value = { kites, marks, earned, earnedSlot, heldSlot, answers, slots: slotMarks(r.spec, kites), calls: callsOf(r.spec, kites) }
  judged.set(r.begun, { parts, value })
  return value
}

// Items -> the rounds begun in them, whole. strange: rounds that cannot be read, or whose
// begin is missing.
function gather(items) {
  const byId = new Map()
  const strange = new Map()
  for (const { f, at, odd, ahead } of items) {
    if (f.type !== 'begun' || byId.has(f.round)) continue
    if (!isReadable(f)) { if (!strange.has(f.round)) strange.set(f.round, { own: f.spec?.kind === 'own', told: false }); continue }
    byId.set(f.round, {
      id: f.round, begun: f, key: f.key, spec: f.spec, size: f.size, at, tz: f.tz, script: f.script ?? null, which: f.which ?? null,
      nine: f.nine ?? null, quicker: !!f.spec.cell && isQuicker(f.spec.cell), patterned: isPatterned(f.spec), odd, ahead: !!ahead,
      kiteFacts: [], callFacts: [], answerFacts: [], ratings: {}, ended: null, dizzy: false, closedAt: null, lastAt: at, need: slotsOf(f.spec),
      patternedMs: 0, outsideMs: 0, length: 0,
    })
  }
  const when = new Map()                               // a round's fact -> its item
  for (const i of items) {
    const { f, at } = i
    if (!f.round) continue
    const r = byId.get(f.round)
    if (!r) {
      if (['kite', 'time', 'ended'].includes(f.type) && !strange.has(f.round)) strange.set(f.round, { own: false, told: false })
      continue
    }
    when.set(f, i)
    const once = (list) => { if (!list.some((k) => k.slot === f.slot)) list.push(f) }
    r.lastAt = Math.max(r.lastAt, at)
    // Two tabs can fill the same slot. One kite is judged; both were breathed (F12).
    if (r.patterned) r.patternedMs += breathedIn(f)
    if (isDizzy(f)) r.dizzy = true
    if (f.type === 'kite') {
      if (!Number.isInteger(f.slot) || f.slot < 0 || f.slot >= r.need) continue
      r.length = Math.max(r.length, f.slot + 1)
      if (isKite(f.kite)) once(r.kiteFacts)
    } else if (f.type === 'time') r.outsideMs += r.patterned ? breathedIn(f) : 0
    else if (f.type === 'call') once(r.callFacts)
    else if (f.type === 'answer') once(r.answerFacts)
    else if (f.type === 'rating') (r.ratings[f.line] ??= {})[f.when] ??= { value: f.value, at }
    else if (f.type === 'ended') r.ended ??= f
  }
  for (const r of byId.values()) {
    r.kiteFacts.sort((a, b) => a.slot - b.slot)
    if (r.ended?.how === 'flown') r.length = r.need
    Object.assign(r, judge(r))
    r.completed = r.length >= r.need
    const lastKite = r.kiteFacts.find((k) => k.slot === r.need - 1)
    r.closedAt = lastKite ? when.get(lastKite).at : r.ended ? when.get(r.ended).at : null
    // The answer that lands a stamp is what earns the round, on its own day (F14).
    r.earnedBy = !r.earned ? null : [r.kiteFacts.find((k) => k.slot === r.earnedSlot), ...(KINDS[r.spec.kind].asks ? r.answerFacts : [])]
      .reduce((a, b) => (when.get(b).at > when.get(a).at ? b : a))
    r.stampAt = r.earned ? when.get(r.earnedBy).at : null
  }
  return { byId, strange }
}

// ── the career, in order ────────────────────────────────────────────────────

const emptyDay = (number) => ({
  number, date: isoOf(number),
  counted: 0, flights: 0, quickerUsed: 0, patternedMs: 0, begun: 0, explore: 0,
  dizzy: false, dailyBegun: null, runFrom: null, ownInRun: false,
})
const sixUsedOn = (day) => day.counted + Math.max(0, day.flights - LIMITS.FLIGHT_EXTRA)

// Why a quicker round may not begin now, apart from the switch (R45). last: the patterned
// round before it, whichever day that was in, so 04:00 does not let two run together.
function quickerBlock(day, last, now) {
  if (day.quickerUsed >= LIMITS.QUICKER_PER_DAY) return 'quickerTwo'
  return last?.quicker && now - (last.closedAt ?? now) < LIMITS.QUICKER_GAP_S * 1000 ? 'quickerGap' : null
}

function blankRows() {
  return Object.fromEntries([...ROW_KEYS, ...DAILY_KEYS].map((key) => {
    const { level, row, core } = partsOf(key)
    return [key, { key, level: level?.id ?? 'day', row, core, count: 0, earned: false, earnedAt: null, earnedDay: null, earnedDate: null, size: null, begun: 0, dry: 0 }]
  }))
}

// Where the fold stands. Rounds before `settled` are over and in the counts.
const start = () => ({
  days: createDays(), byDay: new Map(), markers: [],
  script: { F1: false, F2: false, F3: false, F4: false, F5: false, F6: false, F7: false, F8: false },
  nine: { offered: false, n: null, own: null, pass: null, passes: [] },
  picks: { calm: null, lively: null }, settings: {}, opened: new Set(),
  offered: {}, seen: {},                               // the day each was last offered, or shown
  rounds: [], voiced: [], heard: [],
  quickerOff: null, size: null, account: false, dizzyAt: null,
  first: null,                                         // the first session's round, for the size and the fact
  lone: null,                                          // its last kite, on its own: { day, at, kite }
  oddExplore: {},
  settled: 0, rows: blankRows(), hill: 0, explore: 0, endedDay: null, dailyCounted: new Set(), lastRow: null,
})
// A copy that can be written to. Days and rounds are shared until something touches them.
const copyOf = (w) => ({
  ...w, days: createDays(w.days.held), byDay: new Map(w.byDay), mine: new Set(),
  script: { ...w.script }, picks: { ...w.picks }, settings: { ...w.settings }, opened: new Set(w.opened), offered: { ...w.offered }, seen: { ...w.seen },
  nine: copyNine(w.nine), rounds: [...w.rounds], voiced: [...w.voiced], heard: [...w.heard], quickerOff: w.quickerOff && { ...w.quickerOff },
  oddExplore: { ...w.oddExplore }, dailyCounted: new Set(w.dailyCounted),
  rows: Object.fromEntries(Object.entries(w.rows).map(([key, row]) => [key, { ...row }])),
})
function copyNine(nine) {
  if (!nine.pass) return { ...nine, passes: [...nine.passes] }
  const pass = { ...nine.pass, opened: nine.pass.opened && { ...nine.pass.opened }, endedOn: { ...nine.pass.endedOn } }
  return { ...nine, pass, passes: [...nine.passes.slice(0, -1), pass] }
}
function dayIn(w, n) {
  if (!w.mine.has(n)) { w.byDay.set(n, w.byDay.has(n) ? { ...w.byDay.get(n) } : emptyDay(n)); w.mine.add(n) }
  return w.byDay.get(n)
}

// Tell w what happened, in order. dayOf: a fixed day for facts still ahead of the clock.
function fold(w, items, { byId, strange }, limits, dayOf = null) {
  const { nine, script } = w
  const asideQuicker = (n, why) => { for (const c of nine.pass?.cells ?? []) if (!c.state && isQuicker(c.cell)) settleCell(nine.pass, c.cell, 'aside', n, { why }) }
  // Once a round has all its kites.
  const complete = (r) => {
    if (r.done) return
    r.done = r.day !== undefined                       // a clock put right during a round can tell its end first
    if (!r.done) { r.early = true; return }
    if (r.spec.kind === 'own') {
      const finished = r.kites.filter((k) => k.ended === 'flown')
      r.pace = ownPace(r.kites)
      // F11: every finished kite counts by its whole length, a lift in the middle included.
      r.own = { finished: finished.length, median: median(finished.map(wholeOf)), why: null }
      if (r.own.finished < limits.OWN_MIN_KITES) r.own.why = 'few'
      else if (r.own.median < limits.OWN_MIN_MEDIAN_S * 1000) r.own.why = 'fast'
      // R52: the first six of a day, and only while the six counted rounds are not used.
      // Rounds under a wrong clock keep the date they had.
      const that = dayIn(w, r.day)
      const flown = r.odd ? w.oddExplore[r.date] ?? 0 : that.explore
      r.explores = !r.own.why && flown < limits.EXPLORE_PER_DAY && (r.odd || sixUsedOn(that) < limits.DAILY_SIX)
      if (r.explores && r.odd) w.oddExplore[r.date] = flown + 1
      else if (r.explores) that.explore++
      if (r.need === RULES.SLOTS_PER_ROUND) { script.F2 = true; w.first ??= r }
    }
    if (r.spec.kind === 'cell' && nine.pass) settleCell(nine.pass, r.spec.cell, 'flown', r.day, { round: r.id })
  }

  for (const { f, at, tz, odd } of items) {
    const r = f.round ? byId.get(f.round) ?? null : null
    const s = f.round && !r ? strange.get(f.round) ?? null : null
    const isBegun = r?.begun === f
    const planned = isDizzy(f) || (SAFETY.has(f.type) && (r ? r.patterned : !s?.own))
    const n = dayOf ?? (planned ? w.days.planned(at, tz) : isBegun ? w.days.begun(at, tz) : w.days.dayAt(at, tz))
    if (f.type !== 'rating') turnTo(w, n)
    const day = dayIn(w, n)
    // What cannot be read is read strictly (F10): a counted round, a quicker one, all its time.
    if (s && !s.own && f.type !== 'dizzy' && SAFETY.has(f.type)) {
      if (!s.told) { s.told = true; day.counted++; day.quickerUsed++ }
      day.patternedMs += breathedIn(f)
    }
    if (isDizzy(f)) {
      w.dizzyAt = Math.max(w.dizzyAt ?? 0, at)
      day.dizzy = true
      if (r?.day !== undefined) dayIn(w, r.day).dizzy = true
      asideQuicker(n, 'dizzy')
      if (r ? r.quicker : s) w.quickerOff ??= { day: n }
      if (r?.spec.kind === 'own' && !script.F2 && r.kites.some((k) => k.ended === 'flown')) { script.F2 = true; w.first ??= r }
      script.F6 = true                                 // R16: never offered after a dizzy press
      continue
    }
    switch (f.type) {
      case 'begun':
        if (!isBegun) break
        r.day = n
        r.date = odd ? dateOf(f.at, f.tz) : n
        w.rounds.push(r)
        day.begun++
        if (r.spec.kind === 'own') {
          day.ownInRun = true
          // F13: it opens a half only with three finished kites.
          if (r.nine?.opener && nine.pass && !isComplete(nine.pass) && paceOf(r.kites)) {
            nine.pass.opened = { half: leftIn(nine.pass, 'A').length ? 'A' : 'B', day: n, round: r.id }
            if (!nine.n) Object.assign(nine, paceOf(r.kites))
          }
        }
        if (r.patterned) {
          r.flights = r.spec.kind !== 'flight' ? 0 : r.length > RULES.SLOTS_PER_ROUND ? 2 : 1
          day.flights += r.flights
          if (!r.flights) day.counted++
          if (r.quicker) day.quickerUsed++
          day.patternedMs += r.patternedMs
        }
        if (r.spec.passages) {
          w.voiced.push(r)
          w.heard.push({
            passages: r.spec.passages.map((p, slot) => ({ ...p, tone: r.kiteFacts.find((k) => k.slot === slot)?.voice?.tone ?? p.tone })),
            used: r.length, asked: r.answerFacts.map((a) => a.question).filter(Boolean),
          })
        }
        if (DAILY_KEYS.includes(r.key)) day.dailyBegun ??= r.key
        if (r.spec.kind === 'cell' && nine.pass) beginCell(nine.pass, r.spec.cell, n)
        if (r.key === '1.even' || r.script === 'F4') script.F4 = true
        if (r.key === '1.slow' || r.script === 'F5') script.F5 = true
        if (r.spec.kind === 'guided') script.F6 = true
        if (r.early) complete(r)
        break
      case 'kite':
        if (!r) break
        // F8: a size taken down inside a round is the player's size from that moment.
        if (r.patterned && KINDS[r.spec.kind].sized && isKite(f.kite)) {
          if (f.kite.ended === 'size') w.size = SIZES[Math.min(SIZES.indexOf(f.kite.size) + 1, SIZES.length - 1)]
          else if (f.kite.size !== r.size) w.size = f.kite.size
        }
        if (f.slot === r.need - 1) complete(r)
        break
      case 'answer': if (r?.earnedBy === f) r.earnedOn = n; break
      case 'ended':
        if (r?.ended !== f) break
        if (f.how === 'flown') complete(r)
        if (f.how === 'quick' && nine.pass && r.spec.kind === 'cell') settleCell(nine.pass, r.spec.cell, 'aside', r.day ?? n, { why: 'quick', round: r.id })
        break
      case 'script':
        if (f.step in script) script[f.step] = true
        if (f.step === 'F7' && isKite(f.kite)) w.lone ??= { day: n, at, kite: f.kite }
        break
      case 'fly': day.runFrom = at; day.ownInRun = false; break
      case 'skip': day.ownInRun = true; break
      case 'size': if (SIZES.includes(f.size)) w.size = f.size; break
      case 'offer':
        if (f.level === 'nine') nine.offered = true
        else w.offered[f.level] = n
        break
      case 'open': w.opened.add(String(f.level)); break
      case 'pass':
        if (nine.pass && !isComplete(nine.pass)) break
        nine.first ??= Number.isInteger(f.list) ? ((f.list % 9) + 9) % 9 : 0
        nine.pass = startPass(nine.passes.length + 1, (nine.first + 4 * nine.passes.length) % 9, n)
        nine.passes.push(nine.pass)
        nine.offered = true
        if (w.quickerOff) asideQuicker(n, 'off')
        break
      case 'aside': if (nine.pass) settleCell(nine.pass, f.cell, 'aside', n, { why: 'player' }); break
      case 'pick': if (f.which in w.picks && (f.cell === null || CELLS.includes(f.cell))) w.picks[f.which] = f.cell; break
      case 'quickerOn': if (w.quickerOff && n > w.quickerOff.day) w.quickerOff = null; break
      case 'seen': w.seen[f.what] = n; break
      case 'setting': w.settings[f.name] = f.value; break
      case 'account': w.account = true; break
      default:
        // Written by a newer version. It may be a new way of saying that something is wrong.
        if (!TYPES.has(f.type) && f.safe !== true) day.dizzy = true
    }
  }
}

// R35: a half whose every cell left was blocked when its day ended is done, and they wait.
function turnTo(w, n) {
  const p = w.nine.pass
  if (!p || p.opened?.half !== 'A' || p.opened.day >= n) return
  const left = leftIn(p, 'A')
  if (!left.length || !left.every((c) => isQuicker(c.cell))) return
  const last = w.rounds.findLast((r) => r.patterned && r.day === p.opened.day)
  if (quickerBlock(dayIn(w, p.opened.day), last, last?.closedAt ?? 0)) defer(p, left.map((c) => c.cell), p.opened.day)
}

// Close the rounds up to `end` and put them in the counts. open: the last one may still be
// gone on with. Each is copied first: an earlier state may be holding it.
function settle(w, end, open = null) {
  for (let i = w.settled; i < end; i++) {
    const r = { ...w.rounds[i] }
    if (w.first === w.rounds[i]) w.first = r
    if (r.spec.passages) w.voiced[w.voiced.lastIndexOf(w.rounds[i])] = r
    w.rounds[i] = r
    r.over = r.id !== open
    if (r.over) {
      r.closedAt ??= r.lastAt
      r.endedBy = r.dizzy ? 'dizzy' : r.completed ? 'flown' : r.ended?.how ?? 'left'
    }
    count(w, r)
  }
  w.settled = end
}
const earn = (row, r, at, day, size) => Object.assign(row, { earned: true, earnedAt: at, earnedDay: day, earnedDate: isoOf(day), size, by: r.id })
function count(w, r) {
  const { rows } = w
  const row = rows[r.key]
  if (r.spec.kind === 'own') {
    if (r.explores) r.ordinal = ++w.explore
    const own = rows['1.own']
    own.begun++
    if (r.own) own.why = r.own.why
    if (r.own?.why === null && !own.earned) earn(own, r, r.closedAt, r.day, null)
    return
  }
  if (!row || !KINDS[r.spec.kind].earns || r.spec.kind === 'cell') return
  row.begun++
  // R22: rounds in a row on the ladder's row flown last, none of them earning it.
  if (r.over && row.level !== 'day') {
    if (w.lastRow && w.lastRow !== r.key) rows[w.lastRow].dry = 0
    w.lastRow = r.key
    row.dry = r.earned ? 0 : row.dry + 1
  }
  if (!r.earned) return
  // R57, F12: a day's daily round counts once, however many were begun.
  if (row.level === 'day') { if (w.dailyCounted.has(r.date)) return; w.dailyCounted.add(r.date) }
  r.earnedAt = r.stampAt
  r.earnedDay = r.earnedOn ?? r.day
  r.ordinal = ++row.count
  r.hillOrdinal = ++w.hill
  if (!row.earned) earn(row, r, r.earnedAt, r.earnedDay, r.kites[r.earnedSlot].size)
  if (r.key === 'heart.lastFlight') w.endedDay ??= r.earnedDay
}

function clockFor(times) {
  const spans = spansOf(times)
  return { from: spans[0][0], past: spans.at(-1)[1], spans }
}

// ── the state ───────────────────────────────────────────────────────────────

function finish(w, { ahead, gathered, latest, limits, now, tz, unread, guarded }) {
  const today = w.days.dayAt(Math.max(now, latest), tz)  // set back by less than a day: the clock is not followed
  const { held } = w.days
  // What was used under a wrong clock nobody has noted yet is today's.
  if (ahead.length) fold(w, ahead, gathered, limits, today)
  turnTo(w, today)
  const day = dayIn(w, today)

  // Records the store could not hand over (F10). Only what may belong to today matters now.
  for (const u of unread) {
    const f = u?.fact
    const at = Number.isFinite(f?.at) ? f.at : u?.seenAt
    if (!Number.isFinite(at) || (TYPES.has(f?.type) && !SAFETY.has(f.type)) || f?.safe === true) continue
    const isToday = at > now || dateOf(at, typeof f?.tz === 'string' ? f.tz : tz) >= today || (held.day === today && at >= held.since)
    if (isToday) day.dizzy = true
    if (!TYPES.has(f?.type) || isDizzy(f)) w.dizzyAt = Math.max(w.dizzyAt ?? 0, Math.min(at, now))
  }
  const minutesUsed = day.patternedMs >= limits.PATTERNED_S_PER_DAY * 1000

  // Rounds: which can still be gone on with (R11). Only the last one can.
  const r = w.rounds.at(-1)
  const waits = r && !r.completed && !r.ended && !r.dizzy && !(w.dizzyAt !== null && w.dizzyAt >= r.at) && !(r.patterned && (day.dizzy || minutesUsed || !guarded))
  const near = r && r.day === today && !r.ahead && now - r.lastAt <= limits.RESUME_WINDOW_S * 1000
  settle(w, w.rounds.length, waits && near ? r.id : null)
  const last = w.rounds.at(-1) ?? null
  const { rows, rounds, nine } = w
  rows['1.own'].count = w.explore

  // Levels.
  const { endedDay } = w
  const ended = endedDay !== null
  const levels = {}
  for (const l of LEVELS) {
    const left = l.core.map((row) => keyOf(l.id, row)).filter((key) => !rows[key].earned)
    const ready = l.after === null || (l.after === 'ending' ? ended && today > endedDay : levels[l.after].complete)
    const isOpen = ready && (l.after === null || l.after === 'ending' || w.opened.has(String(l.id)))
    levels[l.id] = { id: l.id, ready, open: isOpen, complete: isOpen && left.length === 0, left, place: l.place, who: l.who }
  }
  for (const row of Object.values(rows)) {
    row.rank = rankOf(row.count)
    if (row.level === 'day') continue
    row.needs = needsOf(row.key).filter((key) => !rows[key].earned)
    row.open = levels[row.level].open && row.needs.length === 0
  }

  // The board.
  const kind = dailyKind(today, endedDay)
  const planRows = (level) => ['even', 'longTail', 'tallTop', 'rightWing', 'leftWing', 'square'].filter((p) => rows[keyOf(level, p)].earned)
  const daily = { open: levels[2].complete, kind, key: `day.${kind}`, begun: day.dailyBegun !== null, earned: planRows(kind === 'heartDay' ? 'heart' : 2) }

  // The relay hut.
  const { settings } = w
  const waiting = w.voiced.findLast((x) => x.over && x.heldSlot !== null && !x.earned) ?? null
  const oneOf = (value, allowed) => (allowed.includes(value) ? value : allowed[0])
  const hut = {
    open: levels[4].open, voice: oneOf(settings.voice, [null, 'a', 'b']), dial: oneOf(settings.dial, ['fair', 'all']),
    captions: oneOf(settings.captions, ['off', 'with', 'instead']), heard: w.heard, waiting: waiting?.id ?? null,
  }

  // Now.
  const { script } = w
  const used = sixUsedOn(day)
  const patterned = rounds.findLast((x) => x.patterned) ?? null
  const restMs = limits.REST_S * 1000
  const resting = w.dizzyAt === null ? 0 : Math.min(restMs, Math.max(0, w.dizzyAt + restMs - now))
  return {
    now, tz, latest, limits, guarded, account: w.account, settings, rounds, rows, levels, daily, hut, picks: w.picks,
    quickerOff: w.quickerOff ? { ...w.quickerOff, clearable: today > w.quickerOff.day } : null,
    career: careerOf({ met: script.F3, levels, rows, ended, today, endedDay }),
    script: { ...script, done: ['F4', 'F5', 'F6', 'F7', 'F8'].every((s) => script[s]), next: Object.keys(script).find((s) => !script[s]) ?? null },
    met: script.F3,
    size: w.size ?? preselectSize(w.first?.kites ?? []).size,
    first: w.first,
    lone: w.lone,
    open: last && !last.over ? last : null,
    ended, endedDay,
    offered: w.offered, seen: w.seen,
    explore: { count: w.explore, rank: rankOf(w.explore) },
    hill: { count: w.hill, rank: rankOf(w.hill) },
    nine: { ...nine, open: levels[2].complete, complete: !!nine.pass && isComplete(nine.pass) },
    day: {
      ...day, lastPatterned: patterned, held,
      sixUsed: used, sixLeft: Math.max(0, limits.DAILY_SIX - used),
      minutesUsed,
      ended: limits.ENDING_CLOSES_DAY && endedDay === today,
      quickerBlock: w.quickerOff ? 'quickerOff' : quickerBlock(day, patterned, now),
    },
    strip: Array.from({ length: 7 }, (_, i) => today - 6 + i).map((n) => ({ day: n, date: isoOf(n), flown: !!w.byDay.get(n)?.begun })),
    days: w.byDay,
    // S3: nothing breathes until then. S10: twenty seconds after any round, own rounds too.
    restUntil: resting ? now + resting : 0,
    breakUntil: last?.over && last.closedAt <= now ? last.closedAt + limits.BREAK_S * 1000 : 0,
    // Not null: write fact.clock(stamp(), state.clock) once, before anything else (F2).
    clock: ahead.length ? clockFor(ahead.map((i) => i.f.at)) : null,
  }
}

// ── keeping most of it ──────────────────────────────────────────────────────

const KEEP = 3                                         // careers kept at once: the game's, and a tool's or two
const LOOSE_MOST = 2000                                // facts of a checkpoint that need not come first in the list
const LONG_TAIL = 200
const kept = []

// A checkpoint: w, folded over some of the facts, and how to know them again.
//   list    the facts it holds that come first in the list it was given, in that order
//   loose   the others it holds: written ahead under a wrong clock, dropped, or out of order
//   ids, refs   every fact's id, and every round any of them names
//   last    its last fact written under a sound clock
//   until, since   the times between which its markers mean what they meant
const blank = (key) => ({ key, w: { ...start(), mine: new Set() }, list: [], loose: new Set(), ids: new Set(), refs: new Set(), last: null, until: Infinity, since: -Infinity })

const holdsStill = (c, now) => now < c.until && now >= c.since && (!c.last || c.last.at <= now + WRONG)

// The facts after this checkpoint, or null when it cannot be taken up from here.
function after(c, facts, now) {
  if (facts.length < c.list.length || !holdsStill(c, now)) return null
  for (let i = 0; i < c.list.length; i++) if (facts[i] !== c.list[i]) return null
  const rest = []
  let found = 0
  for (let i = c.list.length; i < facts.length; i++) {
    const f = facts[i]
    if (c.loose.has(f)) { found++; continue }
    if (!isFact(f)) continue
    if (c.ids.has(f.id) || (f.round && c.refs.has(f.round))) return null
    if (c.last && f.at <= now + WRONG && byTime(f, c.last) <= 0) return null
    rest.push(f)
  }
  return found === c.loose.size ? rest : null
}

// How many of these can be folded for good: up to the last round, but never leaving behind a
// fact whose round began before the cut. When that would leave a long tail, the cut goes
// after such a fact instead, and may take in the last round.
function cutOf(items, ahead) {
  const firstOf = new Map()
  let target = 0
  items.forEach(({ f }, i) => {
    if (!f.round) return
    if (!firstOf.has(f.round)) firstOf.set(f.round, i)
    if (f.type === 'begun') target = firstOf.get(f.round)
  })
  if (!firstOf.size) return items.length
  // From the end back: is every round named from here on also first named from here on?
  let least = Math.min(items.length, ...ahead.map(({ f }) => firstOf.get(f.round) ?? items.length))
  let below = 0
  let above = items.length
  for (let i = items.length; i >= 0; i--) {
    if (i < items.length && items[i].f.round) least = Math.min(least, firstOf.get(items[i].f.round))
    if (least < i || items[i - 1]?.odd) continue   // facts told at a marker go in with it
    if (i >= target) above = i
    else { below = i; break }
    if (i === target) { below = i; break }
  }
  return items.length - below > LONG_TAIL ? above : below
}

// c, taken forward over the first `n` items. It becomes the new checkpoint in place of c.
function advance(c, { items, markers }, n, facts, dropped, limits, now) {
  const moved = items.slice(0, n)
  const w = copyOf(c.w)
  w.markers = markers.filter((m) => c.w.markers.includes(m) || moved.some((i) => i.f === m.f))
  fold(w, moved, gather(moved), limits)
  settle(w, Math.max(w.settled, w.rounds.length - 1))
  const loose = new Set([...c.loose, ...dropped])
  for (const { f } of moved) {
    loose.add(f)
    c.ids.add(f.id)
    if (f.round) c.refs.add(f.round)
  }
  // Facts that were dropped for good can go in anywhere; they say nothing.
  const { list } = c
  let i = list.length
  for (; i < facts.length && (loose.has(facts[i]) || !isFact(facts[i])); i++) { loose.delete(facts[i]); list.push(facts[i]) }
  const past = moved.map(({ f }) => endOf(f)).filter(Number.isFinite)
  return {
    ...c, w, loose, list,
    last: moved.findLast((x) => !x.odd)?.f ?? c.last,
    until: Math.min(c.until, ...past.filter((p) => now < p)), since: Math.max(c.since, ...past.filter((p) => now >= p)),
  }
}

// unread: records the store holds and could not hand over, [{ fact | null, seenAt }].
// guarded: false while this device could not keep even a dizzy press. Nothing with a plan or a
// rule begins then. It is not a fact, so it goes as soon as saving works.
export function derive(facts, options) {
  return work(facts, options, kept)
}
// The same with nothing kept: the reference.
export const deriveAfresh = (facts, options) => work(facts, options, null)

function work(facts, { now, tz, config = {}, unread = [], guarded = true }, store) {
  const limits = { ...LIMITS, ...config }
  const key = JSON.stringify(config)
  let c = null
  let told = null
  for (const x of store ?? []) {
    if (x.key !== key) continue
    const rest = after(x, facts, now)
    if (!rest) continue
    const ids = new Set()
    const sorted = rest.sort(byTime).filter((f) => !ids.has(f.id) && ids.add(f.id))
    told = sorted.length === rest.length ? inOrder(sorted, now, x.w) : null
    if (told) { c = x; break }
  }
  const dropped = []                                   // the same id again: it says nothing
  if (c) store.splice(store.indexOf(c), 1)             // it is about to be taken forward, or put back
  if (!c) {
    c = blank(key)
    const ids = new Set()
    told = inOrder(facts.filter(isFact).sort(byTime).filter((f) => (ids.has(f.id) ? (dropped.push(f), false) : ids.add(f.id))), now, c.w)
  }
  let { items } = told
  if (store) {
    const n = cutOf(items, told.ahead)
    if (n > 0) c = advance(c, told, n, facts, dropped, limits, now)
    items = items.slice(n)
    if (c.loose.size <= LOOSE_MOST) store.unshift(c)
    store.length = Math.min(store.length, KEEP)
  }
  const w = copyOf(c.w)
  w.markers = told.markers
  const gathered = gather(told.ahead.length ? [...items, ...told.ahead] : items)
  fold(w, items, gathered, limits)
  const latest = items.findLast((i) => !i.odd)?.f.at ?? c.last?.at ?? 0
  return finish(w, { ahead: told.ahead, gathered, latest, limits, now, tz, unread, guarded: guarded === true })
}

export const breakLeft = (state, now = state.now) => Math.max(0, state.breakUntil - now)
// When the next day opens: { at, hour }.
export const nextDay = (state) => nextDayAt({ day: state.day.number, zone: state.day.held.zone, guard: state.day.held.guard, now: state.now, tz: state.tz })
export const restLeft = (state, now = state.now) => Math.max(0, state.restUntil - now)

function careerOf({ met, levels, rows, ended, today, endedDay }) {
  if (levels[5].complete) return 'relayed'
  if (levels[5].open) return 'level5'
  if (ended) return today > endedDay ? 'level4' : 'ended'
  if (levels.heart.open) return CORE_PLANS.every((p) => rows[keyOf('heart', p)].earned) ? 'lastflight' : 'byheart'
  if (levels[3].open) return 'level3'
  if (levels[2].open) return 'level2'
  return met ? 'met' : 'new'
}

// What the kite-maker can truly say about the first round (draft 8 §6a), or null when fewer
// than three kites can be read. longest is null when no part was clearly longest.
export function saidOf(round) {
  const kites = (round?.kites ?? []).filter((k) => k.ended === 'flown')
  const pace = ownPace(kites)
  if (pace.kites < RULES.size.minKites) return null
  const middle = Object.fromEntries(PARTS.map((p) => [p, median(kites.map((k) => k[p]))]))
  const [first, second] = PARTS.map((p) => middle[p]).sort((a, b) => b - a)
  const near = (k) => PARTS.every((p) => Math.abs(k[p] - middle[p]) <= Math.max(RULES.tol.floor, RULES.tol.share * middle[p]))
  return { whole: pace.medianWhole, longest: first - second >= 200 ? PARTS.find((p) => middle[p] === first) : null, alike: kites.every(near) }
}
