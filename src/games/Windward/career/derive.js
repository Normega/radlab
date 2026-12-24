// Facts in, state out. Everything a screen shows, a cap decides or a door opens on is worked
// out here, each time, from what was stored (R52, R78). The facts are read in one order, by
// time and then id, so the order they arrived in changes nothing.

import { RULES, KINDS, judgeRound, callsOf, slotsOf, slotMarks, isPatterned, ownPace, preselectSize, median, PARTS } from '../core/index.js'
import { LIMITS, rankOf } from './limits.js'
import { createDays, isoOf } from './days.js'
import { LEVELS, ROW_KEYS, DAILY_KEYS, CORE_PLANS, keyOf, needsOf, partsOf } from './levels.js'
import { startPass, beginCell, settleCell, defer, isComplete, leftIn, isQuicker, paceOf } from './nine.js'
import { dailyKind } from './wind.js'

const inOrder = (a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

// A round is judged again only when it has something new: its facts never change.
const judged = new WeakMap()
function judge(r) {
  const parts = [...r.kiteFacts, ...r.callFacts, ...r.answerFacts, ...(r.ended?.followed ? [r.ended] : [])]
  const known = judged.get(r.begun)
  if (known && known.parts.length === parts.length && known.parts.every((p, i) => p === parts[i])) return known.value
  const calls = Object.fromEntries(r.callFacts.map((f) => [f.slot, f.value]))
  const answers = Object.fromEntries(r.answerFacts.map((f) => [f.slot, { right: f.right, choice: f.choice }]))
  const told = r.kiteFacts.map((f) => ({
    ...f.kite, ...(calls[f.slot] && { call: calls[f.slot] }),
    ...(r.ended?.followed?.includes(f.slot) && { flags: { ...f.kite.flags, followed: 1 } }),
  }))
  const { kites, marks, earned, earnedSlot, heldSlot } = judgeRound(r.spec, told, answers)
  const value = { kites, marks, earned, earnedSlot, heldSlot, answers, slots: slotMarks(r.spec, kites), calls: callsOf(r.spec, kites) }
  judged.set(r.begun, { parts, value })
  return value
}

const emptyDay = (number) => ({
  number, date: isoOf(number),
  counted: 0, flights: 0, quickerUsed: 0, patternedMs: 0, begun: 0, explore: 0,
  lastPatterned: null, dizzy: false, dailyBegun: null, runFrom: null, ownInRun: false,
})
const flightsPast = (day) => Math.max(0, day.flights - LIMITS.FLIGHT_EXTRA)
export const sixUsedOn = (day) => day.counted + flightsPast(day)

// Why a quicker round may not begin now, apart from the switch (R45). last: the patterned
// round before it, whichever day that was in, so 04:00 does not let two run together.
function quickerBlock(day, last, now) {
  if (day.quickerUsed >= LIMITS.QUICKER_PER_DAY) return 'quickerTwo'
  return last?.quicker && now - (last.closedAt ?? now) < LIMITS.QUICKER_GAP_S * 1000 ? 'quickerGap' : null
}

export function derive(facts, { now, tz, config = {} }) {
  const limits = { ...LIMITS, ...config }
  const seenIds = new Set()
  const list = [...facts].sort(inOrder).filter((f) => !seenIds.has(f.id) && seenIds.add(f.id))
  const latest = list.at(-1)?.at ?? 0
  // A clock set back does not turn the day back (R12).
  const clock = Math.max(now, latest)

  const days = createDays()
  const byDay = new Map()
  const dayFor = (n) => { if (!byDay.has(n)) byDay.set(n, emptyDay(n)); return byDay.get(n) }
  const byId = new Map()
  const rounds = []
  const script = { F1: false, F2: false, F3: false, F4: false, F5: false, F6: false, F7: false, F8: false }
  const nine = { offered: false, n: null, pass: null, passes: [] }
  const picks = { calm: null, lively: null }
  const settings = {}
  const opened = new Set()
  const offered = {}                                   // level -> the day it was last offered
  const seen = {}                                      // what -> the day it was last shown
  let quickerOff = null                                // { day } since when
  let size = null
  let account = false
  let ownFirst = null                                  // the first session's round, for the size and the fact

  // Kites, calls and answers can arrive before the begin they belong to only if clocks
  // disagree. Then the begin's place in the order is what counts.
  for (const f of list) {
    if (f.type !== 'begun' || byId.has(f.round) || !KINDS[f.spec?.kind]) continue
    byId.set(f.round, {
      id: f.round, begun: f, key: f.key, spec: f.spec, size: f.size, at: f.at, tz: f.tz, script: f.script ?? null, which: f.which ?? null,
      nine: f.nine ?? null, quicker: !!f.spec.cell && isQuicker(f.spec.cell), patterned: isPatterned(f.spec),
      kiteFacts: [], callFacts: [], answerFacts: [], ratings: {}, ended: null, dizzy: false, closedAt: null, lastAt: f.at, need: slotsOf(f.spec),
    })
  }
  for (const f of list) {
    const r = f.round && byId.get(f.round)
    if (!r) continue
    r.lastAt = Math.max(r.lastAt, f.type === 'begun' ? 0 : f.at)
    if (f.type === 'kite' && !r.kiteFacts.some((k) => k.slot === f.slot)) r.kiteFacts.push(f)
    else if (f.type === 'call' && !r.callFacts.some((k) => k.slot === f.slot)) r.callFacts.push(f)
    else if (f.type === 'answer' && !r.answerFacts.some((k) => k.slot === f.slot)) r.answerFacts.push(f)
    else if (f.type === 'rating') (r.ratings[f.line] ??= {})[f.when] ??= { value: f.value, at: f.at }
    else if (f.type === 'ended') r.ended ??= f
    if (f.type === 'dizzy' || (f.type === 'ended' && f.how === 'dizzy')) r.dizzy = true
  }
  for (const r of byId.values()) {
    r.kiteFacts.sort((a, b) => a.slot - b.slot)
    const gap = r.kiteFacts.findIndex((k, i) => k.slot !== i)     // a kite still on its way from another device
    if (gap >= 0) r.kiteFacts.length = gap
    r.kiteFacts.length = Math.min(r.kiteFacts.length, r.need)
    Object.assign(r, judge(r))
    r.completed = r.kites.length >= r.need
    r.patternedMs = r.patterned ? r.kites.reduce((sum, k) => sum + k.ms, 0) : 0
    r.closedAt = r.completed ? r.kiteFacts.at(-1).at : r.ended?.at ?? null
    // The answer that lands a stamp is what earns the round (LE9).
    r.earnedAt = !r.earned ? null : Math.max(r.kiteFacts[r.earnedSlot].at, ...(KINDS[r.spec.kind].asks ? r.answerFacts.map((a) => a.at) : []))
  }

  const dizzyOn = (n) => {
    dayFor(n).dizzy = true
    if (nine.pass) for (const c of nine.pass.cells) if (!c.state && isQuicker(c.cell)) settleCell(nine.pass, c.cell, 'aside', n, { why: 'dizzy' })
  }
  // R35: a half whose every cell left was blocked when its day ended is done, and they wait.
  const turnTo = (n) => {
    const p = nine.pass
    if (!p || p.opened?.half !== 'A' || p.opened.day >= n) return
    const left = leftIn(p, 'A')
    const then = dayFor(p.opened.day)
    if (left.length && left.every((c) => isQuicker(c.cell)) && quickerBlock(then, then.lastPatterned, then.lastPatterned?.closedAt ?? 0)) defer(p, left.map((c) => c.cell), p.opened.day)
  }

  const kitesSeen = new Map()
  for (const f of list) {
    const r = f.round ? byId.get(f.round) : null
    if (f.type === 'begun') {
      if (r?.begun !== f) continue
      const n = days.begun(f.at, f.tz)
      turnTo(n)
      const day = dayFor(n)
      r.day = n
      rounds.push(r)
      day.begun++
      if (r.spec.kind === 'own') {
        day.ownInRun = true
        if (r.nine?.opener && nine.pass && !isComplete(nine.pass)) {
          nine.pass.opened = { half: leftIn(nine.pass, 'A').length ? 'A' : 'B', day: n, round: r.id }
          nine.opener ??= r
        }
      }
      if (r.patterned) {
        if (r.spec.kind === 'flight') day.flights += r.kites.length > RULES.SLOTS_PER_ROUND ? 2 : 1
        else day.counted++
        if (r.quicker) day.quickerUsed++
        day.patternedMs += r.patternedMs
        day.lastPatterned = r
      }
      if (DAILY_KEYS.includes(r.key)) day.dailyBegun ??= r.key
      if (r.spec.kind === 'cell' && nine.pass) beginCell(nine.pass, r.spec.cell, n)
      if (r.key === '1.even' || r.script === 'F4') script.F4 = true
      if (r.key === '1.slow' || r.script === 'F5') script.F5 = true
      if (r.spec.kind === 'guided') script.F6 = true
      continue
    }
    const here = days.dayAt(f.at, f.tz)
    if (f.type !== 'rating') turnTo(here)
    const day = dayFor(here)
    switch (f.type) {
      case 'kite': {
        if (!r || !r.kiteFacts.includes(f)) break
        const n = (kitesSeen.get(r.id) ?? 0) + 1
        kitesSeen.set(r.id, n)
        if (n < r.need) break
        if (r.spec.kind === 'own') {
          const that = dayFor(r.day)
          r.pace = ownPace(r.kites)
          r.ordinary = (r.pace.medianWhole ?? 0) >= limits.OWN_MIN_MEDIAN_S * 1000
          // R52: the first six of a day, and only while the six counted rounds are not used.
          r.explores = r.ordinary && that.explore < limits.EXPLORE_PER_DAY && sixUsedOn(that) < limits.DAILY_SIX
          if (r.explores) that.explore++
          if (r.need === RULES.SLOTS_PER_ROUND) { script.F2 = true; ownFirst ??= r }
        }
        if (r.spec.kind === 'cell' && nine.pass) settleCell(nine.pass, r.spec.cell, 'flown', r.day, { round: r.id })
        break
      }
      case 'ended':
        if (!r || r.ended !== f) break
        if (f.how === 'quick' && nine.pass && r.spec.kind === 'cell') settleCell(nine.pass, r.spec.cell, 'aside', r.day, { why: 'quick', round: r.id })
        if (f.how !== 'dizzy') break
        // falls through: a round ended by dizzy
      case 'dizzy':
        dizzyOn(here)
        if (r) dizzyOn(r.day)
        if (r?.quicker) quickerOff ??= { day: here }
        if (r?.spec.kind === 'own' && !script.F2 && r.kites.some((k) => k.ended === 'flown')) { script.F2 = true; ownFirst ??= r }
        script.F6 = true                               // R16: never offered after a dizzy press
        break
      case 'script': if (f.step in script) script[f.step] = true; break
      case 'fly': day.runFrom = f.at; day.ownInRun = false; break
      case 'skip': day.ownInRun = true; break
      case 'size': size = f.size; break
      case 'offer':
        if (f.level === 'nine') nine.offered = true
        else offered[f.level] = here
        break
      case 'open': opened.add(String(f.level)); break
      case 'pass':
        if (nine.pass && !isComplete(nine.pass)) break
        nine.first ??= ((f.list ?? 0) % 9 + 9) % 9
        nine.pass = startPass(nine.passes.length + 1, (nine.first + 4 * nine.passes.length) % 9, here)
        nine.passes.push(nine.pass)
        nine.offered = true
        if (quickerOff) for (const c of nine.pass.cells) if (isQuicker(c.cell)) settleCell(nine.pass, c.cell, 'aside', here, { why: 'off' })
        break
      case 'aside': if (nine.pass) settleCell(nine.pass, f.cell, 'aside', here, { why: 'player' }); break
      case 'pick': picks[f.which] = f.cell ?? null; break
      case 'quickerOn': if (quickerOff && here > quickerOff.day) quickerOff = null; break
      case 'seen': seen[f.what] = here; break
      case 'setting': settings[f.name] = f.value; break
      case 'account': account = true; break
      default:
    }
  }

  const today = days.dayAt(clock, tz)
  turnTo(today)
  const day = dayFor(today)
  if (nine.opener) nine.n = paceOf(nine.opener.kites, preselectSize(ownFirst?.kites ?? []).c0)

  // ── rounds: which are over, and which can still be gone on with (R11) ──
  let open = null
  rounds.forEach((r, i) => {
    const waits = !r.completed && !r.ended && !r.dizzy && !(r.patterned && (day.dizzy || day.patternedMs >= limits.PATTERNED_S_PER_DAY * 1000))
    const near = i === rounds.length - 1 && r.day === today && now - r.lastAt <= limits.RESUME_WINDOW_S * 1000
    if (waits && near) open = r
    r.over = !(waits && near)
    if (r.over) {
      r.closedAt ??= r.lastAt
      r.endedBy = r.dizzy ? 'dizzy' : r.completed ? 'flown' : r.ended?.how ?? 'left'
    }
  })

  // ── rows: counts and ranks ──
  const rows = {}
  for (const key of [...ROW_KEYS, ...DAILY_KEYS]) {
    const { level, row, core } = partsOf(key)
    rows[key] = { key, level: level?.id ?? 'day', row, core, count: 0, earned: false, earnedAt: null, earnedDay: null, size: null, begun: 0, dry: 0 }
  }
  const ladder = []                                    // rounds on the ladder's rows, for R22
  let hillCount = 0
  let exploreCount = 0
  let endedDay = null
  for (const r of rounds) {
    const row = rows[r.key]
    if (r.spec.kind === 'own') {
      if (r.explores) { exploreCount++; r.ordinal = exploreCount }
      const own = rows['1.own']
      own.begun++
      if (r.completed && r.ordinary && !own.earned) Object.assign(own, { earned: true, earnedAt: r.closedAt, earnedDay: r.day, size: null, by: r.id })
      continue
    }
    if (!row || !KINDS[r.spec.kind].earns || r.spec.kind === 'cell') continue
    row.begun++
    if (r.over && row.level !== 'day') ladder.push(r)
    if (!r.earned) continue
    row.count++
    hillCount++
    r.ordinal = row.count
    r.hillOrdinal = hillCount
    if (!row.earned) Object.assign(row, { earned: true, earnedAt: r.earnedAt, earnedDay: r.day, earnedDate: isoOf(r.day), size: r.kites[r.earnedSlot].size, by: r.id })
    if (r.key === 'heart.lastFlight') endedDay ??= r.day
  }
  rows['1.own'].count = exploreCount
  rows['1.own'].earnedDate = rows['1.own'].earnedDay === null ? null : isoOf(rows['1.own'].earnedDay)
  // Rounds in a row on the row flown last, none of them earning it.
  const lastKey = ladder.at(-1)?.key
  for (let i = ladder.length - 1; i >= 0 && ladder[i].key === lastKey && !ladder[i].earned; i--) rows[lastKey].dry++

  // ── levels ──
  const ended = endedDay !== null
  const levels = {}
  for (const l of LEVELS) {
    const left = l.core.map((row) => keyOf(l.id, row)).filter((key) => !rows[key].earned)
    const ready = l.after === null || (l.after === 'ending' ? ended && today > endedDay : levels[l.after].complete)
    const isOpen = ready && (l.after === null || l.after === 'ending' || opened.has(String(l.id)))
    levels[l.id] = { id: l.id, ready, open: isOpen, complete: isOpen && left.length === 0, left, place: l.place, who: l.who }
  }
  for (const row of Object.values(rows)) {
    if (row.level === 'day') continue
    row.needs = needsOf(row.key).filter((key) => !rows[key].earned)
    row.open = levels[row.level].open && row.needs.length === 0
    row.rank = rankOf(row.count)
  }
  for (const key of DAILY_KEYS) rows[key].rank = rankOf(rows[key].count)

  // ── the board ──
  const kind = dailyKind(today, endedDay)
  const planRows = (level) => ['even', 'longTail', 'tallTop', 'rightWing', 'leftWing', 'square'].filter((p) => rows[keyOf(level, p)].earned)
  const daily = { open: levels[2].complete, kind, key: `day.${kind}`, begun: day.dailyBegun !== null, earned: planRows(kind === 'heartDay' ? 'heart' : 2) }

  // ── the relay hut ──
  const voiced = rounds.filter((r) => r.spec.passages)
  const heard = voiced.map((r) => ({
    passages: r.spec.passages.map((p, slot) => ({ ...p, tone: r.kiteFacts[slot]?.voice?.tone ?? p.tone })),
    used: r.kites.length,
    asked: r.answerFacts.map((a) => a.question).filter(Boolean),
  }))
  const waiting = voiced.findLast((r) => r.over && r.heldSlot !== null && !r.earned) ?? null
  const hut = {
    open: levels[4].open, voice: settings.voice ?? null, dial: settings.dial ?? 'fair', captions: settings.captions ?? 'off', heard, waiting: waiting?.id ?? null,
  }

  // ── the first session ──
  const scriptDone = ['F4', 'F5', 'F6', 'F7'].every((s) => script[s])
  const used = sixUsedOn(day)
  const last = rounds.findLast((r) => r.patterned) ?? null
  const state = {
    now, tz, latest, limits, account, settings, rounds, rows, levels, daily, hut, picks, quickerOff: quickerOff ? { ...quickerOff, clearable: today > quickerOff.day } : null,
    career: careerOf({ met: script.F3, levels, rows, ended, today, endedDay }),
    script: { ...script, done: scriptDone && script.F8, next: Object.keys(script).find((s) => !script[s]) ?? null },
    met: script.F3,
    size: size ?? preselectSize(ownFirst?.kites ?? []).size,
    first: ownFirst,
    open,
    ended, endedDay,
    offered, seen,
    explore: { count: exploreCount, rank: rankOf(exploreCount) },
    hill: { count: hillCount, rank: rankOf(hillCount) },
    nine: { ...nine, open: levels[2].complete, complete: !!nine.pass && isComplete(nine.pass) },
    day: {
      ...day,
      sixUsed: used, sixLeft: Math.max(0, limits.DAILY_SIX - used),
      minutesUsed: day.patternedMs >= limits.PATTERNED_S_PER_DAY * 1000,
      ended: limits.ENDING_CLOSES_DAY && endedDay === today,
      quickerBlock: quickerOff ? 'quickerOff' : quickerBlock(day, last, now),
    },
    strip: Array.from({ length: 7 }, (_, i) => today - 6 + i).map((n) => ({ day: n, date: isoOf(n), flown: !!byDay.get(n)?.begun })),
    days: byDay,
  }
  // The break runs from the last kite of the last patterned round, or from its early end (R50).
  state.breakUntil = last?.over && last.closedAt <= now ? last.closedAt + limits.BREAK_S * 1000 : 0
  return state
}

export const breakLeft = (state, now = state.now) => Math.max(0, state.breakUntil - now)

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
