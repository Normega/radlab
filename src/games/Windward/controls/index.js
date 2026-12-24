// The ways to play a round. The game asks for one by id and never knows how it works:
//
//   const control = CONTROLS[id]
//   const round = control.wrap(createRound({ spec, size, control: 'two', load }))
//   <control.Pads round={round} live={bool} now={() => performance.now()} onChange={fn} words={words} />
//
// Use the wrapped round for everything after that: advance, view, letGo, setSize, end,
// result. Its log is an ordinary two-pad log. On stop, call round.letGo('stop', t) and
// then set live to false. The pads let go by themselves when the page is hidden; the
// page still shows its own panel. onChange must keep its identity between renders.
//
// The wrapped view adds: joining (a run-in is held), howTo (two goes in a row with no
// kite: say how to press) and paused (six: open the stop panel. Nothing more is heard
// until letGo, which the panel calls anyway) and tip (null, 'hold' or 'outFirst': what was
// wrong with the press just made, in any state; tips.js). A counted round is spent once view.begun.

import { BeginPads, FlowPads } from './BreathPads'
import BellyPads from './BellyPads'
import ThumbPads from './ThumbPads'
import TouchPads from './TouchPads'
import { createBegin } from './begin'
import { createFlow } from './flow'
import { createThumb } from './thumb'
import { createBelly } from './belly'

const list = [
  { id: 'begin', name: 'two pads and begin', usesBegin: true, wrap: createBegin, Pads: BeginPads },
  { id: 'flow', name: 'two pads', usesBegin: false, wrap: (round) => createFlow(round), Pads: FlowPads },
  { id: 'thumb', name: 'one thumb on a track', usesBegin: false, wrap: createThumb, Pads: ThumbPads },
  { id: 'touches', name: 'touch at each turn', usesBegin: false, wrap: (round) => createFlow(round, { lazyIn: true }), Pads: TouchPads },
  { id: 'belly', name: 'phone on the belly', usesBegin: false, experimental: true, wrap: createBelly, Pads: BellyPads },
]
export const CONTROLS = Object.freeze(Object.fromEntries(list.map((c) => [c.id, Object.freeze(c)])))
export const CONTROL_IDS = list.map((c) => c.id)
export const RECOMMENDED = 'flow'
