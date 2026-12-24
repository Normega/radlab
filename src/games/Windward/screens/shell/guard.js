// What the page writes because of what it reads must not be able to go round in a circle.

// Lets a correction of a wrong clock through once a page, and once more after each restore,
// whatever is asked for. outside: how many facts came from somewhere other than this page's
// own writing, so its own answer never counts as news. Never more than three in all, because
// two tabs could otherwise answer each other.
export function createCorrections({ most = 3 } = {}) {
  let written = 0
  let seen = null
  return {
    due(clock, outside) {
      if (!clock || written >= most || outside === seen) return false
      written++
      seen = outside
      return true
    },
  }
}

// The same note about a kite in the air is settled once, even if it cannot be taken away.
export function createNotes() {
  let last = null
  return {
    due(note) {
      const text = note && JSON.stringify(note)
      if (!text || text === last) return false
      last = text
      return true
    },
  }
}
