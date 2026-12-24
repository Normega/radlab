// Two counts kept beside a round, for every control.
//
// A run is breathing along with the game, whether or not a kite comes of it: it opens at
// the first press and is over once nothing more has come of it. The engine adds up the
// time and holds it to the limits (F3 in the rule fixes); this only says when.
//
// A try is a go at a kite that ended without one. Two in a row and the page should say
// how to press (howTo); six and the round pauses until the page lets go (F5). A second
// way in straight after the first is already two holds with no kite (Y2).

export const TRIES = { howTo: 2, pause: 6 }

export function createTries(round) {
  let running = false
  let count = 0
  let twice = false
  return {
    get running() { return running },
    get howTo() { return twice || count >= TRIES.howTo },
    get paused() { return count >= TRIES.pause },
    open(t) {
      if (running || round.over) return
      running = true
      round.run(t)
    },
    end(t) {
      if (!running) return
      running = false
      round.runEnd(t)
    },
    miss() { count++ },
    again() { count++; twice = true },
    clear() { count = 0; twice = false },
  }
}

// Cues about the breath itself come before cues about pressing.
export const BREATH_CUES = ['slowDown', 'air', 'slower']
export const aboutBreath = (cue) => (BREATH_CUES.includes(cue) ? cue : null)
