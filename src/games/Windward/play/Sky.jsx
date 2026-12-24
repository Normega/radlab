// The three parts the screens use. Each fills its parent. With `backdrop` off (the
// default) the canvas is clear, so it sits over a Scene from look/.
//   <KiteAfter kites wind making from still />   during a round: each new kite leaves and flies
//   <RoundEnd kites wind still />                 after the sixth: the six, and a finger may lean them
//   <HomeSky rounds wind still />                 home: the last rounds near, older ones far

import { useEffect, useMemo, useState, useCallback } from 'react'
import Stage from './Stage.jsx'
import { createSky } from './scenes/sky.js'
import './play.css'

const windKey = (w, still, hour = '', peg) => `${w.dir}|${w.strength}|${w.gust}|${w.phase}|${still}|${hour}|${peg?.x}|${peg?.y}|${peg?.side}|${peg?.room}`
const seconds = () => performance.now() / 1000
const prefersStill = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function SkyCanvas({ rounds, wind, still, backdrop, steer, making = false, from, fromU, quick = false, label, hour, peg, pegs }) {
  const [scene] = useState(() => createSky({ wind, still, rounds, backdrop, steer, hour, peg, pegs }))
  useEffect(() => { scene.set(rounds, seconds()) }, [scene, rounds])
  useEffect(() => { scene.calm(making) }, [scene, making])
  const draw = useCallback((ctx, box, ms) => scene.draw(ctx, box, ms / 1000, { from, fromU, quick }), [scene, from, fromU, quick])
  return <Stage draw={draw} still={still} scene={steer ? scene : null} label={label} overlay={!backdrop} />
}

// kites: the finished kites of this round, in order, as { rest, in, pause, out } in ms
// (a core kite works as it is). Add one and it leaves `from` (shares of the box, where
// the live kite sits) and climbs to its place. `making` quietens the sky while a kite is open.
// `quick`: the rise eases out only, so the kite is clear of the sheet it was made on at once.
export function KiteAfter({ kites, wind, making = false, from = { x: 0.3, y: 0.6 }, fromU, quick = false, still, backdrop = false, hour, peg, label = 'the kites you have made, flying' }) {
  const rounds = useMemo(() => [{ id: 0, kites }], [kites])
  const calm = still ?? prefersStill()
  return <SkyCanvas key={windKey(wind, calm, hour, peg)} rounds={rounds} wind={wind} still={calm} backdrop={backdrop} steer={false} making={making} from={from} fromU={fromU} quick={quick} label={label} hour={hour} peg={peg} />
}

export function RoundEnd({ kites, wind, still, backdrop = false, hour, peg, label = 'six kites flying. drag across the sky, or use the arrow keys, to lean them.' }) {
  const [rounds] = useState(() => [{ id: 0, kites }])
  const calm = still ?? prefersStill()
  return <SkyCanvas key={windKey(wind, calm, hour, peg)} rounds={rounds} wind={wind} still={calm} backdrop={backdrop} steer label={label} hour={hour} peg={peg} />
}

// rounds: oldest first, each { id, kites }. The newest 30 are drawn; pass them all.
export function HomeSky({ rounds, wind, still, backdrop = false, steer = true, hour, peg, pegs, label = 'the sky over the hill, with the kites of your last rounds' }) {
  const calm = still ?? prefersStill()
  return <SkyCanvas key={windKey(wind, calm, hour, peg)} rounds={rounds} wind={wind} still={calm} backdrop={backdrop} steer={steer} label={label} hour={hour} peg={peg} pegs={pegs} />
}
