import { useEffect, useRef } from 'react'
import { deviceDensity } from '../paper/index.js'
import { frameFor, reachFor, tip, ORDER } from './geometry.js'
import { bakeSheet, bakeTracing, drawAxes, drawBead, drawKite, drawPlan, STAGE_MARGIN } from './drawKite.js'

const STEP = 1000 / 12
const LIFT_STEPS = 6
const still = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// The live kite. Give it props, or a `live(now)` function that returns
// { parts, bead, stitched } and is read on every frame.
//   parts    { rest, in, pause, out } in ms so far
//   plan     the same shape: drawn in pencil
//   bead     { part, through } as round.view gives it, or null
//   hidden   tracing paper covers the kite; set false to lift it
//   stitched the parts whose spar fit, e.g. ['in', 'out']
export default function KiteStage({ parts, plan, bead, hidden = false, stitched, colour = 'rose', label, live, reach, bare = false, className = '' }) {
  const canvasRef = useRef(null)
  const latest = useRef(null)
  const st = useRef({ raf: 0, w: 0, h: 0, cover: hidden ? 'down' : 'off', coverAt: 0, reach: null, planKey: '', stitchKey: '', stitchAt: 0 })

  useEffect(() => {
    const canvas = canvasRef.current
    const host = canvas.parentElement
    const s = st.current
    const kick = () => { if (!s.raf) s.raf = requestAnimationFrame(frame) }
    s.kick = kick
    function frame(now) {
      s.raf = 0
      const canvas = canvasRef.current
      const p = latest.current
      if (!canvas || !p || !s.w) return
      const from = p.live?.(now) ?? {}
      const kite = from.parts ?? p.parts
      const beadNow = from.bead === undefined ? p.bead : from.bead
      const fit = from.stitched ?? p.stitched
      const isHidden = from.hidden ?? p.hidden
      let busy = !!p.live

      // room: keeps what it has ever needed for this plan, so the sheet never zooms back in mid-round
      const planKey = p.plan ? ORDER.map((k) => p.plan[k]).join() : 'none'
      const want = p.reach ?? reachFor({ plan: p.plan, parts: kite })
      if (planKey !== s.planKey || !s.reach) { s.planKey = planKey; s.reach = { ...want }; s.goal = { ...want } }
      for (const k of ORDER) {
        s.goal[k] = Math.max(s.goal[k], want[k])
        const gap = s.goal[k] - s.reach[k]
        if (gap > 1) { s.reach[k] += still() ? gap : gap * 0.18; busy = true }
      }
      const fr = frameFor(s.reach, s.w, s.h, STAGE_MARGIN)

      const stitchKey = (fit ?? []).join()
      if (stitchKey !== s.stitchKey) { s.stitchKey = stitchKey; s.stitchAt = now }
      const stitchCount = still() ? Infinity : 1 + Math.floor((now - s.stitchAt) / STEP)
      if (stitchKey && stitchCount < 40) busy = true

      if (isHidden) s.cover = 'down'
      else if (s.cover === 'down') { s.cover = still() ? 'off' : 'lifting'; s.coverAt = now }
      let liftStep = 0
      if (s.cover === 'lifting') {
        liftStep = Math.floor((now - s.coverAt) / STEP)
        if (liftStep > LIFT_STEPS) s.cover = 'off'
        else busy = true
      }

      const ctx = canvas.getContext('2d')
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      if (!p.bare) ctx.drawImage(s.sheet, 0, 0)
      ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0)
      if (!p.bare) drawAxes(ctx, fr, s.reach)
      // the kite is never drawn under the tracing paper, so nothing of it can show through
      if (s.cover !== 'down') drawKite(ctx, kite, fr, { colour: p.colour, dpr: s.dpr, stitched: fit, stitchCount })
      if (s.cover !== 'off') {
        ctx.save()
        if (s.cover === 'lifting') {
          // lifted by its top right corner, in steps
          ctx.translate(s.w, 0); ctx.rotate(liftStep * 0.11); ctx.translate(-s.w + liftStep * s.w * 0.1, -liftStep * s.h * 0.19)
        }
        ctx.drawImage(s.tracing, 0, 0, s.w, s.h)
        ctx.restore()
      }
      drawPlan(ctx, p.plan, fr)
      if (beadNow && p.plan) drawBead(ctx, tip(beadNow.part, (beadNow.through ?? 0) * p.plan[beadNow.part], fr))

      if (busy) kick()
    }

    const size = () => {
      const w = host.clientWidth, h = host.clientHeight
      if (!w || !h) return
      const dpr = deviceDensity()
      s.w = w; s.h = h; s.dpr = dpr
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
      s.sheet = bakeSheet(w, h, dpr)
      s.tracing = bakeTracing(w, h, dpr)
      kick()
    }
    const watch = new ResizeObserver(size)
    watch.observe(host)
    size()
    return () => { watch.disconnect(); cancelAnimationFrame(s.raf); s.raf = 0; s.kick = null }
  }, [])


  useEffect(() => {
    latest.current = { parts, plan, bead, hidden, stitched, colour, live, reach, bare }
    st.current.kick?.()
  })

  return (
    <div className={`ww-kitestage ${className}`}>
      <canvas ref={canvasRef} role="img" aria-label={label} />
    </div>
  )
}
