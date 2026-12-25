// ── BCAT scanner pilot: which condition a session runs ──────────────────────
// A study step takes its condition from the drawn slot and refuses to start without one. Session 2 also checks the
// instruction group against the one session 1 recorded, so nobody can switch groups between sessions.
import { INSTRUCTIONS, CIRCLE_POSITIONS } from './pilotConfig.js'

export function studyCondition(assignments) {
  const instruction = assignments?.bcat_instruction
  const position = Number(assignments?.bcat_circle_position)
  if (!INSTRUCTIONS.includes(instruction)) return { error: 'bcat_instruction' }
  if (!CIRCLE_POSITIONS.includes(position)) return { error: 'bcat_circle_position' }
  return { instruction, circlePosition: position }
}

/** Is it too soon for session 2? completedAt: session 1's own end, on the participant's clock, as `now` is. */
export function tooSoon({ completedAt, now, minDays }) {
  const t = Date.parse(completedAt)
  return Number.isFinite(t) && now - t < minDays * 24 * 60 * 60 * 1000
}

/** Preview only: ?instruction=guess|strict&circle=1|2|3&demo=1&simulate=1 */
export function previewCondition(search) {
  const q = new URLSearchParams(search)
  const position = Number(q.get('circle'))
  return { instruction: INSTRUCTIONS.includes(q.get('instruction')) ? q.get('instruction') : null,
    circlePosition: CIRCLE_POSITIONS.includes(position) ? position : 2, demo: q.get('demo') === '1', simulate: q.get('simulate') === '1' }
}
