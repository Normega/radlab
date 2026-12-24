// What each screen draws, worked out from the state. Plain data, no sentences.

import { RULES, SIZES, planOf, wholeOf, answersOf, typicalOf, numbersOf } from '../core/index.js'
import { logBook as episodes } from '../listen/index.js'
import { RANKS, rankOf } from './limits.js'
import { LEVELS, levelOf, keyOf, partsOf } from './levels.js'
import { CELLS, cellOf, cellPlan, paceSaid, isComplete } from './nine.js'
import { hourOf, isoOf, partOfDay } from './days.js'
import { restLeft } from './derive.js'
import { nextStep, mayBegin, flightFor, roundFor, readyFor } from './next.js'

const EVERY_ROW = ['even', 'longTail', 'tallTop', 'rightWing', 'leftWing', 'square']

// ── home (R54) ──────────────────────────────────────────────────────────────

export function homeView(state) {
  const { levels, day, daily, nine } = state
  const flight = (which) => {
    const step = flightFor(state, which)
    if (!step) return []
    return [{ id: which, cell: state.picks[which], flies: step.spec.cell, said: step.said, swap: step.swap, blocked: mayBegin(state, step), choices: step.choices }]
  }
  return {
    open: state.met,
    buttons: [{ id: 'fly', next: nextStep(state) }, ...flight('calm'), ...flight('lively')],
    sixLeft: day.ended || day.dizzy || day.minutesUsed || !state.guarded ? 0 : day.sixLeft,
    resting: restLeft(state),                          // ms
    closed: day.dizzy ? 'dizzy' : !state.guarded ? 'unguarded' : day.minutesUsed ? 'minutes' : day.ended ? 'ended' : day.sixLeft < 1 ? 'six' : null,
    board: { open: daily.open, begun: daily.begun, ...(daily.open && boardOf(state)) },
    chart: { open: nine.open },
    hill: { count: state.hill.count, rank: state.hill.rank.id },
    mast: state.ended && !levels[4].open,
    relay: levels[4].open,
    strip: state.strip,
  }
}
function boardOf(state) {
  const step = roundFor(state, state.daily.key)
  return { kind: state.daily.kind, key: state.daily.key, plans: step.spec.plans ?? [step.spec.row], blocked: mayBegin(state, step), rank: state.rows[state.daily.key].rank, count: state.rows[state.daily.key].count }
}

// ── the levels and a level's list (R66 to R70) ──────────────────────────────

export const levelsView = (state) => [...LEVELS].map((l) => {
  const { open, complete, left, ready } = state.levels[l.id]
  return { id: l.id, place: l.place, who: l.who, state: complete ? 'complete' : open ? 'open' : 'locked', ready, left: left.map((k) => partsOf(k).row) }
})

const shownAs = (row) => (row.earned ? (row.count >= 2 ? 'count' : 'stamp') : 'notYet')

function rowView(state, row, next) {
  const { level } = partsOf(row.key)
  const own = row.key === '1.own'
  const planned = level.kind !== 'rule' && EVERY_ROW.includes(row.row)
  return {
    key: row.key, row: row.row, core: row.core,
    state: row.earned ? 'earned' : row.open ? 'open' : 'locked',
    needs: row.needs.map((k) => partsOf(k).row),
    count: row.count, shown: shownAs(row),
    earnedAt: row.earnedAt, earnedDate: row.earnedDate ?? null, size: row.size,
    rank: row.count >= 2 ? row.rank.id : null,
    nextRank: row.count >= 2 ? row.rank.next : null,
    next: row.key === next,
    dry: row.dry, tired: row.dry >= state.limits.TIRED_ROW_AFTER,
    sizes: own ? [] : SIZES.map((size) => ({
      size, yours: size === state.size,
      plan: planned ? planOf(row.row, size) : null,
      ms: planned ? wholeOf(planOf(row.row, size)) : row.key === '1.slow' ? RULES.slowWhole[size] : null,
    })),
    blocked: mayBegin(state, own ? { kind: 'own' } : { key: row.key, spec: { kind: level.kind } }),
  }
}

export function listView(state, id) {
  const level = levelOf(id)
  if (!level) throw new Error(`windward: no level ${id}`)
  const step = nextStep(state)
  const next = step.type === 'round' && !step.nine ? step.key : null
  const { open, complete, left } = state.levels[level.id]
  return {
    level: level.id, place: level.place, who: level.who, open, complete, size: state.size,
    rows: level.rows.map((row) => rowView(state, state.rows[keyOf(level.id, row)], next)),
    left: left.map((k) => partsOf(k).row),
    opens: readyFor(state),
    question: level.id === 5 ? state.hut.waiting : null,
  }
}

// ── the wind chart (R64) ────────────────────────────────────────────────────

const LINES = ['calm', 'energy']

function pairsOf(round) {
  const pairs = LINES.flatMap((line) => {
    const { before, after } = round.ratings[line] ?? {}
    return typeof before?.value === 'number' && typeof after?.value === 'number' ? [{ line, before: before.value, after: after.value }] : []
  })
  if (!pairs.length) return []
  const hour = hourOf(round.at, round.tz)
  return [{
    round: round.id, date: isoOf(round.day), hour, part: partOfDay(hour),
    source: round.nine ? 'pass' : 'flight', pass: round.nine?.pass ?? null, rounds: round.kites.length > RULES.SLOTS_PER_ROUND ? 2 : 1, pairs,
  }]
}

export function chartView(state) {
  const { nine, picks, rounds } = state
  const { pass } = nine
  const flown = rounds.filter((r) => r.spec.cell)
  const cells = CELLS.map((cell) => {
    const mine = flown.filter((r) => r.spec.cell === cell)
    const now = pass?.cells.find((c) => c.cell === cell)
    const everFlown = nine.passes.some((p) => p.cells.some((c) => c.cell === cell && c.state === 'flown'))
    const marks = mine.flatMap(pairsOf)
    return {
      cell, ...cellOf(cell), plan: nine.n ? cellPlan(cell, nine.n) : null, said: nine.n ? paceSaid(cell, nine) : null,
      state: mine.some((r) => r.spec.kind === 'cell' && r.earned) ? 'earned' : everFlown ? 'flown' : now?.state === 'aside' ? 'aside' : 'notFlown',
      marks, rated: marks.length, calm: picks.calm === cell, lively: picks.lively === cell,
    }
  })
  const done = pass && isComplete(pass)
  return {
    open: nine.open, n: nine.n, ownPace: nine.own, cells,
    own: rounds.filter((r) => r.nine?.opener).flatMap(pairsOf),
    pass: pass && { k: pass.k, complete: done, left: pass.cells.filter((c) => !c.state).length, cells: pass.cells },
    may: !nine.open ? null : !pass ? 'start' : done ? 'again' : 'goOn',
    picks: { ...picks },
    mayPick: nine.passes.some(isComplete),
  }
}

// ── the profile ─────────────────────────────────────────────────────────────

export function profileView(state) {
  const { rows } = state
  return {
    explore: { count: state.explore.count, rank: state.explore.rank.id, next: state.explore.rank.next },
    hill: { count: state.hill.count, rank: state.hill.rank.id, next: state.hill.rank.next },
    levels: LEVELS.map((l) => ({ id: l.id, open: state.levels[l.id].open, rows: l.rows.filter((r) => r !== 'own').map((r) => short(rows[keyOf(l.id, r)])) })),
    daily: ['day.wind', 'day.heartDay'].map((k) => short(rows[k])),
    nine: state.nine.open ? chartView(state).cells.map(({ cell, state: s }) => ({ cell, state: s })) : [],
    ranks: RANKS, strip: state.strip, size: state.size, account: state.account,
    quicker: state.quickerOff ? { off: true, clearable: state.quickerOff.clearable } : { off: false, clearable: false },
    settings: state.settings, picks: { ...state.picks },
  }
}
const short = (row) => ({ key: row.key, row: row.row, core: row.core, earned: row.earned, count: row.count, rank: row.rank.id, next: row.rank.next })

// ── after a round (R23) ─────────────────────────────────────────────────────

export function recapView(state, id) {
  const r = state.rounds.find((x) => x.id === id)
  if (!r) return null
  const rose = (n) => (n ? rankOf(n).id !== rankOf(n - 1).id : false)
  const own = r.spec.kind === 'own'
  const counts = own ? !!r.explores : r.ordinal !== undefined
  const typical = typicalOf(r.kites)
  return {
    id, key: r.key, spec: r.spec, size: r.size, kites: r.kites, slots: r.slots, endedBy: r.endedBy ?? null, completed: r.completed,
    earned: r.earned, stamp: r.earnedSlot, held: r.heldSlot,
    counts,
    first: own ? state.rows['1.own'].by === id : r.ordinal === 1,
    count: r.ordinal ?? null,
    newRank: counts && rose(r.ordinal) ? rankOf(r.ordinal).id : null,
    newHillRank: r.hillOrdinal && rose(r.hillOrdinal) ? rankOf(r.hillOrdinal).id : null,
    // An own round: { finished, median, why }. why: null, 'fast' (S5's line) or 'few'.
    own: r.own ?? null,
    // Its middle kite, and the rule's numbers at the size it ended on, in one form whatever came
    // of it. See typicalOf and numbersOf in core.
    typical, rule: numbersOf(r.spec, r.kites.at(-1)?.size ?? r.size, typical),
    // Listening rounds: { each, round, right, of }. slots then says only which kites fit.
    answers: answersOf(r.spec, r.kites, r.answers),
    calls: r.calls, pace: r.pace ?? null, marks: pairsOf(r),
    quicker: r.quicker, day: state.day,
    set: r.spec.kind === 'cell' ? state.nine.pass?.cells.find((c) => c.round === id)?.state ?? null : null,
  }
}

// Every whole kite flown today, in the order they went up: [{ key, round, slot, size, parts }].
// The first session's last kite is among them, with round null. It is in no other count.
export function kitesToday(state) {
  const today = state.day.number
  const isWhole = (k) => k.ended === 'flown' && k.in > 0 && k.out > 0
  const kite = (k, key, round, slot) => ({ key, round, slot, size: k.size, parts: { rest: k.rest, in: k.in, pause: k.pause, out: k.out } })
  const { lone } = state
  const groups = state.rounds.filter((r) => r.day === today).map((r) => ({ at: r.at, kites: r.kites.flatMap((k, slot) => (isWhole(k) ? [kite(k, r.key, r.id, slot)] : [])) }))
  if (lone?.day === today && isWhole(lone.kite)) groups.push({ at: lone.at, kites: [kite(lone.kite, 'lastKite', null, 0)] })
  return groups.sort((a, b) => a.at - b.at).flatMap((g) => g.kites)
}

export const logBook = (state) => episodes(state.hut.heard)
