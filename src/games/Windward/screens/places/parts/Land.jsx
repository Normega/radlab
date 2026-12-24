import { useEffect, useRef } from 'react'
import { paper, tokens } from '../../../look'

// A canvas drawn once for its box, and again only when the box changes size.
export function Baked({ draw, className = '' }) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current
    let last = ''
    const bake = () => {
      const { clientWidth: w, clientHeight: h } = canvas
      if (!w || !h || last === `${w}x${h}`) return
      last = `${w}x${h}`
      paper.bake(w, h, draw, { canvas })
    }
    const watch = new ResizeObserver(bake)
    watch.observe(canvas)
    return () => watch.disconnect()
  }, [draw])
  return <canvas ref={ref} className={className} aria-hidden="true" />
}

// One strip of the hill at its own hour, torn along the top.
const LAND = { morning: 2, noon: 1, overcast: 1, dusk: 1, night: 0 }
const strips = new Map()
export function drawStrip(hour, seed) {
  const key = `${hour}|${seed}`
  if (!strips.has(key)) {
    strips.set(key, (ctx, { w, h, dpr }) => {
      const st = tokens.stocks[hour]
      const grain = paper.grainTile({ dpr, tone: st.dark ? 'dark' : 'light' })
      const r = paper.rng(key)
      const lean = r() < 0.5 ? 1 : -1
      const top = (x) => 16 + lean * 7 * Math.sin((x / w) * 3 + r.length) + 4 * Math.sin(x / 70)
      paper.drawSheet(ctx, paper.band({ x1: w, top, bottom: h + 20, seed: key, rough: 4, lip: 6 }),
        { fill: st.land[LAND[hour]], core: st.dark ? '#c9c6c0' : tokens.cream, grain, shadow: tokens.shadows.near, seed: key })
      ctx.strokeStyle = st.dark ? 'rgba(246, 239, 224, 0.22)' : 'rgba(246, 239, 224, 0.55)'
      ctx.lineWidth = 1.5; ctx.lineCap = 'round'
      for (let i = 0; i < w / 60; i++) {
        const x = r() * w, y = 34 + r() * (h - 40), len = 8 + r() * 14
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + len / 2, y - 2, x + len, y); ctx.stroke()
      }
    })
  }
  return strips.get(key)
}

// Open sky at an hour, with a few clouds: what the line of kites is strung against.
const skies = new Map()
export function drawSky(hour) {
  if (!skies.has(hour)) {
    skies.set(hour, (ctx, { w, h, dpr }) => {
      const st = tokens.stocks[hour]
      const grain = paper.grainTile({ dpr, tone: st.dark ? 'dark' : 'light' })
      ctx.fillStyle = st.sky[2]; ctx.fillRect(0, 0, w, h)
      paper.grainOver(ctx, null, grain)
      for (const [i, at] of [[1, 0.6], [0, 0.26]]) {
        ctx.save(); ctx.translate(0, h * at); ctx.scale(1, -1)
        paper.drawSheet(ctx, paper.band({ x1: w, top: (x) => Math.sin(x / 90 + i) * 4, bottom: h, seed: `sky${i}`, rough: 4, lip: 4 }), { fill: st.sky[i], core: st.dark ? '#8d8a82' : tokens.cream, grain, shadow: tokens.shadows.flat })
        ctx.restore()
      }
      const s = Math.min(150, w * 0.26)
      for (const [x, y, k] of [[0.8, 0.12, 1], [0.12, 0.44, 0.8], [0.7, 0.78, 1.2]]) {
        paper.drawSheet(ctx, paper.loop(paper.cloud(w * x, h * y, s * k, s * k * 0.3, { seed: `k${x}` }), { seed: `k${x}`, rough: 1.6, lip: 0 }), { fill: st.cloud, grain, shadow: tokens.shadows.near })
      }
    })
  }
  return skies.get(hour)
}
