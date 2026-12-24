import { useEffect, useRef } from 'react'

// A canvas that fills its box and calls draw(ctx, { w, h, dpr }, ms) each frame; four
// times a second when `still`. `scene` may take a finger or the arrow keys.
export default function Stage({ draw, still = false, scene = null, label, className = '', overlay = false }) {
  const ref = useRef(null)
  const fn = useRef(draw)
  const box = useRef({ w: 0, h: 0, dpr: 1 })
  useEffect(() => { fn.current = draw }, [draw])

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas.getContext('2d')
    let raf = 0, due = 0
    const size = () => {
      const r = canvas.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      box.current = { w: Math.round(r.width), h: Math.round(r.height), dpr }
      canvas.width = Math.round(r.width * dpr)
      canvas.height = Math.round(r.height * dpr)
    }
    const watch = new ResizeObserver(size)
    watch.observe(canvas)
    size()
    const loop = (ms) => {
      raf = requestAnimationFrame(loop)
      if (!box.current.w || (still && ms < due)) return
      due = ms + 250
      const b = box.current
      ctx.setTransform(b.dpr, 0, 0, b.dpr, 0, 0)
      fn.current(ctx, b, ms)
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); watch.disconnect() }
  }, [still])

  const point = (type) => (e) => {
    if (!scene?.steers?.()) return
    if (type === 'down') e.currentTarget.setPointerCapture?.(e.pointerId)
    if (type === 'move' && !e.buttons && e.pointerType === 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    scene.pointer(type, e.clientX - r.left, e.clientY - r.top, box.current)
  }
  const key = (e) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (!step || !scene?.steers?.()) return
    e.preventDefault(); e.stopPropagation()
    scene.nudge?.(...step)
  }
  const steer = !!scene
  return (
    <canvas
      ref={ref}
      className={`wwp-stage ${overlay ? 'wwp-over' : ''} ${steer ? 'wwp-steer' : ''} ${className}`}
      role="img"
      aria-label={label}
      tabIndex={steer ? 0 : undefined}
      onPointerDown={steer ? point('down') : undefined}
      onPointerMove={steer ? point('move') : undefined}
      onPointerUp={steer ? point('up') : undefined}
      onPointerCancel={steer ? point('up') : undefined}
      onKeyDown={steer ? key : undefined}
    />
  )
}
