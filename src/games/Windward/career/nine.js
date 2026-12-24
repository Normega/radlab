// The nine breaths: three shapes at three paces, on the player's own pace N (draft 8 §8a,
// R31 to R37). A cell's id is its shape and its pace: 'longTail.quicker'.

import { LIMITS } from './limits.js'
import { PARTS, median, isOneBreath, wholeOf } from '../core/index.js'

export const PACES = Object.freeze(['yours', 'slower', 'quicker'])     // 0, 1, 2 in R34
export const SHAPES = Object.freeze(['even', 'longTail', 'tallTop'])
const SHARE = { yours: 1, slower: 1.5, quicker: 0.8 }
const STILL = 500
export const CELLS = Object.freeze(SHAPES.flatMap((s) => PACES.map((p) => `${s}.${p}`)))
export const cellOf = (id) => { const [shape, pace] = id.split('.'); return { shape, pace } }
export const isQuicker = (cell) => cellOf(cell).pace === 'quicker'

// The four numbers, in ms, to the tenth of a second that a card shows.
export function cellPlan(cell, n) {
  if (!(n >= LIMITS.N_MIN && n <= LIMITS.N_MAX)) throw new Error(`windward: no pace for ${cell}`)
  const { shape, pace } = cellOf(cell)
  const moving = n * SHARE[pace] - 2 * STILL
  const apart = shape === 'even' ? 0 : Math.max(moving / 5, 1000)
  const tenth = (ms) => Math.round(ms / 100) * 100
  const [short, long] = [tenth((moving - apart) / 2), tenth((moving + apart) / 2)]
  return { rest: STILL, in: shape === 'tallTop' ? long : short, pause: STILL, out: shape === 'tallTop' ? short : long }
}

export const isCellPlan = (plan) => !!plan && PARTS.every((p) => Number.isFinite(plan[p]) && plan[p] > 0)

// N, from the own round that opens the first pass: its kites 2 to 6 (R33), or as many as can
// be read. -> { n, own }: n is held to the limits, own is the breath as it was. null when
// fewer than three kites were finished (F13).
export function paceOf(kites) {
  const finished = kites.filter((k) => k.ended === 'flown')
  if (finished.length < LIMITS.OPENER_MIN_KITES) return null
  const enough = (list) => list.length >= LIMITS.OPENER_MIN_KITES
  const used = [kites.slice(1).filter(isOneBreath), finished.filter(isOneBreath), finished].find(enough)
  const own = median(used.map(wholeOf))
  return { own, n: Math.min(LIMITS.N_MAX, Math.max(LIMITS.N_MIN, own)) }
}

// S12: what a card may truly say. name: 'middle' when N is not the player's own pace.
// little: it is quicker than their own breath, by no more than the words allow.
export function paceSaid(cell, { n, own }) {
  const { pace } = cellOf(cell)
  const whole = wholeOf(cellPlan(cell, n))
  const by = (own - whole) / own
  return { name: pace === 'yours' && own !== n ? 'middle' : pace, whole, own, little: pace === 'quicker' && by > 0 && by <= LIMITS.QUICKER_SAID_TO }
}

// R34. list: 0 to 8.
export function cellOrder(list) {
  const a = Math.floor(list / 3)
  const s = list % 3
  return Array.from({ length: 9 }, (_, i) => {
    const t = Math.floor(i / 3)
    const j = i % 3
    return `${SHAPES[(j + t + s) % 3]}.${PACES[(j + a) % 3]}`
  })
}

// A pass being flown. cells: [{ cell, half, state: null | 'flown' | 'aside', why, round }]
export function startPass(k, list, day) {
  return {
    k, list, day,
    cells: cellOrder(list).map((cell, i) => ({ cell, half: i < 5 ? 'A' : 'B', state: null, round: null })),
    opened: null,                                      // { half, day, round }: the last own round that opened a half
    endedOn: { A: null, B: null },                     // the day each half was finished
  }
}
export const leftIn = (pass, half) => pass.cells.filter((c) => !c.state && c.half === half)
export const halfOf = (pass) => (leftIn(pass, 'A').length ? 'A' : leftIn(pass, 'B').length ? 'B' : null)
export const isComplete = (pass) => halfOf(pass) === null

const close = (pass, day) => { for (const h of ['A', 'B']) if (pass.endedOn[h] === null && !leftIn(pass, h).length) pass.endedOn[h] = day }

// R35: to the end of what is left, and into half B.
export function defer(pass, cells, day) {
  const moved = pass.cells.filter((c) => cells.includes(c.cell))
  pass.cells = [...pass.cells.filter((c) => !moved.includes(c)), ...moved.map((c) => ({ ...c, half: 'B' }))]
  close(pass, day)
}
export function settleCell(pass, cell, state, day, more) {
  pass.cells = pass.cells.map((c) => (c.cell === cell && !c.state ? { ...c, state, ...more } : c))
  close(pass, day)
}
// A cell begun: the ones passed over in its half were blocked, so they were deferred.
export function beginCell(pass, cell, day) {
  const at = pass.cells.findIndex((c) => c.cell === cell && !c.state)
  if (at < 0) return
  const { half } = pass.cells[at]
  const over = pass.cells.slice(0, at).filter((c) => !c.state && c.half === half && isQuicker(c.cell))
  if (over.length) defer(pass, over.map((c) => c.cell), day)
}
