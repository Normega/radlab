import { useEffect, useRef } from 'react'
import { pacerAt } from '../../games/shared/breath/cameraScopeSession.js'

// The breathing to follow, drawn as a line that moves from right to left under a
// dot. The next few seconds are in view, so a change of pace can be seen coming:
// an unexpected change would test the person's reactions and not the camera.
// Thin on a plain ground, because a large bright shape that grows and shrinks
// would light the person in time with their breathing.
const BEHIND_MS = 2000, AHEAD_MS = 7000
const WORDS = { in: 'Breathe in', top: 'Hold', out: 'Breathe out', rest: 'Rest' }

export default function PacerLine({ cues, startsAt }) {
  const ref = useRef(null), word = useRef(null)
  useEffect(() => {
    let raf = 0
    const holdAt = cues.filter(c => c.restMs > 3000).map(c => c.t + c.inMs + c.topMs + c.outMs)
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const cv = ref.current
      if (!cv) return
      const now = performance.now(), dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr) }
      const css = getComputedStyle(cv), col = (n) => css.getPropertyValue(n).trim(), ctx = cv.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      const x = (t) => (t - now + BEHIND_MS) / (BEHIND_MS + AHEAD_MS) * W, y = (s) => H - 16 - s * (H - 32)
      ctx.strokeStyle = col('--pk'); ctx.lineWidth = 3; ctx.lineJoin = 'round'
      ctx.beginPath()
      for (let t = now - BEHIND_MS, first = true; t <= now + AHEAD_MS; t += 40, first = false) {
        const s = pacerAt(cues, t).size
        if (first) ctx.moveTo(x(t), y(s)); else ctx.lineTo(x(t), y(s))
      }
      ctx.stroke()
      const p = pacerAt(cues, now)
      ctx.fillStyle = col('--pkdd')
      ctx.beginPath(); ctx.arc(x(now), y(p.size), 10, 0, 2 * Math.PI); ctx.fill()
      const text = now < startsAt ? 'Get ready' : p.phase === 'rest' && holdAt.some(t => now >= t && now < t + 10000) ? 'Hold' : WORDS[p.phase]
      if (word.current && word.current.textContent !== text) word.current.textContent = text
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [cues, startsAt])
  return (
    <div style={S.box}>
      <canvas ref={ref} style={S.line} role="img" aria-label="The breathing to follow: up is in, down is out" />
      <span ref={word} style={S.word}>Get ready</span>
    </div>
  )
}

const S = {
  box: { width: '100%', maxWidth: 640, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 },
  line: { width: '100%', height: 200, display: 'block' },
  word: { fontSize: 20, fontWeight: 600, color: 'var(--tx)' },
}
