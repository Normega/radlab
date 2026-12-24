// The names of things. Other line files use the maps; screens use the ids.

const D8_ROW = {
  own: 'your own kite', even: 'even kite', slow: 'slow kite', longTail: 'long tail', tallTop: 'tall top',
  rightWing: 'right wing', leftWing: 'left wing', square: 'square sail', matched: 'matched set',
  changing: 'changing wind',
}
const LATER = { lastFlight: 'the last flight', wind: "today's wind", heartDay: 'by heart of the day' }
export const ROW = { ...D8_ROW, ...LATER }
export const SIZE = { full: 'full', medium: 'medium', small: 'small' }
export const PART = { rest: 'rest', in: 'in', pause: 'pause', out: 'out' }
export const BREATH = { rest: 'rest', in: 'in-breath', pause: 'pause', out: 'out-breath' }
const D8_PACE = { quicker: 'quicker', yours: 'your pace', slower: 'slower' }
// S12: 'middle' when the 5.0 to 7.3 s limits moved the middle pace off the player's own
export const PACE = { ...D8_PACE, middle: 'middle' }
export const RANK = {
  novice: 'novice', apprentice: 'apprentice', adept: 'adept', expert: 'expert',
  veteran: 'veteran', master: 'master', grandmaster: 'grandmaster',
}
export const TEACHER = {
  kitemaker: 'the kite-maker', bellkeeper: 'the bell-keeper', forecaster: 'the forecaster', operator: 'the radio operator',
}
export const PLACE = {
  shed: 'the shed yard', fence: 'the fence line', hut: 'the weather hut', ridge: 'the ridge', relay: 'the relay hut', home: 'the hill',
}
export const LEVEL = {
  1: 'level 1', 2: 'level 2', nine: 'the nine breaths', 3: 'level 3', heart: 'by heart', 4: 'level 4', 5: 'level 5',
}
export const DAYPART = { morning: 'morning', afternoon: 'afternoon', evening: 'evening' }

const all = (prefix, map, src) =>
  Object.entries(map).map(([key, text]) => [`${prefix}.${key}`, 'label', 'ui', text, src ? { src } : {}])

export default [
  ...all('name.row', D8_ROW, 'd8'),
  ...all('name.row', LATER, 'plan'),
  ...all('name.size', SIZE),
  ...all('name.part', PART, 'kw'),
  ...all('name.breath', BREATH),
  ...all('name.pace', D8_PACE, 'd8'),
  ['name.pace.middle', 'chip', 'ui', PACE.middle],
  ...all('name.rank', RANK, 'norm'),
  ...all('name.who', TEACHER, 'plan'),
  ...all('name.place', PLACE, 'plan'),
  ...all('name.level', LEVEL),
  ...all('name.daypart', DAYPART),
]
