// One thumb on a track. Only movement counts, so it can start anywhere and be put down
// again anywhere: lifting it is the same as holding still. Distances are CSS pixels.

import { createFlow } from './flow.js'
import { createTurns } from './turns.js'

export const THUMB = { turn: 14, near: 4, still: 450 }
const LAG_MS = 900                                     // the slowest an in-breath is told

export function createThumb(round) {
  const flow = createFlow(round, { lag: LAG_MS })
  let x = 0                                            // up is more
  let from = null                                      // where the finger and x were when it landed
  const turns = createTurns(THUMB, (type, pad, at) => flow[type](pad, at))
  flow.before = (t) => turns.add(t, x)
  flow.thumb = {
    get x() { return x },
    get on() { return from !== null },
    down(t, y) { turns.add(t, x); from = { y, x } },
    move(t, y) { if (from) { x = from.x + (from.y - y); turns.add(t, x) } },
    up(t) { turns.add(t, x); from = null },
  }
  return flow
}
