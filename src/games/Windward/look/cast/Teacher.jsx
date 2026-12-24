import { useEffect, useRef } from 'react'
import { STOCKS, deviceDensity, grainOver, grainTile, sheet, trace } from '../paper/index.js'
import { STEP_MS, useStill } from '../ui/useStep.js'
import { blendHex } from './cut.js'
import { PEOPLE } from './people.js'
import { poseAt, poseKey } from './poses.js'
import { apply, blend, settle, solve } from './rig.js'
import { drawFigure } from './stage.js'
import './cast.css'

// The box a figure is drawn in. size is the height of a 200-unit figure in px; the tallest teacher is 200.
const LEFT = 100, UP = 240, DOWN = 14
export const teacherBox = (size) => ({ width: Math.round(size), height: Math.round((size * (UP + DOWN)) / 200), feetX: size / 2, feetY: (size * UP) / 200 })

// Where a hand is inside that box, in px: for a kite line, or anything else a scene ties to a teacher.
export function handAt(who, pose, { size = 200, facing = 'right', hand = 'R', object, empty = false } = {}) {
  const person = PEOPLE[who]
  const m = solve(person.dims, poseAt(person, pose, 0, { object, empty, idle: false }))
  const [x, y] = apply(m[`hand${hand}`], [0, person.dims.palm ?? 6])
  const k = size / 200
  return { x: (LEFT + (facing === 'left' ? -x : x)) * k, y: (UP + y) * k }
}

// One clock for every teacher on the page.
const listeners = new Set()
let timer = 0
const nowStep = () => Math.floor(performance.now() / STEP_MS)
function onStep(fn) {
  listeners.add(fn)
  if (!timer) timer = setInterval(() => { const n = nowStep(); listeners.forEach((f) => f(n)) }, STEP_MS)
  return () => {
    listeners.delete(fn)
    if (!listeners.size) { clearInterval(timer); timer = 0 }
  }
}

const MOVE = 5            // steps to get from one pose to the next
const PLACE = { kitemaker: 'morning', bellkeeper: 'noon', forecaster: 'overcast', operator: 'night' }

// A teacher. who: kitemaker | bellkeeper | forecaster | operator. pose: see poses.js.
// far: the small figure seen before they are met. bust: head and shoulders on a chip, for a speech card.
// empty: the tool has been put down for good, so the hands hold nothing in any pose.
// ink: a solid black cut-out. object: what `hand` holds out, when a teacher has more than one thing to give.
export default function Teacher({
  who = 'kitemaker', pose = 'wait', size, facing = 'right', far = false, bust = false, ink = false,
  hour = 'morning', still = false, shade = true, empty = false, object, label, className = '', style, ...rest
}) {
  const ref = useRef(null)
  const state = useRef({ shown: null, from: null, t0: 0, key: '' })
  const calm = useStill()
  const person = PEOPLE[who] ?? PEOPLE.kitemaker
  const px = size ?? (bust ? 56 : far ? 56 : 200)
  const dims = bust ? { width: px, height: px } : teacherBox(px)

  useEffect(() => {
    const canvas = ref.current
    const st = state.current
    const dpr = deviceDensity()
    canvas.width = Math.round(dims.width * dpr)
    canvas.height = Math.round(dims.height * dpr)
    const ctx = canvas.getContext('2d')
    const mode = ink ? 'ink' : far ? 'far' : 'full'
    const haze = far && !ink ? STOCKS[hour].sky[2] : null
    const quiet = still || calm
    const flip = facing === 'left'
    let seen = true
    st.key = ''
    st.from = quiet ? null : st.shown
    st.t0 = nowStep()

    const paint = (n) => {
      if (!seen) return
      const target = poseAt(person, pose, n, { object, empty, idle: !quiet && !bust })
      const t = st.from ? settle((n - st.t0 + 1) / MOVE) : 1
      const p = t < 1 ? blend(st.from, target, t) : target
      if (t >= 1) st.from = null
      const key = poseKey(p)
      st.shown = p
      if (key === st.key) return
      st.key = key
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      if (bust) {
        const b = person.bust
        const k = px / b.h
        const chip = sheet(px - 4, px - 4, { seed: `bust:${who}`, edge: 'cut', x: 2, y: 2 }).outer
        ctx.save()
        ctx.scale(dpr, dpr)
        ctx.fillStyle = ink ? '#f6efe0' : PLACE[who] === 'night' ? STOCKS.night.sky[2] : blendHex(STOCKS[PLACE[who]].sky[1], '#f6efe0', 0.25)
        trace(ctx, chip); ctx.fill()
        if (!ink) grainOver(ctx, chip, grainTile({ dpr }), { seed: `bust:${who}` })
        trace(ctx, chip); ctx.clip()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        drawFigure(ctx, person, p, { scale: k, dpr, hour: 'morning', mode: ink ? 'ink' : 'full', ox: px / 2 - (flip ? -b.cx : b.cx) * k, oy: -b.top * k, flip, ground: false })
        ctx.restore()
        ctx.save()
        ctx.scale(dpr, dpr)
        ctx.strokeStyle = 'rgba(38, 42, 61, 0.75)'; ctx.lineWidth = 1.2
        trace(ctx, chip); ctx.stroke()
        ctx.restore()
        return
      }
      drawFigure(ctx, person, p, { scale: px / 200, dpr, hour, mode, haze, ox: dims.feetX, oy: dims.feetY, flip, ground: shade && !ink })
    }

    paint(nowStep())
    if (quiet) return undefined
    const off = onStep(paint)
    let watch = null
    if (typeof IntersectionObserver !== 'undefined') {
      watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) paint(nowStep()) }, { rootMargin: '80px' })
      watch.observe(canvas)
    }
    return () => { off(); watch?.disconnect() }
  }, [person, who, pose, px, facing, far, bust, ink, hour, still, calm, shade, empty, object, dims.width, dims.height, dims.feetX, dims.feetY])

  return (
    <canvas ref={ref} className={`ww-teacher ${bust ? 'ww-teacher--bust' : ''} ${className}`}
      style={{ width: dims.width, height: dims.height, ...style }}
      role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true} {...rest} />
  )
}
