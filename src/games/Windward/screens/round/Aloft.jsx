import { useEffect, useRef, useState } from 'react'
import { dayWind, RoundEnd } from '../../play'
import { layoutFor } from '../../look/scenes/layout.js'
import { useGame } from '../shell/useGame'
import { HOURS } from './model'

// Where a place ties its kites on, and which way there is sky (look/scenes/README.md).
const SIDE = { shed: 1, fence: 1, hut: -1, relay: -1, ridge: 1, home: 1 }
const ROOM = { relay: 0.4 }

function useBox() {
  const ref = useRef(null)
  const [box, setBox] = useState(null)
  useEffect(() => {
    const el = ref.current
    const watch = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return [ref, box]
}

// The six of a round that is over, flying from the place's own post. The layer has to cover
// the whole page, as the scenery does.
export default function Aloft({ kites, place, label }) {
  const { state, still } = useGame()
  const [ref, box] = useBox()
  const tie = box && layoutFor(place, box.w, box.h).ties[0]
  const shared = tie && { kites, wind: dayWind(state.day.number), still, hour: HOURS[place], label, peg: { x: tie.x / box.w, y: tie.y / box.h, side: SIDE[place], room: ROOM[place] } }
  return (
    <div className="wwr-sky" ref={ref}>{tie && <RoundEnd {...shared} />}</div>
  )
}
