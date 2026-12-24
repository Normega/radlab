// What the scenes say about the player, read from the career's state. Pure.

import { median } from '../../core/index.js'

const ROWS_AIR = ['even', 'slow', 'longTail', 'tallTop', 'square', 'rightWing', 'leftWing', 'matched', 'changing', 'lastFlight']
export const COLOURS = ['rose', 'ochre', 'teal', 'indigo', 'moss']

export const partsOf = (k) => ({ rest: k.rest ?? 0, in: k.in ?? 0, pause: k.pause ?? 0, out: k.out ?? 0 })
const isWhole = (k) => k && k.in > 0 && k.out > 0
export const flownOf = (round) => (round?.kites ?? []).filter((k) => k.ended === 'flown' && isWhole(k)).map(partsOf)

// No bells to be heard: sound off, or the bells alone.
export const isQuiet = (settings) => settings.sound !== true || settings.bells === false

export const wholeSeconds = (ms) => Math.max(1, Math.round(ms / 1000))

// The last round flown of the kinds given, or null.
const lastRound = (state, test) => state.rounds.findLast((r) => r.kites.length && test(r)) ?? null
const atLevel = (id) => (r) => r.key.startsWith(`${id}.`)

export function kitesToday(state) {
  return state.rounds.filter((r) => r.day === state.day.number).flatMap(flownOf)
}

export function lastPace(state) {
  const kites = flownOf(lastRound(state, () => true))
  return kites.length ? { seconds: wholeSeconds(median(kites.map((k) => k.rest + k.in + k.pause + k.out))) } : null
}

// How many kites of the last six lay on the plan at a level, or null.
export function lastFit(state, level) {
  const r = lastRound(state, atLevel(level))
  return r ? { k: r.kites.filter((k) => k.success === true).length, kites: flownOf(r) } : null
}

export const voicesHeard = (state) => state.rounds.filter((r) => r.spec.kind === 'through').reduce((n, r) => n + r.kites.length, 0)

// One kite for every kite on the lists that is earned: the one that was stamped.
export function earnedKites(state) {
  const out = []
  for (const row of Object.values(state.rows)) {
    if (!row.earned || row.level === 'day') continue
    const r = state.rounds.find((x) => x.id === row.by)
    const kite = r && (r.kites[r.earnedSlot] ?? r.kites.findLast(isWhole))
    out.push({ key: row.key, level: row.level, parts: kite && isWhole(kite) ? partsOf(kite) : null })
  }
  const place = (k) => ROWS_AIR.indexOf(k.key.slice(k.key.indexOf('.') + 1))
  return out.sort((a, b) => (a.level === b.level ? place(a) - place(b) : 0)).map((k, i) => ({ ...k, colour: COLOURS[i % COLOURS.length] }))
}

export const lastEarned = (state, level) => {
  const rows = Object.values(state.rows).filter((r) => String(r.level) === String(level) && r.core && r.earned)
  return rows.sort((a, b) => b.earnedAt - a.earnedAt)[0]?.row ?? null
}
