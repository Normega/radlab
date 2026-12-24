import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Teacher, { handAt, teacherBox } from '../../look/cast/Teacher.jsx'
import { layoutFor } from '../../look/scenes/layout.js'
import { Scene } from '../../look/scenes'
import { Thing } from './Things.jsx'
import { spotFor } from './spots.js'

export const HOURS = { shed: 'morning', fence: 'noon', hut: 'overcast', ridge: 'dusk', relay: 'night', home: 'morning' }

// Someone or something that may arrive from elsewhere: drawn there first, then moved, in steps.
function useArrival(from, to) {
  const [there, setThere] = useState(!from)
  useEffect(() => {
    if (there) return undefined
    const id = setTimeout(() => setThere(true), 120)
    return () => clearTimeout(id)
  }, [there])
  return there || !from ? to : from
}

// The picture: a place, who is in it, and what is lying about.
const NO_PLANS = []            // the ones on the ridge are pinned up here, so they can be taken down
const BEHIND = ['wall', 'sky', 'line', 'plan', 'sheeted']
export default function Stage({ beat, roomy, still, onSound }) {
  const { place, hour = HOURS[place] } = beat
  const box = useRef(null)
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const measure = () => setSize({ w: box.current.clientWidth, h: box.current.clientHeight })
    const watch = new ResizeObserver(measure)
    watch.observe(box.current)
    measure()
    return () => watch.disconnect()
  }, [])
  const L = useMemo(() => (w && h ? layoutFor(place, w, h) : null), [place, w, h])
  const find = (item, spot = item.spot) => spotFor({ ...item, spot }, L, { roomy })
  const cast = L ? beat.cast.map((item) => ({ item, to: find(item), from: item.from && find(item, item.from) })).filter((c) => c.to) : []
  const things = L ? beat.things.map((item) => ({ item, to: find(item), from: item.from && find(item, item.from) })).filter((c) => c.to) : []
  // where each raised hand is, for the kites on their strings, as shares of the picture
  const hands = cast.filter((c) => c.item.pose === 'fly').map(({ item, to }) => {
    const opts = { size: to.h, facing: to.face === 'l' ? 'left' : 'right', empty: item.empty }
    const hand = handAt(item.who, 'fly', opts), box = teacherBox(to.h)
    return [((to.x + hand.x - box.feetX) / w) * 100, ((to.y + hand.y - box.feetY) / h) * 100]
  })
  const ties = L?.ties.map((t) => [(t.x / w) * 100, (t.y / h) * 100])
  const all = { still, onSound, hour, hands: hands.length ? hands : ties, wide: L?.wide }
  const draw = (list) => list.map((c) => (c.item.who ? <Figure key={c.item.who} {...c} {...all} /> : <Prop key={c.item.key ?? c.item.name} {...c} {...all} />))
  return (
    <div className="sc-stage" aria-hidden="true" data-place={place} ref={box}>
      <div className="sc-scene"><Scene place={place} hour={hour} bare mast={false} plans={NO_PLANS} {...beat.scene} /></div>
      {draw(cast.filter((c) => c.item.far))}
      {draw(things.filter((t) => BEHIND.includes(t.item.name)))}
      {draw(cast.filter((c) => !c.item.far))}
      {draw(things.filter((t) => !BEHIND.includes(t.item.name)))}
    </div>
  )
}

// A walk from far to near is the near drawing made small, so it is drawn once.
function Figure({ item, to, from, still, hour }) {
  const now = useArrival(from, to)
  const size = Math.round(to.h)
  return (
    <div className={`sc-figure ${item.far ? 'sc-figure--far' : ''}`} style={{ left: now.x, top: now.y, transform: `scale(${(now.h / to.h).toFixed(3)})`, '--feet': (-size * 0.07).toFixed(1) }}>
      <Teacher who={item.who} pose={item.pose} facing={to.face === 'l' ? 'left' : 'right'} object={item.object} size={size} hour={hour} still={still} far={item.far} empty={item.empty} />
    </div>
  )
}
function Prop({ item, to, from, wide, still, onSound, hands, hour }) {
  const { x, y, h } = useArrival(from, to)
  const { key: _, ...rest } = item
  return (
    <div className={`sc-thing sc-thing--${item.name} ${item.lying ? 'is-lying' : ''} ${item.late ? 'is-late' : ''}`} style={{ left: x, bottom: `calc(100% - ${y.toFixed(1)}px)`, height: h }}>
      <Thing {...rest} hour={hour} wide={wide} still={still} onSound={onSound} hands={hands} />
    </div>
  )
}
