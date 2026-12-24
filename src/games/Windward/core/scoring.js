// Did a kite succeed, and did a round? Pure functions over the kites input.js makes.
//
// A ROUND SPEC says what a round asks for:
//   { kind: 'own' }                no plan and no rule: breathe as you like
//   { kind: 'rule', row }          a level 1 shape at your own pace (RULE_ROWS)
//   { kind: 'plan', row }          a plan, with the bead (the names in RULES.plans)
//   { kind: 'wind', plans }        a plan for each of the six kites, with the bead
//   { kind: 'guided', row }        as plan, and it can never be earned
//   { kind: 'hidden', row|plans }  as plan or wind, the kite out of sight until it is called
//   { kind: 'heart', row }         a plan from memory: no bead once the round begins
//   { kind: 'lastflight', row }    from memory and out of sight
//   { kind: 'cell', cell, plan }   one of the nine breaths: its own four numbers, no size
//   { kind: 'flight', cell, plan, rounds }  the same breath, never earned; one round or two
//   { kind: 'through', row|plans }  as hidden, with a voice playing (level 4)
//   { kind: 'listen', row|plans, programme, gated }   and questions afterwards (level 5):
//       'frames' one on each kite's passage, 'serial' one on the round, which holds the
//       round back when it is gated
// plans holds names, at the size in use, or four numbers each. slots: a round of another
// length (the first session's single kite). The size in use is carried by each kite.

import { RULES, PARTS, SIZES, RULE_ROWS, planOf, wholeOf } from './rules.js'
import { inDoubt } from './input.js'

// Kitewright's tolerance, in ms: 20% of the target, and never under 0.6 s.
export const tolFor = (target) =>
  target > 0 ? Math.max(RULES.tol.floor, Math.round(RULES.tol.share * target)) : RULES.tol.zero

export const isLonger = (a, b) => a >= RULES.longer.ratio * b && a - b >= RULES.longer.gap
export const isEqual = (a, b) => Math.abs(a - b) <= tolFor(Math.max(a, b))

// ghost: when the plan's outline may be seen. watch: the bead runs the plan once first.
// hidden: the kite waits for a call. floor: kites under RULES.cell.wholeMin never count.
const kind = (more) => Object.freeze({
  patterned: true, bead: true, ghost: 'always', watch: false, hidden: false, earns: true, sized: true, floor: false, asks: false, ...more,
})
export const KINDS = Object.freeze({
  own: kind({ patterned: false, bead: false, ghost: 'never', earns: false }),
  rule: kind({ bead: false, ghost: 'never' }),
  plan: kind(),
  wind: kind(),
  guided: kind({ earns: false }),
  hidden: kind({ hidden: true }),
  heart: kind({ bead: false, ghost: 'after', watch: true }),
  lastflight: kind({ bead: false, ghost: 'after', watch: true, hidden: true }),
  cell: kind({ sized: false, floor: true }),
  flight: kind({ sized: false, floor: true, earns: false }),
  through: kind({ hidden: true }),
  listen: kind({ hidden: true, asks: true }),
})

export const slotsOf = (spec) => spec.slots ?? RULES.SLOTS_PER_ROUND * (spec.rounds ?? 1)

// The name of the plan a kite in this slot flies, or null.
export const rowFor = (spec, slot = 0) => spec.plans?.[slot] ?? spec.row ?? spec.cell ?? null

// The plan for a slot (0 is the first) at this size, or null. Throws on a spec that
// makes no sense.
export function planFor(spec, size, slot = 0) {
  if (!KINDS[spec.kind]) throw new Error(`windward: no round kind ${spec.kind}`)
  if (spec.kind === 'own') return null
  if (spec.kind === 'rule') {
    if (!RULE_ROWS.includes(spec.row)) throw new Error(`windward: no rule ${spec.row}`)
    return null
  }
  if (spec.rounds > 1 && spec.kind !== 'flight') throw new Error(`windward: a ${spec.kind} round is flown alone`)
  if (spec.plan) return spec.plan
  if (spec.plans && spec.plans.length < slotsOf(spec)) throw new Error(`windward: a ${spec.kind} round needs a plan for every kite`)
  const plan = spec.plans ? spec.plans[Math.min(slot, spec.plans.length - 1)] : spec.row
  return typeof plan === 'object' && plan ? plan : planOf(plan, size)
}

const isFinished = (kite) => kite.ended === 'flown'

// Logs from before results named their rules were scored by these.
export const FIRST_RULES = 'windward-1'
const LONG_RESTS = [FIRST_RULES, 'windward-2']         // a pause or rest had to last 0.3 s

// The names of the clean-kite limits this kite is outside; empty when it is clean.
export function uncleanBy(kite, rules = RULES.version) {
  if (!isFinished(kite)) return ['unfinished']
  const { clean } = RULES
  const partMin = LONG_RESTS.includes(rules) ? clean.partMinWas : clean.partMin
  const out = []
  for (const p of PARTS) {
    const breath = p === 'in' || p === 'out'
    if (kite[p] < (breath ? clean.breathMin : partMin)) out.push(`${p}Short`)
    if (kite[p] > (breath ? clean.breathMax : clean.stillMax)) out.push(`${p}Long`)
  }
  if (wholeOf(kite) < clean.wholeMin) out.push('wholeShort')
  return out
}

const shape = {
  even: (k) => isEqual(k.in, k.out),
  slow: (k, before, rules) => wholeOf(k) >= RULES.slowWhole[k.size] && (rules === FIRST_RULES || wholeOf(k) <= RULES.slowTop),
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
export function relationsOf(kite, before = null, rules = RULES.version) {
  const clean = uncleanBy(kite, rules).length === 0
  const rows = RULE_ROWS.map((id) => [id, id === 'matched' && !before ? null : clean && shape[id](kite, before, rules)])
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

// Following one of the nine breaths (draft 8 §8a): it fits, it has the plan's shape and
// not another's, and it is not too short to count.
export function followOf(kite, plan) {
  const fit = fitOf(kite, plan)
  if (!isFinished(kite)) return fit
  const even = isEqual(kite.in, kite.out)
  const shaped = plan.in === plan.out ? even : !even && (kite.out > kite.in) === (plan.out > plan.in)
  const short = isShort(kite)
  return { ...fit, fit: fit.fit && shaped && !short, off: [...fit.off, ...(shaped ? [] : ['shape']), ...(short ? ['short'] : [])] }
}
export const isShort = (kite) => isFinished(kite) && wholeOf(kite) < RULES.cell.wholeMin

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
//   held       listening rounds: it fits, and the answer to its question is to come
//   fit        listening rounds: it fits, whatever was answered
// marks is the window: scored kites since the round began or the size last changed.
// hopes is the same with every held kite taken as a success. earned is null for a round
// that cannot earn: own, guided, flight. earnedSlot is the kite that did it, from 0.
// heldSlot is the kite that did it if the answers still to come are right (L21).
// answers: { [slot]: { right }, round: { right } }, for listening rounds.
// rules: the version the kites were flown under.
export function judgeRound(spec, kites, answers = {}, rules = RULES.version) {
  let before = null
  let size = kites[0]?.size
  let marks = []
  let hopes = []
  let earnedSlot = null
  let heldSlot = null
  const { floor, asks, earns } = KINDS[spec.kind]
  const each = asks && spec.programme !== 'serial'     // a question for every kite
  const judged = kites.map((kite, slot) => {
    if (kite.size !== size) { size = kite.size; marks = []; hopes = [] }
    const relations = relationsOf(kite, before, rules)
    const plan = planFor(spec, kite.size, slot)
    let success = null
    let held = false
    let failed = []
    if (plan) {
      const fit = floor ? followOf(kite, plan) : fitOf(kite, plan)
      success = fit.fit
      failed = fit.off
      if (each && success) {
        if (!answers[slot]) { success = null; held = kite.scored }
        else if (!answers[slot].right) { success = false; failed = ['answer'] }
      }
    } else if (spec.kind === 'rule') {
      success = relations[spec.row]
      failed = uncleanBy(kite, rules)
      if (success === false && failed.length === 0) failed = ['shape']
    }
    if (!kite.scored) success = null
    if (isFinished(kite)) before = kite
    if (success !== null) marks.push(success)
    if (success !== null || held) hopes.push(success !== false)
    if (success !== null && earns && earnedSlot === null && earnedAt(marks) >= 0) earnedSlot = slot
    if (earns && heldSlot === null && earnedAt(hopes) >= 0) heldSlot = slot
    return { ...kite, success, failed: success === true ? [] : failed, relations, ...(held && { held }), ...(asks && { fit: kite.scored ? held || success === true || failed[0] === 'answer' : null }) }
  })
  if (spec.gated && !answers.round?.right) {
    earnedSlot = null
    if (answers.round) heldSlot = null
  }
  if (earnedSlot !== null) heldSlot = null
  return { kites: judged, marks, hopes, earned: earns ? earnedSlot !== null : null, earnedSlot, heldSlot }
}

// What each slot of the round shows (R68), from judged kites: 'yes' | 'no' | 'dash' for
// one closed unscored | 'held' | 'first' for the matched set's first kite, which sets the
// shape | null for one not flown. In an own round a finished kite is 'yes'. In a listening
// round this is the fit alone; the answers have a row of their own (answersOf).
export function slotMarks(spec, judged) {
  const of = (k) => !k ? null : !k.scored ? 'dash' : k.held ? 'held' : (k.fit ?? k.success) !== null ? ((k.fit ?? k.success) ? 'yes' : 'no')
    : spec.kind === 'own' ? 'yes' : 'first'
  return Array.from({ length: slotsOf(spec) }, (_, n) => of(judged[n]))
}

// Listening rounds: what became of the questions, or null for any other round.
//   each    one for each slot: 'right' | 'missed' | 'waiting' | null where nothing is asked.
//           null instead of a list when the round has one question
//   round   the same for a story's one question, or null
//   right, of   how many were right, of those answered
export function answersOf(spec, judged, answers = {}) {
  if (!KINDS[spec.kind].asks) return null
  const said = (a) => (a.right ? 'right' : 'missed')
  const story = spec.programme === 'serial'
  const each = story ? null : Array.from({ length: slotsOf(spec) }, (_, n) => (answers[n] ? said(answers[n]) : judged[n]?.scored ? 'waiting' : null))
  const round = !story ? null : answers.round ? said(answers.round) : judged.length ? 'waiting' : null
  const all = each ?? [round]
  const right = all.filter((a) => a === 'right').length
  return { each, round, right, of: right + all.filter((a) => a === 'missed').length }
}

// A round's typical kite: the middle of each part over its finished kites, in ms, and how
// many those were. null when none was finished.
export function typicalOf(kites) {
  const finished = kites.filter(isFinished)
  if (!finished.length) return null
  const middle = Object.fromEntries(PARTS.map((p) => [p, median(finished.map((k) => k[p]))]))
  return { ...middle, whole: median(finished.map(wholeOf)), kites: finished.length }
}

// The rule's own numbers at a size, in ms, to stand beside the typical kite. The allowances
// that grow with the breath are worked out for that kite.
//   own { least }   slow { least, most }   even { allowed }   square { min, max, allowed }
//   longTail, tallTop, rightWing, leftWing { long, short, ratio, gap }
//   matched { allowed: by part }   a plan { plan, allowed: by part }
// null when there is no one rule: a plan for every kite.
export function numbersOf(spec, size, typical = null) {
  const by = (parts) => Object.fromEntries(PARTS.map((p) => [p, tolFor(parts[p])]))
  if (spec.kind === 'own') return { row: 'own', least: RULES.OWN_MIN_MEDIAN_S * 1000 }
  if (spec.kind !== 'rule') {
    if (spec.plans) return null
    const plan = planFor(spec, size)
    return { row: spec.row ?? spec.cell, plan, allowed: by(plan) }
  }
  const { row } = spec
  const longer = (long, short) => ({ row, long, short, ...RULES.longer })
  switch (row) {
    case 'slow': return { row, least: RULES.slowWhole[size], most: RULES.slowTop }
    case 'even': return { row, allowed: typical && tolFor(Math.max(typical.in, typical.out)) }
    case 'square': return { row, ...RULES.square, allowed: typical && tolFor(Math.max(...PARTS.map((p) => typical[p]))) }
    case 'longTail': return longer('out', 'in')
    case 'tallTop': return longer('in', 'out')
    case 'rightWing': return longer('pause', 'rest')
    case 'leftWing': return longer('rest', 'pause')
    default: return { row, allowed: typical && by(typical) }
  }
}

// R85: how many calls agreed with the kite, out of the scored kites that were called.
// null for a round with no calls.
export function callsOf(spec, judged) {
  if (!KINDS[spec.kind].hidden) return null
  const called = judged.map((k, slot) => ({ k, slot })).filter(({ k }) => k.scored && k.call)
  const fits = (k) => k.success === true || !!k.held || k.failed[0] === 'answer'
  const slots = called.filter(({ k }) => (k.call >= RULES.callMin) === fits(k)).map(({ slot }) => slot)
  return { matched: slots.length, of: called.length, slots }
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
