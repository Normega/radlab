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

const flownWell = (r) => r.kites.filter((k) => k.success === true || k.held || k.failed?.[0] === 'answer').length

// The lines of the recap, as facts. fell: where a voice fell, level 4. answers: { k, n }.
export function recapOf(view, step, { fell = null, answers = null, logLine = null } = {}) {
  const { spec } = step
  const kind = KINDS[spec.kind]
  const scored = view.kites.filter((k) => k.scored)
  const left = view.kites.length - scored.length
  const lines = []
  const why = { cap: 'cue.round180', time: 'cap.minutes', quick: 'nine.shortDone' }[view.endedBy]
  if (why) lines.push([why])
  if (spec.kind === 'own') { 
    const { median, why, finished } = view.own ?? {}
    if (view.completed && why === 'few') lines.push(['recap.ownFew', { n: finished }])
    else if (view.completed && median) lines.push([why === 'fast' ? 'recap.ownQuick' : 'recap.own', { median }])
  }
  else lines.push([spec.kind === 'rule' ? 'recap.rule' : 'recap.plan', { k: spec.kind === 'rule' ? scored.filter((k) => k.success).length : flownWell(view), s: scored.length }])
  if (left) lines.push(['recap.left', { n: left }])
  if (!view.completed && !why) lines.push(['recap.early', { n: view.kites.length }])
  if (view.calls?.of) lines.push(['call.recap', { m: view.calls.matched, n: view.calls.of }])
  if (answers?.n) lines.push(['relay.answers', answers])
  if (logLine) lines.push(['relay.logLine', { line: logLine }])
  if (fell) lines.push(fell)

  const chips = []
  const row = step.row
  const named = isCell(step) ? null : row
  if (view.stamp !== null && view.stamp !== undefined && !isCell(step)) {
    if (view.count >= 2) chips.push(['recap.count', { row: named, count: view.count }])
  }
  if (view.newRank && spec.kind !== 'own' && view.count >= 2) chips.push(['recap.rank', { row: named, rank: view.newRank }])
  if (spec.kind === 'own' && view.counts && view.count) chips.push(['recap.explore', { count: view.count }])
  if (spec.kind === 'own' && view.newRank && view.count >= 2) chips.push(['recap.exploreRank', { rank: view.newRank }])
  const small = !kind.earns && spec.kind !== 'own' ? [['recap.noStamp']] : []
  if (view.stamp === null && view.held !== null && view.held !== undefined) small.push(['relay.held'])
  return { lines, chips, small }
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

// ── the one line while breathing ────────────────────────────────────────────

// look: session.look(t). way: the control's id. novice: still learning to press.
// -> [id, data], or null
export function cueNow(look, { way, novice, has, spec }) {
  const press = (slot, or) => (has(`press.${way}.${slot}`) ? `press.${way}.${slot}` : or)
  const quicker = spec.cell?.endsWith('quicker')
  const least = look.size === 'small' || !KINDS[spec.kind].sized      // no smaller kite to offer
  switch (look.cue) {
    case 'slowDown': return ['cue.slowDown']
    case 'air': return [least ? 'cue.airSmall' : 'cue.air']
    case 'slower': return [quicker ? 'nine.quicker.cue' : least ? 'cue.slowerSmall' : 'cue.slower']
    case 'kiteLetGo': return look.state === 'wait' ? ['cue.held'] : null
    case 'beginFirst': return [press('first', `press.${way}.hint.wait`)]
    case null: case undefined: case 'joinOut': break
    default: if (has(`cue.${look.cue}`)) return [`cue.${look.cue}`]
  }
  if (look.state === 'wait') {
    if (look.joining) return [press('hint.runIn', `press.${way}.hint.wait`)]
    return [`press.${way}.hint.wait`]
  }
  if (look.state !== 'kite') return null
  const phase = look.phase === 'done' ? 'rest' : look.phase
  // Once a round, over the second kite's in-breath (S7). The lit pad still says what to press.
  if (KINDS[spec.kind].patterned && look.used === 1 && phase === 'in') return ['cue.smallBreaths']
  return [novice ? `press.${way}.hint.${phase}` : `play.phase.${phase}`]
}
