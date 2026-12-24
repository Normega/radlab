import { useEffect, useRef, useState } from 'react'
import { kiteShape } from '../../look'
import { STAGE_MARGIN } from '../../look/kite/drawKite.js'
import { dayWind, KiteAfter } from '../../play'
import { useGame } from '../shell/useGame'

const PIN = STAGE_MARGIN - 12                          // the sheet's pins stand this far in from its corners

// The finished kites of a round, in front of the sheet: each lifts off just where it was
// made, at the size it was made, and joins the others tied to the sheet's own pin.
//   host: the box that holds the open sky and the sheet
export default function Leaving({ host, kites, side, hour, making, plan }) {
  const { state, still } = useGame()
  const layer = useRef(null)
  const [at, setAt] = useState(null)
  useEffect(() => {
    const el = layer.current, box = host.current, sheet = box.querySelector('.ww-kitestage')
    const measure = () => {
      const a = el.getBoundingClientRect(), s = sheet.getBoundingClientRect()
      if (a.width && s.width) setAt({ w: a.width, h: a.height, x: s.left - a.left, y: s.top - a.top, sw: s.width, sh: s.height })
    }
    const watch = new ResizeObserver(measure)
    watch.observe(box); watch.observe(sheet); watch.observe(el)
    return () => watch.disconnect()
  }, [host])
  const last = kites.at(-1)
  let shown = null
  if (at) {
    const f = kiteShape.frameFor(kiteShape.reachFor({ plan, parts: last }), at.sw, at.sh, STAGE_MARGIN)
    const pin = side > 0 ? at.x + PIN : at.x + at.sw - PIN
    shown = {
      peg: { x: pin / at.w, y: (at.y + PIN) / at.h, side },
      from: { x: (at.x + f.cx) / at.w, y: (at.y + f.cy) / at.h }, fromU: f.u,
    }
  }
  return (
    <div className="wwr-leaving" ref={layer} aria-hidden="true">
      {shown && <KiteAfter kites={kites} wind={dayWind(state.day.number)} hour={hour} making={making} still={still} quick label="" {...shown} />}
    </div>
  )
}
