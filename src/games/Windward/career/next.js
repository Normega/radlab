// What happens next: the first session's script, "fly today's kites", and every reason a
// round may not begin. Reads the state derive() made; keeps nothing.

import { RULES, KINDS, createDay, wholeOf } from '../core/index.js'
import { LISTEN, passagesFor, programmesFor, seedFrom } from '../listen/index.js'
import { LEVELS, CORE_PLANS, DAILY_KEYS, levelOf, levelAfter, keyOf, partsOf } from './levels.js'
import { cellOf, cellPlan, paceOf, paceSaid, isQuicker, halfOf, leftIn } from './nine.js'
import { drawSix, windOf, heartPlanOf } from './wind.js'
import { saidOf, restLeft } from './derive.js'
import { bare } from './facts.js'

const BOTH = ['calm', 'energy']
const NO_RATINGS = { before: [], after: [], optional: false }
const FULL = RULES.SLOTS_PER_ROUND

// The day's allowance, for createRound({ load }).
export const loadFor = (state) => createDay({ patternedMs: state.day.patternedMs, dizzy: state.day.dizzy, resting: restLeft(state) > 0, guarded: state.guarded })

// ── specs ───────────────────────────────────────────────────────────────────

// A new number for each round, the same however often it is asked for before that round.
const seedNow = (state, key) => seedFrom(`${state.day.number}|${state.rounds.length}|${key}`)

function specOf(state, key, { row: chosen, programme, seed = seedNow(state, key) } = {}) {
  const { level, row } = partsOf(key)
  if (key === '1.own') return { kind: 'own' }
  if (key === 'guided') return { kind: 'guided', row: 'even' }
  if (key === 'day.wind') return { kind: 'wind', row: 'wind', plans: windOf(state.day.number, state.daily.earned) }
  if (key === 'day.heartDay') return { kind: 'heart', row: heartPlanOf(state.day.number, state.daily.earned) }
  if (row === 'lastFlight') return { kind: 'lastflight', row: CORE_PLANS.includes(chosen) ? chosen : CORE_PLANS[0] }
  const changing = row === 'changing' ? { plans: drawSix(CORE_PLANS, seed) } : {}
  const spec = { kind: changing.plans && level.kind === 'plan' ? 'wind' : level.kind, row, ...changing }
  if (level.kind !== 'through' && level.kind !== 'listen') return spec
  const { heard, dial } = state.hut
  const offered = programmesFor(heard)
  const plays = level.kind === 'through' ? 'frames' : offered.offered.includes(programme) ? programme : offered.suggested
  return {
    ...spec, seed, programme: plays,
    passages: passagesFor({ level: level.id, seed, seen: heard, dial, programme: plays }),
    ...(level.kind === 'listen' && { gated: plays === 'serial' && LISTEN.SERIAL_GATES }),
  }
}

// A step for any row: { type: 'round', key, level, row, spec, size, uses, rate, ... }.
//   opts.row        the last flight's plan
//   opts.programme  level 5: 'serial' or 'frames'
export function roundFor(state, key, opts = {}) {
  const { level, row } = partsOf(key)
  const spec = specOf(state, key, opts)
  return {
    type: 'round', key, level: level?.id ?? null, row, spec, size: state.size,
    uses: KINDS[spec.kind].patterned ? 'six' : null,
    rate: key === 'guided' && state.limits.S1_RATING ? { before: ['calm'], after: ['calm'], optional: false } : NO_RATINGS,
    skip: false,
    ...(row === 'lastFlight' && { choose: [...CORE_PLANS] }),
    ...(spec.kind === 'listen' && programmesFor(state.hut.heard).offered.length > 1 && { programmes: programmesFor(state.hut.heard).offered }),
  }
}
export const roundSpec = (state, key, opts) => specOf(state, key, opts)

function cellStep(state, cell) {
  const { pass, n } = state.nine
  const half = halfOf(pass)
  const at = pass.cells.filter((c) => c.state).length
  return {
    type: 'round', key: `nine.${cell}`, level: 'nine', row: cell, spec: { kind: 'cell', cell, plan: cellPlan(cell, n) }, size: state.size,
    uses: 'six', rate: { before: BOTH, after: BOTH, optional: false }, skip: false, ...cellOf(cell),
    said: paceSaid(cell, state.nine),
    nine: { pass: pass.k, half, opener: false, place: at + 1 },
  }
}

// R60 to R63. which: 'calm' | 'lively'. null when nothing is picked.
export function flightFor(state, which, { rounds = 1 } = {}) {
  const picked = state.picks[which]
  // Every cell can be set aside before an own round has opened the nine. Then the pace is the
  // first round's, and with none to read there is no flight.
  const pace = state.nine.n ? state.nine : paceOf(state.first?.kites ?? [])
  if (!picked || !pace) return null
  const { shape } = cellOf(picked)
  const swap = isQuicker(picked) ? state.day.quickerBlock : null
  const cell = swap ? `${shape}.yours` : picked
  const plan = cellPlan(cell, pace.n)
  const line = [which === 'calm' ? 'calm' : 'energy']
  const step = (r) => ({
    type: 'round', key: `flight.${which}`, level: null, row: cell, which, spec: { kind: 'flight', cell, plan, rounds: r }, size: state.size,
    uses: state.day.flights + r > state.limits.FLIGHT_EXTRA ? 'six' : 'flight',
    rate: { before: line, after: line, optional: true }, skip: false, ...cellOf(cell), said: paceSaid(cell, pace), swap,
  })
  const choices = [1, 2].filter((r) => (r === 1 || !isQuicker(cell)) && mayBegin(state, step(r)) === null)
  return { ...step(isQuicker(cell) ? 1 : rounds), choices }
}

// ── may it begin ────────────────────────────────────────────────────────────

// null, or why not. Takes a step, or a bare spec, which has only the day's limits to meet.
export function mayBegin(state, stepOrSpec) {
  const step = stepOrSpec.spec ? stepOrSpec : { spec: stepOrSpec }
  const { spec, key = '' } = step
  const { day, limits } = state
  if (restLeft(state)) return 'resting'                 // S3: own rounds as well
  if (!KINDS[spec.kind].patterned) return null

  const row = state.rows[key]
  if (row && !DAILY_KEYS.includes(key)) {
    if (!state.levels[row.level].open) return 'level'
    if (row.needs.length) return 'row'
  }
  if (DAILY_KEYS.includes(key) && !state.daily.open) return 'dailyClosed'
  if (spec.kind === 'guided' && state.script.F6) return 'guided'
  if (day.dizzy) return 'dizzy'
  if (!state.guarded) return 'unguarded'                // a dizzy press would not outlive the page
  if (day.minutesUsed) return 'minutes'
  if (DAILY_KEYS.includes(key) && state.daily.begun) return 'dailyBegun'
  if (spec.cell && isQuicker(spec.cell) && day.quickerBlock) return day.quickerBlock

  if (spec.kind === 'flight') {
    const past = (n) => Math.max(0, day.flights + n - limits.FLIGHT_EXTRA) - Math.max(0, day.flights - limits.FLIGHT_EXTRA)
    const fits = (n) => past(n) <= (day.ended ? 0 : day.sixLeft)
    if (!fits(1)) return 'flights'
    if (spec.rounds > 1) {
      // The second round has to be able to begin as well, before the first does.
      const then = day.patternedMs + FULL * wholeOf(spec.plan)
      if (isQuicker(spec.cell) || !fits(2) || then >= limits.PATTERNED_S_PER_DAY * 1000) return 'twoRounds'
    }
    return null
  }
  if (day.ended) return 'ended'
  if (day.sixLeft < 1) return 'six'
  if (spec.kind === 'cell' && key && !isHalfOpen(state)) return 'half'
  return null
}

// ── the nine breaths, today ─────────────────────────────────────────────────

// Has this half's own round been flown today?
function isHalfOpen({ nine: { pass }, day }) {
  return !!pass && pass.opened?.day === day.number && pass.opened.half === halfOf(pass)
}
// The next cell of the half in hand that is not blocked, or null (R35).
function nextCell(state) {
  const { pass } = state.nine
  const half = pass && halfOf(pass)
  if (!half) return null
  return leftIn(pass, half).find((c) => !(isQuicker(c.cell) && state.day.quickerBlock))?.cell ?? null
}
// Two halves are never flown in one day (R33).
const isHalfDue = (state) => {
  const { pass } = state.nine
  if (!pass || !halfOf(pass) || !nextCell(state)) return false
  return !(halfOf(pass) === 'B' && pass.endedOn.A === state.day.number)
}

// ── the next row (R22, R55) ─────────────────────────────────────────────────

function nextRow(state) {
  const open = LEVELS.filter((l) => state.levels[l.id].open)
  const unearned = (l) => l.rows.map((row) => state.rows[keyOf(l.id, row)]).filter((r) => r.open && !r.earned && r.key !== '1.own')
  const newest = open.at(-1)
  const level = [newest, ...open].find((l) => l && unearned(l).length)
  if (!level) return null
  const [first, second] = unearned(level)
  return first.dry >= state.limits.TIRED_ROW_AFTER && second ? { key: second.key, tired: first.key } : { key: first.key, tired: null }
}

const offerable = (state) => LEVELS.map((l) => state.levels[l.id]).findLast((l) => l.complete) ?? null
// The level that "i'm ready for the next level of my training" opens, or null.
export function readyFor(state) {
  const at = offerable(state)
  const next = at && levelAfter(at.id)
  return next && !state.levels[next.id].open ? next.id : null
}

// ── what now ────────────────────────────────────────────────────────────────

// why: the last own round did not earn "your own kite": 'fast' (under 3 s a breath) or 'few'.
const ownStep = (state, more = {}) => {
  const { earned, why } = state.rows['1.own']
  return { ...roundFor(state, '1.own'), skip: true, ...(!earned && why && { why }), ...more }
}
const firstOf = (steps) => steps.find(Boolean)

export function nextStep(state) {
  const { script, day, nine, seen } = state
  if (state.open) return { type: 'resume', round: state.open.id, step: stepOf(state, state.open), kites: state.open.kites, outsideMs: state.open.outsideMs }
  if (!script.F1) return { type: 'welcome' }
  // S3, S4: a dizzy press ends the first session too. The rest of it, offers and scenes keep
  // for another day.
  if (day.dizzy) return free(state, 'dizzy')
  if (!script.F2) return ownStep(state, { skip: false, script: 'F2' })
  if (!script.F3) return { type: 'meeting', size: state.size, said: saidOf(state.first) }

  const closed = whyClosed(state)
  if (!['F4', 'F5', 'F6', 'F7'].every((s) => script[s])) {
    if (!closed) {
      if (!script.F4) return { ...roundFor(state, '1.even'), script: 'F4' }
      if (!script.F5) return { ...roundFor(state, '1.slow'), script: 'F5' }
      if (!script.F6) return { ...roundFor(state, 'guided'), script: 'F6' }
      return { type: 'lastKite', spec: { kind: 'own', slots: 1 } }
    }
    if (!script.F8 && closed !== 'unguarded') return closing(state)
    if (closed === 'unguarded') return free(state, closed)
  } else if (!script.F8) return closing(state)

  // Scenes that are owed, each once.
  if (state.ended && !('ending' in seen)) return { type: 'ending' }
  if (state.levels[5].complete && !('relayed' in seen)) return { type: 'relayed' }
  if (nine.complete && !(`picks.${nine.pass.k}` in seen)) return { type: 'picks', pass: nine.pass.k }

  const ready = readyFor(state)
  if (ready !== null && state.offered[ready] !== day.number) return { type: 'offer', level: ready, from: offerable(state).id }
  if (nineOfferDue(state)) return { type: 'nineOffer' }

  if (closed) return closed === 'six' && seen.cap !== day.number ? { type: 'cap' } : free(state, closed)

  const reserve = state.daily.open && !state.daily.begun ? state.limits.DAILY_ROUND_RESERVE : 0
  const room = day.sixLeft - reserve > 0
  const halfOpen = isHalfOpen(state)
  if (room && !halfOpen && isHalfDue(state)) {
    const half = halfOf(nine.pass)
    return ownStep(state, { skip: false, rate: { before: BOTH, after: BOTH, optional: false }, nine: { pass: nine.pass.k, half, opener: true, place: 0 } })
  }
  // Your own kite is a core row, so until it is earned there is no skipping it.
  if (!day.ownInRun) return ownStep(state, { skip: state.rows['1.own'].earned })
  if (room) {
    const cell = halfOpen && isHalfDue(state) ? nextCell(state) : null
    if (cell) return cellStep(state, cell)
    // When a half ends, so does this press's run of kites (R55, step 3).
    const halfInRun = state.rounds.some((r) => r.nine && r.day === day.number && r.at >= (day.runFrom ?? 0))
    const row = halfInRun ? null : nextRow(state)
    if (row) {
      const waiting = partsOf(row.key).level.id === 5 && state.hut.waiting
      if (waiting) return questionStep(state)
      return { ...roundFor(state, row.key), ...(row.tired && { tired: true, from: row.tired }) }
    }
  }
  if (state.daily.open && !state.daily.begun) return roundFor(state, state.daily.key)
  return free(state, 'done')
}

// Why no round that uses one of the six can begin today, or null.
function whyClosed({ day, guarded }) {
  return firstOf([!guarded && 'unguarded', day.minutesUsed && 'minutes', day.ended && 'ended', day.sixLeft < 1 && 'six']) ?? null
}
// step: an own round, or null while nothing may breathe; then restUntil says for how long.
const free = (state, why) => (restLeft(state) ? { type: 'free', why, step: null, restUntil: state.restUntil }
  : { type: 'free', why, step: ownStep(state, state.script.F2 ? {} : { skip: false, script: 'F2' }) })
const closing = (state) => ({ type: 'closing', account: !state.account })

// R32: once, at the first press on or after the day level 2's core is complete.
function nineOfferDue({ nine, day, rows }) {
  if (!nine.open || nine.offered) return false
  const core = levelOf(2).core.map((row) => rows[keyOf(2, row)])
  const at = Math.max(...core.map((r) => r.earnedAt))
  return (day.runFrom ?? 0) > at || day.number > Math.max(...core.map((r) => r.earnedDay))
}

// L26: a question left when a round ended early. Null when none waits.
export function questionStep(state) {
  const r = state.rounds.find((x) => x.id === state.hut.waiting)
  if (!r) return null
  const answered = Object.keys(r.answers)
  return {
    type: 'question', round: r.id, passages: r.spec.passages, seed: r.spec.seed, programme: r.spec.programme,
    heard: r.spec.passages.map((_, slot) => !!r.kites[slot]?.scored), answered,
    asked: state.hut.heard.flatMap((h) => h.asked),
  }
}

// "finish for today", from anywhere.
export function finishStep(state) {
  return state.met && !state.script.F8 && !state.day.dizzy ? closing(state) : { type: 'home' }
}

function stepOf(state, r) {
  return {
    type: 'round', key: r.key, spec: r.spec, size: KINDS[r.spec.kind].sized && r.patterned ? state.size : r.size, row: partsOf(r.key).row, level: partsOf(r.key).level?.id ?? null,
    uses: null, script: r.script, nine: r.nine, which: r.which, skip: false, rate: rateOf(r),
  }
}
// A round gone on with is still asked its second marks, for the lines it was asked first.
function rateOf(r) {
  const lines = Object.keys(r.ratings).filter((l) => r.ratings[l].before)
  return { before: [], after: lines.filter((l) => !r.ratings[l].after), optional: false }
}

// ── what a button means ─────────────────────────────────────────────────────

// The facts, without stamps, that choosing `choice` on a step stands for.
export function answersTo(step, choice, more = {}) {
  const f = (type, body = {}) => ({ type, ...body })
  switch (step.type) {
    case 'welcome': return [f('script', { step: 'F1' })]
    case 'meeting': return [f('size', { size: more.size ?? step.size, from: 'meeting' }), f('script', { step: 'F3' })]
    case 'lastKite': return [f('script', { step: 'F7', ...(more.kite && { kite: bare(more.kite) }) })]
    case 'closing': return [f('script', { step: 'F8' })]
    case 'round': return choice === 'skip' && step.skip ? [f('skip', { what: 'own' })] : []
    case 'offer': return [f('offer', { level: step.level, answer: choice }), ...(choice === 'open' ? [f('open', { level: step.level })] : [])]
    case 'nineOffer': return [
      f('offer', { level: 'nine', answer: choice }),
      choice === 'nine' ? f('pass', { list: more.list ?? 0 }) : f('open', { level: 3 }),
    ]
    case 'picks': return [
      ...['calm', 'lively'].filter((which) => which in more).map((which) => f('pick', { which, cell: more[which] })),
      f('seen', { what: `picks.${step.pass}` }),
    ]
    case 'ending': case 'relayed': case 'cap': return [f('seen', { what: step.type })]
    default: return []
  }
}
