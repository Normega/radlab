// The ladder: which rows each level has, in the order they are suggested (R20: order list
// 0), which are core, and what opens what. A row's key is its level and its name: '1.even',
// '2.changing', 'heart.lastFlight'. Two more rows belong to the board: 'day.wind' and
// 'day.heartDay'.

const PLANS = { core: ['even', 'longTail', 'square', 'changing'], more: ['tallTop', 'rightWing', 'leftWing'] }

// kind: the core round its rows are flown as. after: the level whose core rows open it.
// place, who: where it is and who teaches it.
export const LEVELS = Object.freeze([
  { id: 1, kind: 'rule', after: null, place: 'shed', who: 'kitemaker', core: ['own', 'even', 'slow', 'longTail', 'tallTop', 'square'], more: ['rightWing', 'leftWing', 'matched'] },
  { id: 2, kind: 'plan', after: 1, place: 'fence', who: 'bellkeeper', ...PLANS },
  { id: 3, kind: 'hidden', after: 2, place: 'hut', who: 'forecaster', ...PLANS },
  { id: 'heart', kind: 'heart', after: 3, place: 'ridge', who: 'kitemaker', core: ['even', 'longTail', 'square', 'lastFlight'], more: PLANS.more },
  { id: 4, kind: 'through', after: 'ending', place: 'relay', who: 'operator', ...PLANS },
  { id: 5, kind: 'listen', after: 4, place: 'relay', who: 'operator', ...PLANS },
].map((l) => Object.freeze({ ...l, rows: Object.freeze([...l.core, ...l.more]) })))

export const CORE_PLANS = Object.freeze(['even', 'longTail', 'square'])
export const levelOf = (id) => LEVELS.find((l) => l.id === id || String(l.id) === String(id)) ?? null
export const levelAfter = (id) => LEVELS.find((l) => l.after === id) ?? null
export const keyOf = (level, row) => `${level}.${row}`
export const DAILY_KEYS = Object.freeze(['day.wind', 'day.heartDay'])
export const ROW_KEYS = Object.freeze(LEVELS.flatMap((l) => l.rows.map((row) => keyOf(l.id, row))))

export function partsOf(key) {
  const dot = key.indexOf('.')
  const level = levelOf(key.slice(0, dot))
  return { level, row: key.slice(dot + 1), core: !!level?.core.includes(key.slice(dot + 1)) }
}
// The rows that open a row inside its own level, or none.
export const needsOf = (key) => {
  const { level, row } = partsOf(key)
  return row === 'changing' || row === 'lastFlight' ? CORE_PLANS.map((r) => keyOf(level.id, r)) : []
}
