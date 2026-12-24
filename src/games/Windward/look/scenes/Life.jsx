import { useLayoutEffect, useRef } from 'react'
import { SHADOWS, bake, rng } from '../paper/index.js'
import { spline } from './curve.js'
import { cups } from './draw/buildings.js'
import { brush, mix } from './draw/brush.js'
import { lifeBox, overlaps } from './layout.js'

// The small moving parts, each a little picture moved by CSS in steps of twelve a second or slower.
// Nothing here runs any script while it moves.

function Sprite({ x, y, w, h, hour, draw, className, style }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    bake(w, h, (ctx, { dpr }) => draw(brush(ctx, { w, h, dpr, hour })), { canvas: ref.current })
    // draw is made from the numbers below it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h, hour])
  return <canvas ref={ref} className={`ww-life ${className}`} style={{ left: x, top: y, width: w, height: h, ...style }} />
}

const CUP_FRAMES = 6

function Part({ m, hour, resting, ring }) {
  const pause = resting ? { animationPlayState: 'paused' } : undefined
  if (m.kind === 'cloud') {
    const w = Math.round(m.w * 1.12), h = Math.round(m.w * 0.64)
    return <Sprite className="ww-life-cloud" x={m.x - w / 2} y={m.y - h / 2} w={w} h={h} hour={hour} style={{ '--far': `${Math.round(m.w * 0.36)}px`, ...pause }}
      draw={(b) => b.cloud(w / 2, h * 0.46, m.w, 'drift')} />
  }
  if (m.kind === 'grass') {
    const s = m.s, w = Math.ceil(30 * s), h = Math.ceil(26 * s)
    return <Sprite className="ww-life-grass" x={m.x - w / 2} y={m.y - h} w={w} h={h} hour={hour} style={{ animationDelay: `${-m.i * 5.3}s`, ...pause }}
      draw={(b) => {
        const r = rng(`tuft${m.i}`), c = [mix(b.pal.land[3], b.pal.line, 0.12), mix(b.pal.land[2], b.pal.land[3], 0.45), mix(b.pal.land[3], b.pal.line, 0.3)]
        for (let i = 0; i < 6; i++) {
          const x0 = (9 + i * 2.2) * s, tall = (13 + r() * 9) * s, lean = (i - 1.6) * 1.9 * s, k = 1.25 * s
          const side = (d) => spline([[x0 + d * k, h], [x0 + d * k * 0.8 + lean * 0.3, h - tall * 0.55], [x0 + lean, h - tall]], 5)
          b.cut([...side(-1), ...side(1).reverse()], c[i % 3], { seed: `t${i}`, shadow: SHADOWS.flat })
        }
      }} />
  }
  if (m.kind === 'tongue') {
    const r = m.r, w = Math.ceil(r * 2), h = Math.ceil(r * 2.7)
    return (
      <>
        <Sprite key={ring ? `ring${ring}` : 'still'} className={`ww-life-tongue${ring ? ' is-rung' : ''}`} x={m.x - w / 2} y={m.y} w={w} h={h} hour={hour}
          style={ring ? { animationDelay: `${m.i * 700}ms` } : { animationDelay: `${-m.i * 4.7}s`, ...pause }}
          draw={(b) => { b.line([[w / 2, r * 1.9], [w / 2, r * 2.25]], Math.max(1.2, r * 0.13)); b.dot(w / 2, r * 2.3, r * 0.22, b.pal.line) }} />
        {ring > 0 && (
          <svg key={`mark${ring}`} className="ww-life-rung" viewBox="-20 -20 40 40" style={{ left: m.x - r * 1.7, top: m.y - r * 0.7, width: r * 3.4, height: r * 3.4, animationDelay: `${m.i * 700}ms` }}>
            <path d="M-14.5 -2 q-3 5 0 10 M-18 -4.5 q-4.4 7.5 0 15 M14.5 -2 q3 5 0 10 M18 -4.5 q4.4 7.5 0 15" />
          </svg>
        )}
      </>
    )
  }
  if (m.kind === 'cups') {
    const w = Math.ceil(46 * m.s), h = Math.ceil(14 * m.s)
    return (
      <div className="ww-life ww-life-window" style={{ left: m.x - w / 2, top: m.y - h / 2, width: w, height: h }}>
        <Sprite className="ww-life-cups" x={0} y={0} w={w * CUP_FRAMES} h={h} hour={hour} style={pause}
          draw={(b) => { for (let i = 0; i < CUP_FRAMES; i++) b.at(w * (i + 0.5), h / 2, m.s, () => cups(b, 0, 0, i / CUP_FRAMES / 3)) }} />
      </div>
    )
  }
  if (m.kind === 'lamp') {
    const w = Math.ceil(26 * m.s)
    return <Sprite className="ww-life-lamp" x={m.x - w / 2} y={m.y - w / 2} w={w} h={w} hour={hour} style={pause}
      draw={(b) => { b.dot(w / 2, w / 2, w * 0.48, 'rgba(246, 205, 108, 0.32)'); b.dot(w / 2, w / 2, w * 0.24, b.pal.glow) }} />
  }
  if (m.kind === 'ferry') {
    const s = m.s * 1.1, w = Math.ceil(30 * s), h = Math.ceil(16 * s)
    return <Sprite className="ww-life-ferry" x={m.x} y={m.y - h} w={w} h={h} hour={hour} style={{ '--far': `${Math.round(48 * s)}px`, ...pause }}
      draw={(b) => b.at(0, h, s, () => {
        b.cut([[2, -5], [28, -5], [25, 0], [5, 0]], '#141a30', { seed: 'hull' }); b.cut([[7, -10], [22, -10], [22, -5], [7, -5]], b.pal.white, { seed: 'cabin' })
        for (const x of [9, 13, 17]) b.board(x, -8.6, 2.4, 2, b.pal.glow, { seed: `port${x}` })
        b.line([[15, -10], [15, -15]], 0.9, b.pal.white); b.dot(15, -15, 1.2, b.pal.glowPale)
      })} />
  }
  return null
}

// During a breath (focus="kite") anything near the kite holds still, and so do the clouds.
export function Life({ layout, focus, ring }) {
  const busy = focus === 'kite'
  return (
    <div className="ww-scene-life" aria-hidden="true">
      {layout.life.map((m, i) => (
        <Part key={`${layout.place}${m.kind}${i}${layout.w}x${layout.h}`} m={m} hour={layout.hour} ring={m.kind === 'tongue' ? ring : 0}
          resting={busy && (m.kind === 'cloud' || overlaps(lifeBox(m), layout.quiet, 48))} />
      ))}
    </div>
  )
}
