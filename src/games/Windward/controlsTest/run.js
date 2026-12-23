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
export const lastStep = (run) => stepsOf(run).length - 1

export function newRun({ order, quick, day }) {
  return { v: 2, rules: RULES.version, order, quick, day, step: 0, size: null, c0: null, answers: {}, rounds: [], ended: null }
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

// The test stops here, and only the results are left. how: 'dizzy' | 'stop' | 'limit'.
// at: what was on screen.
export const endRun = (run, how, at) => ({ ...run, ended: run.ended ?? { how, at }, step: lastStep(run) })

const KEY = 'breath-controls-test'
const DIZZY_KEY = 'breath-controls-dizzy'

// After a reload: a round that had finished counts as finished, though the page had
// not moved on. One cut short is kept, marked, and flown afresh.
export function loadRun(store = globalThis.localStorage) {
  try {
    const run = JSON.parse(store.getItem(KEY))
    if (run?.v !== 2 || run.rules !== RULES.version) return null
    const open = run.rounds.find((r) => r.open)
    if (!open) return run
    const { open: _, ...record } = open
    const whole = withRound(run, { ...record, endedBy: record.endedBy ?? 'reload' })
    if (record.endedBy === null) return { ...whole, size: run.size, c0: run.c0 }
    if (record.endedBy === 'dizzy' || record.endedBy === 'stop') return endRun(whole, record.endedBy, 'round')
    return { ...whole, step: run.step + 1 }
  } catch { return null }
}
export function saveRun(run, store = globalThis.localStorage) {
  try { store.setItem(KEY, JSON.stringify(run)); return true } catch { return false }
}
export function clearRun(store = globalThis.localStorage) {
  try { store.removeItem(KEY) } catch { /* nothing was kept */ }
}

const twoDigits = (list) => list.map((n) => String(n).padStart(2, '0')).join('-')
export const dateOf = (d) => twoDigits([d.getFullYear(), d.getMonth() + 1, d.getDate()])

// "Dizzy or short of air" closes the test on this device for the rest of the day. The
// day turns at 04:00, so pressing it just before midnight is not undone at midnight.
// Clearing the results does not clear it, and a clock set back does not either.
const gameDay = (now) => dateOf(new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() - RULES.DAY_TURNS_AT))
let dizzyHere = null                                   // for a browser that keeps nothing
export function markDizzy(now = new Date(), store = globalThis.localStorage) {
  dizzyHere = gameDay(now)
  try { store.setItem(DIZZY_KEY, dizzyHere) } catch { /* it still holds until the page is closed */ }
}
export function isDizzyDay(now = new Date(), store = globalThis.localStorage) {
  let kept = null
  try { kept = store.getItem(DIZZY_KEY) } catch { /* nothing was kept */ }
  const today = gameDay(now)
  return [kept, dizzyHere].some((day) => day !== null && day >= today)
}
// For our own testing: ?reset, and only on this computer's own server.
export const mayReset = (hostname) => ['localhost', '127.0.0.1', '[::1]'].includes(hostname)
export function resetAll(store = globalThis.localStorage) {
  dizzyHere = null
  clearRun(store)
  try { store.removeItem(DIZZY_KEY) } catch { /* nothing was kept */ }
}
