// Did a kite succeed, and did a round? Pure functions over the kites input.js makes.
//
// A ROUND SPEC says what a round asks for:
//   { kind: 'own' }           no plan and no rule: breathe as you like
//   { kind: 'rule', row }     a level 1 shape at your own pace (RULE_ROWS)
//   { kind: 'plan', row }     a plan, with the bead (the names in RULES.plans)
//   { kind: 'heart', row }    a plan from memory: no bead once the round begins
// The size in use is carried by each kite. More kinds (RULES_OPEN_PLAY.md R1) come later.

import { RULES, PARTS, SIZES, RULE_ROWS, planOf, wholeOf } from './rules.js'
import { inDoubt } from './input.js'

// Kitewright's tolerance, in ms: 20% of the target, and never under 0.6 s.
export const tolFor = (target) =>
  target > 0 ? Math.max(RULES.tol.floor, Math.round(RULES.tol.share * target)) : RULES.tol.zero

export const isLonger = (a, b) => a >= RULES.longer.ratio * b && a - b >= RULES.longer.gap
export const isEqual = (a, b) => Math.abs(a - b) <= tolFor(Math.max(a, b))

export const KINDS = {
  own: { patterned: false, bead: false },
  rule: { patterned: true, bead: false },
  plan: { patterned: true, bead: true },
  heart: { patterned: true, bead: false },
}
// The plan a round follows at this size, or null. Throws on a spec that makes no sense.
export function planFor(spec, size) {
  if (!KINDS[spec.kind]) throw new Error(`windward: no round kind ${spec.kind}`)
  if (spec.kind === 'rule' && !RULE_ROWS.includes(spec.row)) throw new Error(`windward: no rule ${spec.row}`)
  return spec.kind === 'plan' || spec.kind === 'heart' ? planOf(spec.row, size) : null
}

const isFinished = (kite) => kite.ended === 'flown'

// The names of the clean-kite limits this kite is outside; empty when it is clean.
export function uncleanBy(kite) {
  if (!isFinished(kite)) return ['unfinished']
  const { clean } = RULES
  const out = []
  for (const p of PARTS) {
    const breath = p === 'in' || p === 'out'
    if (kite[p] < (breath ? clean.breathMin : clean.partMin)) out.push(`${p}Short`)
    if (kite[p] > (breath ? clean.breathMax : clean.stillMax)) out.push(`${p}Long`)
  }
  if (wholeOf(kite) < clean.wholeMin) out.push('wholeShort')
  return out
}

const shape = {
  even: (k) => isEqual(k.in, k.out),
  slow: (k) => wholeOf(k) >= RULES.slowWhole[k.size],
  longTail: (k) => isLonger(k.out, k.in),
  tallTop: (k) => isLonger(k.in, k.out),
  rightWing: (k) => isLonger(k.pause, k.rest),
  leftWing: (k) => isLonger(k.rest, k.pause),
  square: (k) => {
    const all = PARTS.map((p) => k[p])
    const { min, max } = RULES.square
    return all.every((ms) => ms >= min && ms <= max) && isEqual(Math.max(...all), Math.min(...all))
  },
  matched: (k, before) => PARTS.every((p) => Math.abs(k[p] - before[p]) <= tolFor(before[p])),
}

// Every level 1 relation for one kite, whatever was asked for, and whether it is
// clean. `matched` is null until there is a kite before it to match.
export function relationsOf(kite, before = null) {
  const clean = uncleanBy(kite).length === 0
  const rows = RULE_ROWS.map((id) => [id, id === 'matched' && !before ? null : clean && shape[id](kite, before)])
  return { clean, ...Object.fromEntries(rows) }
}

// Level 2's fit: every part within tolerance of the plan, and in and out not rushed.
export function fitOf(kite, plan) {
  if (!isFinished(kite)) return { fit: false, fast: false, off: ['unfinished'], err: null }
  const err = Object.fromEntries(PARTS.map((p) => [p, kite[p] - plan[p]]))
  const off = PARTS.filter((p) => Math.abs(err[p]) > tolFor(plan[p]))
  const fast = kite.in + kite.out < RULES.fast * (plan.in + plan.out) && wholeOf(kite) < RULES.fast * wholeOf(plan)
  return { fit: !fast && off.length === 0, fast, off: fast ? [...off, 'fast'] : off, err }
}

// 4 of the last 5, inside one round. Returns the place of the kite that earned it,
// or -1. Once earned it stays earned, so later kites cannot undo it.
export function earnedAt(marks) {
  const { last, need } = RULES.window
  for (let i = 0; i < marks.length; i++) {
    const recent = marks.slice(Math.max(0, i - last + 1), i + 1)
    if (recent.filter(Boolean).length >= need) return i
  }
  return -1
}

export function canStillEarn(marks, left) {
  return earnedAt([...marks, ...Array(Math.max(0, left)).fill(true)]) >= 0
}

// Judge a round's kites. Each comes back with
//   success    true, false, or null when it does not enter the window. In an own
//              round it is always null: there is nothing to meet or miss
//   failed     why not: part names for a plan, clean limits or 'shape' for a rule
//   relations  every level 1 relation, and clean
// marks is the window: scored kites since the round began or the size last changed.
// earned is null for an own round (RULES_OPEN_PLAY.md N3 is not answered).
export function judgeRound(spec, kites) {
  let before = null
  let size = kites[0]?.size
  let marks = []
  let earned = false
  const judged = kites.map((kite) => {
    if (kite.size !== size) { size = kite.size; marks = [] }
    const relations = relationsOf(kite, before)
    const plan = planFor(spec, kite.size)
    let success = null
    let failed = []
    if (plan) {
      const fit = fitOf(kite, plan)
      success = fit.fit
      failed = fit.off
    } else if (spec.kind === 'rule') {
      success = relations[spec.row]
      failed = uncleanBy(kite)
      if (success === false && failed.length === 0) failed = ['shape']
    }
    if (!kite.scored) success = null
    if (isFinished(kite)) before = kite
    if (success !== null) {
      marks.push(success)
      earned ||= earnedAt(marks) >= 0
    }
    return { ...kite, success, failed: success === true ? [] : failed, relations }
  })
  return { kites: judged, marks, earned: spec.kind === 'own' ? null : earned }
}

export const median = (list) => {
  if (!list.length) return null
  const s = [...list].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

// An own round has no result, only a pace. Whole breaths run from begin to the end of
// the out-breath, so easy breathing before begin is not in them. Kites in doubt are left
// out and counted: half a breath, or two in one, says nothing about pace.
export const isOneBreath = (kite) => isFinished(kite) && !inDoubt(kite)
export const leftOut = (kites) => kites.filter((k) => isFinished(k) && inDoubt(k)).length

export function ownPace(kites) {
  const wholes = kites.filter(isOneBreath).map(wholeOf)
  const under = (ms) => wholes.filter((w) => w < ms).length
  return {
    kites: wholes.length,
    leftOut: leftOut(kites),
    medianWhole: median(wholes),
    underFloor: under(RULES.clean.wholeMin),            // 4.0 s
    underOwnMin: under(RULES.OWN_MIN_MEDIAN_S * 1000),  // 3.0 s
  }
}

// The size to start from: the largest whose even kite lasts at most twice C0, the
// median whole breath of own kites 2 to 6. A preselect, never a lock.
export function preselectSize(ownKites) {
  const { size } = RULES
  const used = ownKites.slice(size.firstKite - 1).filter(isOneBreath)
  const c0 = median(used.map(wholeOf))
  if (used.length < size.minKites) return { size: size.fallback, c0, kites: used.length }
  const at = c0 >= size.fullFrom ? 0 : c0 >= size.mediumFrom ? 1 : 2
  return { size: SIZES[at], c0, kites: used.length }
}
