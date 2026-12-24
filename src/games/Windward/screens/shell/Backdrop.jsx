import { Suspense, lazy, useEffect, useRef } from 'react'
import { Paper, paper } from '../../look'
import { useGame } from './useGame'

// The page behind a screen: the hour's paper and the place. <Backdrop place="fence">…</Backdrop>
// `Scene` and `Teacher` come from look/ once they exist. Until then a plain hill, and nobody.
const HOURS = { shed: 'morning', fence: 'noon', hut: 'overcast', ridge: 'dusk', relay: 'night', home: 'morning' }

const scenes = import.meta.glob('../../look/scenes/index.js')
const cast = import.meta.glob('../../look/cast/index.js')
const pick = (files, path, name, Other) => {
  const load = files[path]
  return load ? lazy(() => load().then((m) => ({ default: m[name] ?? m.default ?? Other }))) : Other
}
const Scene = pick(scenes, '../../look/scenes/index.js', 'Scene', PlainHill)
const Puppet = pick(cast, '../../look/cast/index.js', 'Teacher', () => null)

export default function Backdrop({ place = 'home', hour = HOURS[place] ?? 'morning', scene = {}, as = 'main', className = '', children, ...rest }) {
  const { sound } = useGame()
  // The operator's set hums only in the relay hut.
  useEffect(() => { sound.bed(place); sound.radio(place === 'relay') }, [sound, place])
  return (
    <Paper as={as} hour={hour} className={`wwg-page ${className}`} {...rest}>
      <div className="wwg-scene" aria-hidden="true">
        <Suspense fallback={null}><Scene place={place} hour={hour} {...scene} /></Suspense>
      </div>
      <div className="wwg-content">{children}</div>
    </Paper>
  )
}

export function Teacher(props) {
  return <Suspense fallback={null}><Puppet {...props} /></Suspense>
}

function PlainHill({ hour }) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current
    const draw = () => {
      const { clientWidth: w, clientHeight: h } = canvas.parentElement
      if (w && h) paper.bake(w, h, (ctx, { dpr }) => paper.drawHour(ctx, { w, h, dpr }, hour), { canvas })
    }
    const watch = new ResizeObserver(draw)
    watch.observe(canvas.parentElement)
    return () => watch.disconnect()
  }, [hour])
  return <canvas ref={ref} />
}
