import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { STOCKS } from '../paper/index.js'
import { HOUR_OF, layoutFor } from './layout.js'
import { painter } from './paint.js'
import { Life } from './Life.jsx'
import { HomeSpots, pictureOf } from './HomeSpots.jsx'
import './scenes.css'

const SceneContext = createContext(null)
// The layout of the scene around you: positions in px of the scene box. See README.md.
export const useScene = () => useContext(SceneContext)

const DEFAULT_FIGURES = { shed: ['bellkeeper'], fence: ['forecaster'] }
const SLICE = 10      // ms of painting before the browser gets a turn

// What shows for the instant before the first picture is ready: the same papers, flat.
function underlay(hour, points) {
  const st = STOCKS[hour] ?? STOCKS.morning
  const pc = (f) => `${(f * 100).toFixed(1)}%`
  const [a, b] = points.sky.map((f) => f * points.horizon)
  const land = points.ground[0][1], front = points.front[0][1]
  return `linear-gradient(${st.sky[0]} ${pc(a)}, ${st.sky[1]} ${pc(a)} ${pc(b)}, ${st.sky[2]} ${pc(b)} ${pc(points.horizon)}, ${st.land[1]} ${pc(points.horizon)} ${pc(land)}, ${st.land[2]} ${pc(land)} ${pc(front)}, ${st.land[3]} ${pc(front)})`
}

const release = (canvas) => { canvas.remove(); canvas.width = canvas.height = 0 }   // some phones hold on to canvas memory otherwise

export function Scene({
  place = 'home', hour, focus = 'place', bare = false, figures, kites, plans, mast = false, ring = 0,
  total = 0, calm, lively, board, chart, spots, onLayout, onReady, className = '', style, children, ...rest
}) {
  const host = useRef(null), art = useRef(null)
  const [size, setSize] = useState(null)
  const at = hour ?? HOUR_OF[place]

  useLayoutEffect(() => {
    const el = host.current
    let timer = 0
    const read = () => setSize((was) => {
      const w = Math.round(el.clientWidth), h = Math.round(el.clientHeight)
      return !w || !h || (was && was.w === w && was.h === h) ? was : { w, h }
    })
    read()
    const watch = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(read, 120) })
    watch.observe(el)
    return () => { watch.disconnect(); clearTimeout(timer) }
  }, [])

  const layout = useMemo(() => (size ? { ...layoutFor(place, size.w, size.h), hour: at } : null), [place, at, size])

  // everything the picture depends on, apart from its size
  const look = JSON.stringify({
    place, hour: at, mast, plans, kites, figures: bare ? [] : figures ?? DEFAULT_FIGURES[place] ?? [], bare,
    ...(place === 'home' && { total, calm, lively, ...pictureOf(spots, { board, chart }) }),
    ...(place === 'hut' && { board, chart }),
  })

  const last = useRef({ look: null, canvas: null })
  useEffect(() => {
    if (!size) return undefined
    const box = art.current
    const paint = painter({ ...JSON.parse(look), ...size })
    let timer = 0, done = false
    const go = () => {
      if (!paint.step(SLICE)) { timer = setTimeout(go, 0); return }
      done = true
      const old = last.current
      const fade = old.canvas && old.look !== look
      paint.canvas.className = `ww-scene-picture${fade ? ' is-new' : ''}`
      const stale = [...box.children]
      box.append(paint.canvas)
      last.current = { look, canvas: paint.canvas }
      // a new picture settles over the old one in four steps; a resize just swaps
      setTimeout(() => stale.forEach(release), fade ? 420 : 0)
      onReady?.()
    }
    timer = setTimeout(go, 0)
    return () => { clearTimeout(timer); if (!done) release(paint.canvas) }
    // onReady is a notice, not an input
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, look])
  useEffect(() => {
    const box = art.current
    return () => { [...box.children].forEach(release); last.current = { look: null, canvas: null } }
  }, [])

  const tell = useRef(onLayout)
  useEffect(() => { tell.current = onLayout })
  useEffect(() => { if (layout) tell.current?.(layout) }, [layout])

  return (
    <div ref={host} className={`ww-scene ${className}`} data-place={place} data-hour={at} data-focus={focus}
      style={{ background: layout ? underlay(at, layout.points) : STOCKS[at].sky[1], ...style }} {...rest}>
      <div ref={art} className="ww-scene-art" aria-hidden="true" />
      {layout && (
        <SceneContext.Provider value={layout}>
          <Life layout={layout} focus={focus} ring={ring} />
          {place === 'home' && spots && <HomeSpots layout={layout} spots={spots} mast={mast} />}
          {typeof children === 'function' ? children(layout) : children}
        </SceneContext.Provider>
      )}
    </div>
  )
}

export default Scene
