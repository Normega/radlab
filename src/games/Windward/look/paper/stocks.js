// Paper stocks. An hour of the day is a different set of papers, never a lighting effect.
// Panels stay cream at every hour so the one dark ink always reads.

export const INK = '#262a3d'
export const CREAM = '#f6efe0'
export const PENCIL = '#5d6070'      // a plan: 5.6 to 1 on cream
export const PLUM = '#93285c'        // the stamp ink and the focus ring
export const TRACING = '#e7ebe6'     // the sheet laid over a hidden kite

export const HOURS = ['morning', 'noon', 'overcast', 'dusk', 'night']

// sky runs top to horizon, land runs far to near.
export const STOCKS = {
  morning: {
    page: '#e9dfc6', onPage: INK, dark: false,
    sky: ['#b6d0da', '#cfe0e2', '#e0eae5'],
    land: ['#b3cba6', '#96b888', '#74a06e', '#58825a'],
    field: '#e4b94f', cloud: '#f3eddd', sun: '#eebf5e', wood: '#b9855a', roof: '#9a4a3c',
  },
  noon: {
    page: '#eee2bf', onPage: INK, dark: false,
    sky: ['#9cc6de', '#bbd9e7', '#d8e9ea'],
    land: ['#bcd392', '#9fc177', '#7da862', '#5e8c51'],
    field: '#efc955', cloud: '#f8f3e6', sun: '#f6d267', wood: '#c08f5f', roof: '#a5523f',
  },
  overcast: {
    page: '#dedbd0', onPage: INK, dark: false,
    sky: ['#b3bbc1', '#c8cecf', '#dadedb'],
    land: ['#a8b6a6', '#8fa390', '#768e7d', '#5e7669'],
    field: '#c9b67a', cloud: '#e9e8e0', sun: '#eceadf', wood: '#a48a70', roof: '#85574e',
  },
  dusk: {
    page: '#d9c3bb', onPage: INK, dark: false,
    sky: ['#8580ad', '#d59a99', '#f2c690'],
    land: ['#a08fa3', '#807a9a', '#646489', '#4b4d74'],
    field: '#d99a5b', cloud: '#f1d9c9', sun: '#ec8a5c', wood: '#8f6a62', roof: '#74404a',
  },
  night: {
    page: '#2a3050', onPage: CREAM, dark: true,
    sky: ['#222743', '#2c3355', '#3a4368'],
    land: ['#34415f', '#2c3753', '#252e47', '#1e263c'],
    field: '#4a5478', cloud: '#4b5479', sun: '#efe6c8', wood: '#4a4560', roof: '#3b3350',
  },
}

// One hue, light to deep; the name is always written on the badge.
export const RANKS = {
  novice: { fill: '#ffe7ef', edge: '#f2a3c1', text: INK },
  apprentice: { fill: '#fcc6da', edge: '#fcc6da', text: INK },
  adept: { fill: '#f2a3c1', edge: '#f2a3c1', text: INK },
  expert: { fill: '#e47aa6', edge: '#e47aa6', text: INK },
  veteran: { fill: '#bc467c', edge: '#bc467c', text: '#ffffff' },
  master: { fill: '#93285c', edge: '#93285c', text: '#ffffff' },
  grandmaster: { fill: '#60183b', edge: '#60183b', text: '#ffffff' },
}

// Layered shadows: one tight where the paper touches, one wide where it lifts.
export const SHADOWS = {
  flat: [{ dx: 0, dy: 1, blur: 1.5, alpha: 0.22 }],
  near: [{ dx: 0, dy: 1, blur: 1.5, alpha: 0.2 }, { dx: 1, dy: 4, blur: 9, alpha: 0.16 }],
  lifted: [{ dx: 0, dy: 1, blur: 2, alpha: 0.2 }, { dx: 2, dy: 8, blur: 16, alpha: 0.2 }],
}
