// What is on screen while the player is playing, worked out from the career's nextStep().
// Pure. The career knows the rounds; this adds the scenes that go before and after them.
//
// A RUN is one stretch of play:
//   { mode: 'today' }                         "fly today's kites", and the first session
//   { mode: 'one', from: { view, args } }     one round picked from a list, the chart or home
//   pending   a step waiting behind a scene

import { nextStep, answersTo, roundFor, questionStep } from '../../career/index.js'

const BEFORE = { 2: 1, 3: 2, heart: 3, 5: 4 }          // the level that has to be closed first

// The scene owed before this step, or null.
//   { type: 'levelClose', level }   a level's teacher hands something over
//   { type: 'levelOpen', level }    a new place or a new idea. level: 2, 3, 'heart', 4, 5, 'nine',
//                                   'lastFlight', 'guided', or 'after': the first day past the ending
export function sceneBefore(state, step) {
  const owed = (what) => !(what in state.seen)
  const close = (level) => (level in state.levels && state.levels[level].complete && owed(`close.${level}`) ? { type: 'levelClose', level } : null)
  const open = (level) => (owed(`open.${level}`) ? { type: 'levelOpen', level } : null)
  if (step.type === 'offer') return close(step.from)
  if (step.type !== 'round') return null
  if (step.script === 'F6') return open('guided')
  if (step.nine) return open('nine')
  if (!(step.level in state.levels) || step.level === 1) return null
  return close(BEFORE[step.level]) ?? open(step.level) ?? (step.row === 'lastFlight' ? open('lastFlight') : null)
}

const withScene = (state, step) => {
  const scene = sceneBefore(state, step)
  return scene ? { step: scene, pending: step } : { step, pending: null }
}

// What may come between a picked round and the place it was picked from.
const OWED = ['ending', 'relayed', 'picks', 'offer', 'cap']

// -> { step, pending }. step is null when the run is over: go back to run.from.
export function advance(state, run) {
  if (run.pending) return withScene(state, freshen(state, run.pending))
  const step = nextStep(state)
  if (run.mode === 'today' && step.type === 'round' && state.ended && state.day.number > state.endedDay && !('open.after' in state.seen)) {
    return { step: { type: 'levelOpen', level: 'after' }, pending: step }
  }
  if (run.mode === 'one' && !OWED.includes(step.type)) return { step: null, pending: null }
  return withScene(state, step)
}

// A step picked from a list. A question left waiting in level 5 comes first (L26).
export function begin(state, step) {
  if (step.type === 'round' && step.level === 5 && state.hut.waiting) return { step: questionStep(state), pending: step }
  return withScene(state, step)
}

// The same row again, for a state that has moved on: a new size, dial or voice.
export function freshen(state, step) {
  if (step.type !== 'round' || !state.rows[step.key]) return step
  return { ...step, ...roundFor(state, step.key, { row: step.row === 'lastFlight' ? step.spec.row : undefined, programme: step.spec.programme }) }
}

// The facts a choice stands for, the scenes above included.
export function factsFor(step, choice, more) {
  if (step.type === 'levelOpen') return [{ type: 'seen', what: `open.${step.level}` }]
  if (step.type === 'levelClose') return [{ type: 'seen', what: `close.${step.level}` }]
  return answersTo(step, choice, more)
}

// Settings the game keeps. They are facts, so they follow the player.
//   control    an id in CONTROLS, or null for the recommended one
//   sound   true, false, or null: not asked yet, and silent
//   bells, breeze   true or false
//   motion     true: less motion
//   voice, captions, dial  RULES_LISTEN.md L8, L27, L9
export const SETTINGS = Object.freeze({ control: null, sound: null, bells: true, breeze: true, motion: false, voice: null, captions: 'off', dial: 'fair' })
export const settingsOf = (state) => ({ ...SETTINGS, ...state.settings })
