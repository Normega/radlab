// ── BCAT scanner pilot: which condition a session runs ──────────────────────
// The one thing that varies is which of session 2's three runs is Circle-alone. A study step takes it from the drawn
// slot and refuses to start without one.
import { CIRCLE_POSITIONS } from './pilotConfig.js'

export function studyCondition(assignments) {
  const position = Number(assignments?.bcat_circle_position)
  if (!CIRCLE_POSITIONS.includes(position)) return { error: 'bcat_circle_position' }
  return { circlePosition: position }
}

/** Is it too soon for session 2? completedAt: session 1's own end, on the participant's clock, as `now` is. */
export function tooSoon({ completedAt, now, minDays }) {
  const t = Date.parse(completedAt)
  return Number.isFinite(t) && now - t < minDays * 24 * 60 * 60 * 1000
}

/** Preview only: ?circle=1|2|3&demo=1&simulate=1. With no valid circle it offers the chooser. */
export function previewCondition(search) {
  const q = new URLSearchParams(search)
  const position = Number(q.get('circle'))
  return { choose: !CIRCLE_POSITIONS.includes(position), circlePosition: CIRCLE_POSITIONS.includes(position) ? position : 2,
    demo: q.get('demo') === '1', simulate: q.get('simulate') === '1' }
}
