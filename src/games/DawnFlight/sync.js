// ── sync.js ─────────────────────────────────────────────────────────────────
//
// Is the camera following the breath well enough to fly? For the first screen: the
// words over the picture, and whether Go is lit. Pure. Tests: sync.test.mjs
//
//   const sync = createSync()
//   sync.look(tMs, { on, found, fresh, live, moving }) → { step, n, text, ready }
//       step   'off' | 'finding' | 'learning' | 'counting' | 'lost' | 'sync'
//       n      breaths followed in a row, up to BREATHS
//       ready  Go is lit. It stays lit for STAY_MS after sync goes, because reaching
//              for the button is itself a movement that the camera sees.
export const BREATHS = 3
const STAY_MS = 10000, JOINED_MS = 1500, LATE_MS = 14000, LEN_S = [1.5, 14], EVEN = 3

// Breaths in a row at the end: each beginning where the last one ended, of a likely
// length, and none several times the size of another.
export function inRow(breaths, now) {
  const out = []
  for (let i = breaths.length - 1; i >= 0 && out.length < BREATHS; i--) {
    const b = breaths[i], s = (b.end - b.on) / 1000, next = out[0]
    if (next ? next.on - b.end > JOINED_MS : now - b.end > LATE_MS) break
    if (s < LEN_S[0] || s > LEN_S[1]) break
    const sizes = [b, ...out].map(q => q.size)
    if (Math.max(...sizes) > EVEN * Math.min(...sizes)) break
    out.unshift(b)
  }
  return out.length
}

export function createSync() {
  let good = -Infinity
  return {
    look(t, { on, found, fresh = true, live, moving = false }) {
      const say = (step, text, n = 0) => {
        if (step === 'sync') good = t
        if (step === 'off') good = -Infinity
        return { step, n, text, ready: t - good <= STAY_MS }
      }
      if (!on) return say('off', 'Camera off')
      if (!fresh) return say('lost', 'No picture from the camera')
      if (!found) return say('finding', 'Finding your shoulders. Sit still.')
      if (!live || live.state === 'learning') return say('learning', moving ? 'Too much movement to learn your breath. Sit still.' : 'Learning your breath. Breathe as you like.')
      if (live.state === 'unknown') return say('lost', live.reason === 'Recalibrating' ? 'You moved. Finding your breath again.' : 'Lost your breath. Sit still.')
      const n = inRow(live.breaths, t)
      return n >= BREATHS ? say('sync', 'In sync with your breath', n) : say('counting', `Following your breath: ${n} of ${BREATHS}`, n)
    },
  }
}
