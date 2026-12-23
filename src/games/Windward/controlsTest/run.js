// The order of the test, and one run of it kept on this device.
// Pure apart from the storage calls at the bottom, which never throw.

import { RULES, preselectSize, replayRound } from '../core/index.js'

const EVEN = { kind: 'plan', row: 'even' }
const SQUARE = { kind: 'plan', row: 'square' }

// 'ab': two pads first. 'ba': one button first.
export const controlsOf = (order) => (order === 'ba' ? ['one', 'two'] : ['two', 'one'])

// control 'preferred' is settled once the question before it is answered.
export function stepsOf({ order, quick }) {
  const steps = [{ type: 'intro' }]
  controlsOf(order).forEach((control) => {
    const specs = quick ? [{ kind: 'own' }, EVEN] : [{ kind: 'own' }, EVEN, SQUARE]
    steps.push({ type: 'how', control })
    specs.forEach((spec) => steps.push({ type: 'round', control, spec }))
    steps.push({ type: 'fit', control })
  })
  steps.push({ type: 'prefer' })
  if (!quick) {
    steps.push({ type: 'round', control: 'preferred', spec: { kind: 'rule', row: 'longTail' } })
    steps.push({ type: 'round', control: 'preferred', spec: { kind: 'heart', row: 'even' } })
  }
  steps.push({ type: 'end' })
  return steps
}

export function newRun({ order, quick, day }) {
  return { v: 1, rules: RULES.version, order, quick, day, step: 0, size: null, c0: null, answers: {}, rounds: [] }
}

// No preference: the control they met first, which the link counterbalances.
export function controlFor(run, step) {
  if (step.control !== 'preferred') return step.control
  const { prefer } = run.answers
  return prefer === 'two' || prefer === 'one' ? prefer : controlsOf(run.order)[0]
}

// Time in patterned kites so far, from what was saved, so a reload does not reset it.
export const patternedOf = (run) => run.rounds.reduce((sum, r) => sum + r.patternedMs, 0)

// While a round is played its record is saved with open: true; the next record of
// the same round takes its place.
export function withRound(run, record) {
  const rounds = run.rounds.filter((r) => !r.open)
  const next = { ...run, rounds: [...rounds, record] }
  if (!record.open && record.spec.kind === 'own' && run.size === null) {
    const { size, c0 } = preselectSize(replayRound(record).kites)
    return { ...next, size, c0 }
  }
  return next
}

const KEY = 'breath-controls-test'

// A round cut short by a reload is kept, marked, and flown afresh. After "dizzy"
// there is nothing to carry on with but the results, reload or no reload.
export function loadRun(store = globalThis.localStorage) {
  try {
    const run = JSON.parse(store.getItem(KEY))
    if (run?.v !== 1 || run.rules !== RULES.version) return null
    const rounds = run.rounds.map(({ open, ...r }) => (open ? { ...r, endedBy: r.endedBy ?? 'reload' } : r))
    const dizzy = rounds.some((r) => r.endedBy === 'dizzy')
    return { ...run, rounds, step: dizzy ? stepsOf(run).length - 1 : run.step }
  } catch { return null }
}
export function saveRun(run, store = globalThis.localStorage) {
  try { store.setItem(KEY, JSON.stringify(run)); return true } catch { return false }
}
export function clearRun(store = globalThis.localStorage) {
  try { store.removeItem(KEY) } catch { /* nothing was kept */ }
}
