// Every line a player reads. say(id, data) returns a string; nothing else here
// writes a sentence. Pure: no clock, no storage, no randomness. A line seen often
// has variants, picked by data.seed (any whole number the caller holds steady for
// as long as the line should stay the same: the day, the round, the kite).
//
// A line is [id, place, by, text, opts]:
//   place  where it sits, which sets its length limit (LIMITS in lint.js)
//   by     who says it: km kite-maker, bk bell-keeper, fc forecaster, op radio
//          operator, sign (a card or notice), ui (a button or label)
//   text   a string with {slots}, a list of variants, or a function of data
//   opts   src: whose words they are, when not the writer's ('norm', 'd8', 'kw',
//          'plan'): such lines are fixed and never edited here.
//          eg: sample data. pair: a second sample on the other side of the rule.

import { fill } from './fmt.js'
import names, { ROW } from './lines/names.js'
import start from './lines/start.js'
import press from './lines/press.js'
import play from './lines/play.js'
import levels from './lines/levels.js'
import weather from './lines/weather.js'
import listen from './lines/listen.js'
import account from './lines/account.js'

export const GROUPS = { names, start, press, play, levels, weather, listen, account }
export const TITLE = 'windward'
export const WHO = { km: 'kitemaker', bk: 'bellkeeper', fc: 'forecaster', op: 'operator', sign: null, ui: null }

const table = new Map()
for (const [group, lines] of Object.entries(GROUPS)) {
  for (const [id, place, by, text, opts = {}] of lines) {
    if (table.has(id)) throw new Error(`windward words: "${id}" is written twice`)
    table.set(id, { id, group, place, by, text, ...opts })
  }
}

export const has = (id) => table.has(id)
export const ids = () => [...table.keys()]
export const line = (id) => table.get(id) ?? null
export const variants = (id) => (Array.isArray(table.get(id)?.text) ? table.get(id).text.length : 1)
// the teacher who says a line, as <Teacher who> takes it, or null
export const speaker = (id) => WHO[table.get(id)?.by] ?? null

export function say(id, data = {}) {
  const entry = table.get(id)
  if (!entry) return `[${id}]`
  let text = entry.text
  if (Array.isArray(text)) {
    const n = Number.isFinite(data.seed) ? Math.abs(Math.trunc(data.seed)) : 0
    text = text[n % text.length]
  }
  if (typeof text === 'function') return text(data)
  if (!text.includes('{')) return text
  // {rowName} is the name of data.row, so a caller passes the engine's id
  return fill(text, ROW[data.row] ? { rowName: ROW[data.row], ...data } : data)
}

// several ids at once, for a card
export const sayAll = (list, data) => list.map((id) => say(id, data))

export { SCRIPT } from './order.js'
export { CONTROL_IDS, howSteps } from './lines/press.js'
import { padWords as pads } from './lines/press.js'
export const padWords = (control) => pads(control, say)
export { factLine, fitLine } from './lines/play.js'
