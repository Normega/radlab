// What the bead does, and when. A plan's parts run from begin, in the order they
// are breathed: rest, in, pause, out. The bead leads. It never waits inside a
// kite, never speeds up or slows down, and never follows the player (D21, D43).
// Between kites it does wait: it parks until the next begin (W12, W14).

import { PARTS, planOf, wholeOf } from './rules.js'

// -> { turns: [{ part, at, ms }], ms }   `at` counts from begin
// Takes a plan's name and a size, or the four numbers themselves.
export function guideSchedule(row, size) {
  const plan = typeof row === 'string' ? planOf(row, size) : row
  let at = 0
  const turns = PARTS.map((part) => {
    const turn = { part, at, ms: plan[part] }
    at += plan[part]
    return turn
  })
  return { turns, ms: wholeOf(plan) }
}

// Where the bead is this long after begin. through runs 0 to 1 along the part.
// null: parked, waiting for the next begin.
export function guideAt(schedule, sinceBegin) {
  if (sinceBegin === null || sinceBegin < 0 || sinceBegin >= schedule.ms) return null
  const turn = schedule.turns.findLast((t) => sinceBegin >= t.at)
  return { part: turn.part, through: (sinceBegin - turn.at) / turn.ms, left: turn.at + turn.ms - sinceBegin }
}
