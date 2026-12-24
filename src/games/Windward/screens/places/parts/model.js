// What the places show, worked out from the career's state. Pure: no clock, no storage, no
// React. Words come out as ids and data for say(), never as sentences.

import { RULES, planOf, wholeOf } from '../../../core/index.js'
import { nextStep, mayBegin, listView, rankOf, LIMITS, LEVELS, partsOf, chartView, paceSaid, restLeft } from '../../../career/index.js'

// ── days and dates ──────────────────────────────────────────────────────────

const noon = (iso) => new Date(`${iso}T12:00:00Z`)
const inUtc = (iso, how) => new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', ...how }).format(noon(iso)).toLowerCase()
// '3 march', and '3 march 2026' when `today` is in another year
export function dateWords(iso, today = iso) {
  const year = iso.slice(0, 4) === today.slice(0, 4) ? '' : ` ${iso.slice(0, 4)}`
  return `${Number(iso.slice(8))} ${inUtc(iso, { month: 'long' })}${year}`
}
export const dayWords = (iso) => inUtc(iso, { weekday: 'long' })
export const flownDays = (strip) => strip.filter((d) => d.flown).length
export const todayOf = (state) => state.day.date

// ── what is next ────────────────────────────────────────────────────────────

// The state as it will be once "fly today's kites" is pressed. ownDone: and the own round
// that opens a press is behind them, so that nextStep() names the kite after it.
const pressed = (state, ownDone) => ({ ...state, day: { ...state.day, runFrom: state.now, ownInRun: ownDone } })

const nameOf = (step) => {
  if (step.type === 'lastKite') return ['s1.last.title']
  if (step.type === 'nineOffer' || step.nine) return ['name.level.nine']
  if (step.type !== 'round') return null
  if (step.script === 'F6' || step.key === 'guided') return ['s1.guided.title']
  if (step.key === 'day.wind') return ['name.row.wind']
  if (step.key === 'day.heartDay') return ['name.row.heartDay']
  return [`name.row.${step.row}`]
}
// The one or two things that press begins with, as word ids. Empty when nothing is planned.
export function firstUp(state) {
  const steps = [nextStep(pressed(state, false)), nextStep(pressed(state, true))]
  return [...new Set(steps.map((s) => nameOf(s)?.[0]).filter(Boolean))]
}
// Why nothing with a plan can begin today, as a word id, or null.
export function closedToday(state) {
  const { day } = state
  if (day.dizzy) return 'blocked.dizzy'
  if (day.minutesUsed) return 'blocked.minutes'
  if (day.ended) return 'blocked.ended'
  return day.sixLeft < 1 ? 'home.ownOnly' : null
}

// ── why a row is shut ───────────────────────────────────────────────────────

// [id, data] for say(), from a reason mayBegin() gave. key: the row it was asked about.
export function whyNot(state, reason, key) {
  if (!reason) return null
  if (reason === 'level') return levelWhy(partsOf(key).level.id)
  if (reason === 'row') return [`row.${partsOf(key).row}.locked`, {}]
  if (reason === 'quickerGap') {
    const closed = state.day.lastPatterned?.closedAt ?? state.now
    return ['blocked.quickerGap', { minutes: Math.max(1, Math.ceil((closed + LIMITS.QUICKER_GAP_S * 1000 - state.now) / 60000)) }]
  }
  if (reason === 'resting') return ['blocked.resting', { minutes: Math.max(1, Math.ceil(restLeft(state) / 60000)) }]
  return [`blocked.${reason}`, {}]
}
// Why the player's own kite may not fly now: for ten minutes after a dizzy press (S3), or null.
export const whyNotOwn = (state) => whyNot(state, mayBegin(state, { kind: 'own' }), '1.own')
export const levelWhy = (id) => [`level.why.${id}`, {}]

// ── the levels, foot of the hill first ──────────────────────────────────────

const HOUR = { shed: 'morning', fence: 'noon', hut: 'overcast', ridge: 'dusk', relay: 'night' }
// The nine breaths sit between level 2 and level 3, and open from the chart.
export function hillOf(state, levels) {
  const rows = levels.map((l) => ({
    id: l.id, place: l.place, hour: HOUR[l.place], state: l.state, may: l.state === 'locked' && l.ready,
    of: LEVELS.find((x) => x.id === l.id).core.length, left: l.left.length, to: ['list', { level: l.id }],
  }))
  const { pass } = chartView(state)
  const nine = {
    id: 'nine', place: 'hut', hour: 'overcast', state: !state.nine.open ? 'locked' : state.nine.complete ? 'complete' : 'open',
    may: false, of: 9, left: pass ? pass.left : 9, to: ['chart', {}],
  }
  return [...rows.slice(0, 2), nine, ...rows.slice(2)]
}
// Which level the kite list opens on: the one asked for, or the newest open one.
export function levelFor(state, asked) {
  const level = LEVELS.find((l) => String(l.id) === String(asked))
  return level?.id ?? LEVELS.findLast((l) => state.levels[l.id].open)?.id ?? 1
}
export const openLevels = (state) => LEVELS.filter((l) => state.levels[l.id].open).map((l) => l.id)

// ── the list ────────────────────────────────────────────────────────────────

// listView(), with "next" shown even while the day's own round is still to come.
export function listOf(state, level) {
  const list = listView(pressed(state, true), level)
  const core = LEVELS.find((l) => l.id === level).core
  return { ...list, core: list.rows.filter((r) => core.includes(r.row)), more: list.rows.filter((r) => !core.includes(r.row)), allEarned: list.rows.every((r) => r.state === 'earned') }
}
// The line over the knotted rows: what they open.
export function knotLine(level) {
  if (level === 'heart') return ['list.coreEnd', {}]
  if (level === 5) return null
  return ['list.core', { next: LEVELS.find((l) => l.after === level)?.id }]
}
// The row to have open when none was asked for: the next one, or else the first.
export const rowFor = (list, asked) => list.rows.find((r) => r.row === asked) ?? null
export const suggested = (list) => list.rows.find((r) => r.next) ?? list.rows[0]

const LOOKS = {
  slow: { rest: 1000, in: 4500, pause: 1000, out: 4500 }, matched: { rest: 1500, in: 3000, pause: 1500, out: 4000 },
  own: { rest: 800, in: 2800, pause: 800, out: 3400 },
}
// The shape a row is known by, as parts in ms. Null for the rows that have no one shape.
export function shapeOf(row, size = 'full') {
  if (LOOKS[row]) return LOOKS[row]
  return RULES.plans[row] ? planOf(row, size) : null
}
const COLOUR = {
  own: 'rose', even: 'ochre', slow: 'teal', longTail: 'indigo', tallTop: 'rose', square: 'ochre', rightWing: 'teal',
  leftWing: 'indigo', matched: 'moss', changing: 'moss', lastFlight: 'rose', wind: 'teal', heartDay: 'indigo',
}
export const colourOf = (row) => COLOUR[row] ?? 'rose'

export const slowSeconds = (size) => round1(RULES.slowWhole[size])
const round1 = (ms) => Math.round(ms / 100) / 10
export const evenSeconds = (size) => round1(wholeOf(planOf('even', size)))

// ── the chart ───────────────────────────────────────────────────────────────

// Can the nine be gone on with now? null, or the reason as a word id.
export function passWait(state) {
  const shut = closedToday(state)
  if (shut) return shut === 'home.ownOnly' ? 'blocked.six' : shut
  const { nine } = state
  if (!nine.pass || nine.complete) return null
  const calm = quiet(state)
  return nextStep(pressed(calm, false)).nine || nextStep(pressed(calm, true)).nine ? null : 'blocked.half'
}
// The state with every offer and scene out of the way: they only come first.
const quiet = (state) => ({
  ...state, offered: Object.fromEntries(LEVELS.map((l) => [l.id, state.day.number])), seen: { ending: 0, relayed: 0, ...state.seen },
})

// S12: the middle column is "your pace" only when it is the player's own.
export const paceName = (state, pace) => (state.nine.n ? paceSaid(`even.${pace}`, state.nine).name : pace)
// What a quicker breath says first: "a little quicker" only when that is so. said: a step's.
export const quickerLine = ({ little, whole, own }) => (little ? ['nine.quicker.1', {}] : ['nine.quicker.numbers', { plan: whole, own }])

export const RECENT = 4                                // pairs drawn in a cell; the cell's own sheet has them all
// A cell's marks by line, oldest first: [{ line: 'calm', pairs: [[before, after]] }]
export function linesOf(marks, last = Infinity) {
  return ['calm', 'energy'].map((line) => {
    const pairs = marks.flatMap((m) => m.pairs.filter((p) => p.line === line).map((p) => [p.before, p.after]))
    return { line, pairs: pairs.slice(-last) }
  }).filter((l) => l.pairs.length)
}
export const ENDS = { calm: ['rate.tense', 'rate.relaxed'], energy: ['rate.drowsy', 'rate.alert'] }

// ── the line of kites ───────────────────────────────────────────────────────

// Every round the hill counts, newest first, as the kite that earned it.
export function hillKites(state) {
  return state.rounds.filter((r) => r.hillOrdinal).map((r) => {
    const k = r.kites[r.earnedSlot]
    return { id: r.id, n: r.hillOrdinal, row: partsOf(r.key).row, date: dateOf(r.day), parts: { rest: k.rest, in: k.in, pause: k.pause, out: k.out } }
  }).reverse()
}
const dateOf = (day) => new Date(day * 86400000).toISOString().slice(0, 10)
// Strung by the day they were flown, newest day first. Days with none leave no space.
export function strings(kites) {
  const out = []
  for (const k of kites) {
    if (out.at(-1)?.date !== k.date) out.push({ date: k.date, kites: [] })
    out.at(-1).kites.push(k)
  }
  return out
}
// A rank is shown from the second round on, here as on a row (R69).
export function rankShown(count) {
  const { id, next } = rankOf(count)
  return count >= 2 ? { rank: id, next } : { rank: null, next: null }
}

// ── the drawing of home ─────────────────────────────────────────────────────

const TIED = { calm: 'teal', lively: 'ochre' }
// What <Scene place="home"> draws for this player.
export function sceneOf(state) {
  const { cells, n } = chartView(state)
  const tied = (which) => {
    const cell = cells.find((c) => c.cell === state.picks[which])
    if (cell && n) return { parts: cell.plan, colour: TIED[which] }
    return state.nine.open ? undefined : null             // a pencil kite once there is something to pick
  }
  return {
    total: state.hill.count, mast: state.ended, calm: tied('calm'), lively: tied('lively'),
    board: !state.daily.open ? 'cloth' : state.daily.begun ? 'done' : 'chalked',
    chart: cells.filter((c) => c.state !== 'notFlown').length,
    kites: hillKites(state).slice(0, 12).map((k) => ({ parts: k.parts, colour: colourOf(k.row) })),
    figures: ['kitemaker', 'bellkeeper', 'forecaster', ...(state.ended ? ['operator'] : [])],
  }
}
// The round flown last, for the sky over the shed: { id, day, kites }, or null.
export function lastRound(state) {
  const flown = (r) => r.kites.filter((k) => k.ended === 'flown').map(({ rest, in: up, pause, out }) => ({ rest, in: up, pause, out })).slice(-6)
  const i = state.rounds.findLastIndex((r) => flown(r).length)
  return i < 0 ? null : { id: i, day: state.day.number, kites: flown(state.rounds[i]) }
}

// How the voice in the hut really reaches this player: with the sound off, as words.
export const wordsNow = (settings) => (settings.sound === true ? settings.captions : 'instead')
