// What a round and its recap say, as word ids with their data. Pure.

import { KINDS } from '../../core/index.js'
import { levelOf } from '../../career/index.js'

export const COLOURS = ['rose', 'ochre', 'teal', 'indigo', 'moss', 'rose']
export const colourAt = (slot) => COLOURS[slot % COLOURS.length]
export const HOURS = { shed: 'morning', fence: 'noon', hut: 'overcast', ridge: 'dusk', relay: 'night', home: 'morning' }
// Which way there is open sky.
export const sideOf = (place) => (['hut', 'relay'].includes(place) ? -1 : 1)
const SPEAKS = { kitemaker: 'km', bellkeeper: 'bk', forecaster: 'fc', operator: 'op' }

export const isDaily = (step) => step.key?.startsWith('day.')
export const isFlight = (step) => step.spec.kind === 'flight'
export const isCell = (step) => step.spec.kind === 'cell'
export const isVoiced = (step) => !!step.spec.passages

// Where a round is flown, and who is about.
export function placeOf(step) {
  if (step.nine || isDaily(step)) return 'hut'
  return levelOf(step.level)?.place ?? 'shed'
}
export const teacherOf = (step) => (step.script === 'F2' ? null : step.nine || isDaily(step) ? 'forecaster' : levelOf(step.level)?.who ?? 'kitemaker')

// What the scenery shows besides itself. The yard is empty for the first two kites ever
// flown; then the kite-maker is there, watching. used: kites closed so far.
export function sceneOf(state, step, used = 0) {
  if (step.script === 'F2') return { figures: used < 2 ? [] : ['kitemaker'] }
  return placeOf(step) === 'ridge' && state.ended ? { mast: true } : {}
}

// ── after the round ─────────────────────────────────────────────────────────

const flownWell = (r) => r.slots.filter((m) => m === 'yes' || m === 'held').length

// A level 1 round in numbers: the middle of its kites beside what the rule asks, in one form
// whatever happened, and never how many met it (Y3).
function shapeOf(view, step) {
  if (step.spec.kind !== 'rule') return []
  const { typical, rule } = view
  if (!typical) return []
  const kites = view.kites.filter((k) => k.ended === 'flown')
  const met = kites.filter((k) => k.success).length
  return [['recap.shape', { row: step.row, kite: typical, typical, rule, kites, size: view.size }], ...(met <= 2 ? [['recap.fine']] : [])]
}

// The lines of the recap, as facts. fell: where a voice fell, level 4. answers: the second
// row of marks, for six scenes: { each, k, n }, or null. saved: every kite so far is safely kept.
export function recapOf(view, step, { fell = null, logLine = null, saved = false } = {}) {
  const { spec } = step
  const kind = KINDS[spec.kind]
  const scored = view.kites.filter((k) => k.scored)
  const left = view.kites.length - scored.length
  const lines = []
  const why = { cap: 'cue.round180', time: 'cap.minutes', quick: 'nine.shortDone' }[view.endedBy]
  if (why) lines.push([why])
  const first = step.script === 'F2'
  if (spec.kind === 'own') {
    const { median, why, finished } = view.own ?? {}
    // The first round of all has nothing to meet, and says so by saying nothing more (Y8).
    const short = first ? null : why
    if (view.completed && short === 'few') lines.push(['recap.ownFew', { n: finished }])
    else if (view.completed && median) lines.push([short === 'fast' ? 'recap.ownQuick' : 'recap.own', { median }])
  } else if (spec.kind !== 'rule') lines.push(['recap.plan', { k: flownWell(view), s: scored.length }])
  if (left) lines.push(['recap.left', { n: left }])
  if (!view.completed && !why) lines.push(['recap.early', { n: view.kites.length }])
  if (logLine) lines.push(['relay.logLine', { line: logLine }])
  if (fell) lines.push(fell)

  if (first) return { shape: [], lines, chips: [], small: [], answers: null }

  const chips = []
  const row = step.row
  const named = isCell(step) ? null : row
  if (view.stamp !== null && view.stamp !== undefined && !isCell(step)) {
    if (view.count >= 2) chips.push(['recap.count', { row: named, count: view.count }])
  }
  if (view.newRank && spec.kind !== 'own' && view.count >= 2) chips.push(['recap.rank', { row: named, rank: view.newRank }])
  if (spec.kind === 'own' && view.counts && view.count) chips.push(['recap.explore', { count: view.count }])
  if (spec.kind === 'own' && view.newRank && view.count >= 2) chips.push(['recap.exploreRank', { rank: view.newRank }])
  const small = !kind.earns && spec.kind !== 'own' ? [['recap.noStamp'], ...(saved ? [['recap.saved']] : [])] : []
  if (step.spec.kind === 'rule' && view.typical) small.push(['recap.each'])
  if (view.stamp === null && view.held !== null && view.held !== undefined) small.push(['relay.held'])
  const { answers } = view
  return { shape: shapeOf(view, step), lines, chips, small, answers: answers?.each && answers.of ? { each: answers.each, k: answers.right, n: answers.of } : null }
}

// Where the voice fell in one kite (L37), from whereItFell(). Null when there is nothing to say.
export function fellOf(where, how) {
  if (how === 'faded') return ['relay.fell.cut']
  if (how !== 'finished' || !where) return null
  if (where.turns.includes('pause') && where.turns.includes('out')) return ['relay.fell.both']
  if (where.turns.includes('pause')) return ['relay.fell.turn']
  if (where.endedIn === 'after') return null
  return ['relay.fell', { start: where.startedIn, end: where.endedIn }]
}

export const earnLine = (step) => {
  const who = teacherOf(step)
  return who ? (step.level === 'heart' ? 'earn.heart' : `earn.${SPEAKS[who]}`) : null
}
export const breakLine = (step) => `break.${SPEAKS[teacherOf(step)] ?? 'km'}`

// Of a line, what a screen reader is told as it comes: 'safety' always; 'phase', the four
// ordinary ones that come round with every breath, never; 'say' where no voice is talking (X14).
const SAFETY = ['cue.breatheOut', 'cue.breatheIn', 'cue.letGo', 'cue.held', 'cue.slowDown', 'cue.air', 'cue.airSmall', 'cue.slower', 'cue.slowerSmall', 'nine.quicker.cue']
const PHASE = /^(play\.phase|press\.\w+\.hint)\.(rest|in|pause|out)$/
export const cueKind = (cue) => (!cue ? null : SAFETY.includes(cue[0]) ? 'safety' : PHASE.test(cue[0]) ? 'phase' : 'say')

// ── the one line while breathing ────────────────────────────────────────────

// Two lines at most, one under the other. cueNow is what to do now, and it always stays; the
// note under it is about the breath, and never takes its place (Y9). Both give [id, data] or null.
//   look: session.look(t). way: the control's id. novice: still learning to press.
export function cueNow(look, { way, novice, has }) {
  const press = (slot, or) => (has(`press.${way}.${slot}`) ? `press.${way}.${slot}` : or)
  const wait = `press.${way}.hint.wait`
  switch (look.cue) {
    case 'kiteLetGo': if (look.state === 'wait') return ['cue.held']; break
    case 'beginFirst': return [press('first', wait)]
    case 'breatheOut': case 'breatheIn': case 'letGo': return [`cue.${look.cue}`]
    default:
  }
  // What just went wrong, said at once: a tap, or "breathe in" held with nothing begun (Y2).
  if (look.state === 'wait' && look.tip) return [press(`tip.${look.tip}`, wait)]
  if (look.state === 'wait') return [look.joining ? press('hint.runIn', wait) : wait]
  if (look.state !== 'kite') return null
  const phase = look.phase === 'done' ? 'rest' : look.phase
  return [novice ? `press.${way}.hint.${phase}` : `play.phase.${phase}`]
}
//   first: the first round of all, whose first three kites teach the picture (Y10)
export function noteNow(look, { way, spec, first = false }) {
  const least = look.size === 'small' || !KINDS[spec.kind].sized      // no smaller kite to offer
  switch (look.cue) {
    case 'slowDown': return ['cue.slowDown']
    case 'air': return [least ? 'cue.airSmall' : 'cue.air']
    case 'slower': return [spec.cell?.endsWith('quicker') ? 'nine.quicker.cue' : least ? 'cue.slowerSmall' : 'cue.slower']
    default:
  }
  if (look.state === 'kite' && look.tip) return [`press.${way}.tip.${look.tip}`]
  if (first && look.state === 'kite' && look.used < 3) return [`play.picture.${look.used + 1}`]
  // Once a round, over the second kite's in-breath (S7).
  return KINDS[spec.kind].patterned && look.state === 'kite' && look.used === 1 && look.phase === 'in' ? ['cue.smallBreaths'] : null
}
