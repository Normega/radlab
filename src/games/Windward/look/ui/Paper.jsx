import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { CREAM, TRACING, SHADOWS, STOCKS, bake, bakedURL, deviceDensity, drawSheet, grainTile, readGrain, pin, sheet } from '../paper/index.js'
import './fonts.js'
import './ww.css'

// The root of every Windward page: the .ww class, the hour's page stock and the grain.
export function Paper({ hour = 'morning', as: Tag = 'div', className = '', style, children, ...rest }) {
  const ref = useRef(null)
  const st = STOCKS[hour] ?? STOCKS.morning
  useEffect(() => {
    let live = true
    const dpr = deviceDensity()
    const tone = st.dark ? 'dark' : 'light'
    Promise.all([
      bakedURL(`grain|read|${dpr}`, () => readGrain({ dpr }).canvas),
      bakedURL(`grain|${tone}|${dpr}`, () => grainTile({ dpr, tone }).canvas),
    ]).then(([light, page]) => {
      if (!live || !ref.current) return
      ref.current.style.setProperty('--ww-grain', `url(${light})`)
      ref.current.style.setProperty('--ww-page-grain', `url(${page})`)
    })
    return () => { live = false }
  }, [st.dark])
  return (
    <Tag ref={ref} className={`ww ${className}`} data-hour={hour}
      style={{ '--ww-page': st.page, '--ww-on-page': st.onPage, '--ww-focus': st.dark ? '#eebf5e' : '#93285c', ...style }} {...rest}>
      {children}
    </Tag>
  )
}

const BLEED = 18
const FILL = { cream: CREAM, tracing: TRACING }

// The baked back of a card: edge, shadow and grain in one picture, redrawn only when the card changes size.
export function SheetBack({ edge = 'deckle', tone = 'cream', seed = 'card', lift = false, pinned = false }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const canvas = ref.current
    const host = canvas.parentElement
    let raf = 0, last = ''
    const draw = () => {
      const w = host.offsetWidth, h = host.offsetHeight
      if (!w || !h || last === `${w}x${h}`) return
      last = `${w}x${h}`
      let dpr = deviceDensity()
      if ((h + BLEED * 2) * dpr > 4096) dpr = 1
      bake(w + BLEED * 2, h + BLEED * 2, (ctx) => {
        const fill = FILL[tone] ?? tone
        drawSheet(ctx, sheet(w, h, { seed, edge, x: BLEED, y: BLEED }), {
          fill, core: '#fffdf7', grain: readGrain({ dpr }), shadow: lift ? SHADOWS.lifted : SHADOWS.near, seed,
        })
        if (pinned) pin(ctx, BLEED + w / 2, BLEED + 12)
      }, { dpr, canvas })
    }
    const watch = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw) })
    watch.observe(host)
    draw()
    return () => { watch.disconnect(); cancelAnimationFrame(raf) }
  }, [edge, tone, seed, lift, pinned])
  return <canvas ref={ref} className="ww-sheet-bg" aria-hidden="true" />
}

// A cream panel. edge: 'deckle' (a sheet), 'torn' (a scrap), 'cut' (trimmed square), or one per side.
export function Card({ as: Tag = 'div', edge = 'deckle', tone = 'cream', pin: pinned = false, tilt, snug = false, lift = false, seed, className = '', children, ...rest }) {
  const auto = useId()
  const cls = ['ww-card', tone === 'tracing' && 'ww-card--tracing', tilt && `ww-card--tilt-${tilt}`, snug && 'ww-card--snug', className].filter(Boolean).join(' ')
  return (
    <Tag className={cls} {...rest}>
      <SheetBack edge={edge} tone={tone} seed={seed ?? auto} lift={lift} pinned={pinned} />
      {children}
    </Tag>
  )
}

// What a teacher says: a pinned card with a tail. `who` is the role title.
export function Speech({ who, children, className = '', ...rest }) {
  return (
    <Card pin lift className={className} {...rest}>
      <svg className="ww-speech-tail" viewBox="0 0 18 26" aria-hidden="true"><path d="M18 1 L1 14 L18 25 Z" fill={CREAM} /></svg>
      {who && <p className="ww-label ww-label--plum" style={{ marginBottom: 12, marginTop: 8 }}>{who}</p>}
      {children}
    </Card>
  )
}
