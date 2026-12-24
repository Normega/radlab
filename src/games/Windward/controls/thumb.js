// One thumb on a track. Only movement counts, so it can start anywhere and be put down
// again anywhere: lifting it is the same as holding still. Distances are CSS pixels.

import { createFlow } from './flow.js'
import { createTurns } from './turns.js'
import { RULES } from '../core/index.js'

export const THUMB = { turn: 14, near: 4, still: 450 }
const TAP_MS = RULES.input.slipHold
const REST_MS = 3000                                   // on the track, with nothing under way and no slide
const LAG_MS = 900                                     // the slowest an in-breath is told

export function createThumb(round) {
  const flow = createFlow(round, { lag: LAG_MS })
  let x = 0                                            // up is more
  let from = null                                      // where the finger and x were when it landed
  let landed = null                                    // that landing, until it has slid: { t, x }
  const turns = createTurns(THUMB, (type, pad, at) => flow[type](pad, at))
  const slid = () => { if (landed && Math.abs(x - landed.x) >= THUMB.turn) landed = null }
  flow.before = (t) => {
    turns.add(t, x)
    if (landed && flow.mode === 'away' && t - landed.t >= REST_MS) { flow.tell('hold'); landed = null }
  }
  flow.thumb = {
    get x() { return x },
    get on() { return from !== null },
    down(t, y) { turns.add(t, x); from = { y, x }; landed = { t, x } },
    move(t, y) { if (from) { x = from.x + (from.y - y); slid(); turns.add(t, x) } },
    up(t) {
      turns.add(t, x)
      from = null
      if (landed && t - landed.t < TAP_MS) flow.tell('hold')
      landed = null
    },
  }
  return flow
}
