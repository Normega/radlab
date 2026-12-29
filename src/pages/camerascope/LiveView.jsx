import { useEffect, useRef, useState } from 'react'
import Button from '../../components/ui/Button'
import { compareLive } from '../../games/shared/breath/breathEvents.js'

// Full-screen live tracking, over the camera picture (which CameraScope places
// underneath). The word and the ribbon come from the live detector, so what is
// shown is what a game would get.

const WORDS = {
  learning: 'Learning your breathing', inhale: 'Breathing in', exhale: 'Breathing out', still: 'Still', unknown: 'Can’t tell',
}
const HINTS = {
  learning: 'Sit still and breathe normally for about 20 seconds.',
  still: 'No breathing movement: a hold, a pause, or nobody there.',
}
// What the live detector gives as its reason, in words for the screen.
const REASONS = {
  Moving: ['Moving', 'Breaths are not counted until you are still.'],
  Recalibrating: ['Recalibrating', 'You moved. Sit still and breathe normally for about 10 seconds.'],
  'Not sure': ['Can’t tell', 'The movement does not look like breathing.'],
}
const WINDOW_MS = 24000
const DRAW_MS = 30

export default function LiveView({ liveRef, camRef, tagRef, hasTag, cameraOk, onClose }) {
  const [now, setNow] = useState({ state: 'learning', reason: '', count: 0, rate: NaN, ratio: NaN, evenness: NaN, unknown: 0, match: null })
  const [from, setFrom] = useState(() => performance.now())
  const matchRef = useRef(null)

  useEffect(() => {
    let tick = 0
    const id = setInterval(() => {
      const L = liveRef.current
      if (!L) return
      if (tick++ % 4 === 0) {
        const cam = camRef.current?.history(32000)
        try { matchRef.current = hasTag && cam?.t.length > 60 ? compareLive(cam, tagRef.current) : null } catch { matchRef.current = null }
      }
      const s = L.summary()
      setNow({
        state: L.state, reason: L.reason, ...s, unknown: L.unknownShare,
        count: L.breaths.filter(b => b.on >= from).length,
        match: matchRef.current && { r: matchRef.current.r, lagMs: matchRef.current.lagMs },
      })
    }, 250)
    return () => clearInterval(id)
  }, [liveRef, camRef, tagRef, hasTag, from])

  const state = cameraOk ? now.state : 'unknown'
  const [why, whyHint] = (cameraOk && state === 'unknown' && REASONS[now.reason]) || []
  const hint = !cameraOk ? 'The camera has stopped.' : whyHint ?? (state === 'unknown' ? now.reason : HINTS[state] || '')
  return (
    <div style={S.overlay} role="dialog" aria-label="Live breath tracking">
      <div style={S.top}>
        <div style={S.pill}><Button variant="onPink" onClick={onClose}>Close</Button></div>
        <div style={S.countBox}>
          <span style={S.count}>{now.count}</span>
          <span style={S.small}>{now.count === 1 ? 'breath' : 'breaths'}</span>
        </div>
      </div>
      <div style={S.panel}>
        <div style={S.words}>
          <span style={S.state} aria-live="polite">{why ?? WORDS[state]}</span>
          <span style={S.hint}>{hint}</span>
        </div>
        <Ribbon liveRef={liveRef} matchRef={matchRef} />
        <dl style={S.stats}>
          <Stat name="A minute" value={num(now.rate, 1)} />
          <Stat name="Out to in" value={Number.isFinite(now.ratio) ? `${now.ratio.toFixed(1)} : 1` : '–'} />
          <Stat name="Evenness" value={Number.isFinite(now.evenness) ? `${Math.round(100 * now.evenness)}%` : '–'} />
          <Stat name="Usable" value={`${Math.round(100 * (1 - now.unknown))}%`} />
        </dl>
        <div style={S.foot}>
          <span style={S.hint}>
            {!hasTag ? 'Connect the tag to compare.'
              : !now.match ? 'Comparing with the tag needs about 30 seconds.'
                : `Tag match ${Math.round(100 * now.match.r)}%, camera ${Math.abs(Math.round(now.match.lagMs))} ms ${now.match.lagMs >= 0 ? 'later' : 'earlier'}.`}
          </span>
          <Button variant="onPink" onClick={() => setFrom(performance.now())}>Restart count</Button>
        </div>
      </div>
    </div>
  )
}

const num = (v, d) => (Number.isFinite(v) ? v.toFixed(d) : '–')
function Stat({ name, value }) {
  return <div style={S.stat}><dt style={S.small}>{name}</dt><dd style={S.value}>{value}</dd></div>
}

// The last 24 s: the live trace, filled while breathing in, each finished breath
// labelled with its length, unknown stretches left out, and the tag's trace behind.
function Ribbon({ liveRef, matchRef }) {
  const ref = useRef(null)
  useEffect(() => {
    let raf = 0, c = null, mid = null, half = null
    let drawn = 0
    const draw = (at) => {
      raf = requestAnimationFrame(draw)
      if (at - drawn < DRAW_MS) return                       // 30 a second is plenty, and keeps the phone cool
      drawn = at
      const cv = ref.current, L = liveRef.current
      if (!cv || !L) return
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr) }
      if (!c) { const cs = getComputedStyle(cv), g = (n) => cs.getPropertyValue(n).trim(); c = { pk: g('--pk'), white: g('--bgc'), tag: g('--info-bd') } }
      const ctx = cv.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      const { t, v } = L.trace
      if (t.length < 10) return
      const end = performance.now(), x = (ms) => W - 12 - (end - ms) / WINDOW_MS * (W - 12)
      let i0 = t.length - 1
      while (i0 > 0 && end - t[i0 - 1] < WINDOW_MS) i0--
      let lo = Infinity, hi = -Infinity
      for (let i = i0; i < t.length; i++) { lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]) }
      const wantHalf = Math.max(0.6 * (L.depth || 0), 0.55 * (hi - lo), 0.2), wantMid = (lo + hi) / 2
      mid = mid == null ? wantMid : mid + 0.08 * (wantMid - mid)
      half = half == null ? wantHalf : half + 0.08 * (wantHalf - half)
      const base = H - 8, y = (q) => 24 + (H - 40) * (0.5 - (q - mid) / (2 * half))

      const m = matchRef.current
      if (m) {
        ctx.strokeStyle = c.tag; ctx.lineWidth = 2; ctx.globalAlpha = 0.9
        let s = 0, k = 0                                        // sit the tag on the camera's middle
        for (let i = i0; i < t.length; i++) { s += v[i]; k++ }
        const off = s / k
        ctx.beginPath()
        let pen = false
        m.t.forEach((ms, i) => { if (end - ms > WINDOW_MS) return; if (pen) ctx.lineTo(x(ms), y(m.v[i] + off)); else ctx.moveTo(x(ms), y(m.v[i] + off)); pen = true })
        ctx.stroke()
      }

      const spans = L.breaths.filter(b => end - b.end < WINDOW_MS).map(b => [b.on, b.peak])
      if (L.current) spans.push([L.current.on, L.current.peak ?? end])
      ctx.fillStyle = c.pk; ctx.globalAlpha = 0.45
      for (const [a, b] of spans) {
        ctx.beginPath()
        let any = false, lastX = 0
        for (let i = i0; i < t.length; i++) {
          const at = t[i] - 190                                 // the trace is drawn where it happened
          if (at < a || at > b) continue
          if (!any) { ctx.moveTo(x(at), base); any = true }
          lastX = x(at); ctx.lineTo(lastX, y(v[i]))
        }
        if (any) { ctx.lineTo(lastX, base); ctx.fill() }
      }
      ctx.globalAlpha = 1
      ctx.strokeStyle = c.white; ctx.lineWidth = 3; ctx.lineJoin = 'round'
      ctx.beginPath()
      for (let i = i0; i < t.length; i++) { const px = x(t[i] - 190); if (i === i0) ctx.moveTo(px, y(v[i])); else ctx.lineTo(px, y(v[i])) }
      ctx.stroke()
      const n = t.length - 1, known = L.state !== 'unknown' && L.state !== 'learning'
      ctx.fillStyle = known ? c.pk : c.white
      ctx.beginPath(); ctx.arc(x(t[n] - 190), y(v[n]), 7, 0, 2 * Math.PI); ctx.fill()
      ctx.strokeStyle = c.white; ctx.lineWidth = 2; ctx.stroke()

      ctx.font = '600 14px "DM Sans", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = c.white
      for (const b of L.breaths) {
        const at = x((b.on + b.end) / 2)
        if (at < 16 || end - b.end > WINDOW_MS) continue
        ctx.fillText(`${((b.end - b.on) / 1000).toFixed(1)} s`, at, 12)
      }
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [liveRef, matchRef])
  return <canvas ref={ref} style={S.ribbon} role="img" aria-label="Breathing over the last 24 seconds, in-breaths filled, each breath labelled with its length" />
}

const SANS = '"DM Sans", system-ui, sans-serif', SCRIM = 'color-mix(in srgb, var(--tx) 78%, transparent)'
const S = {
  overlay: { position: 'fixed', inset: 0, zIndex: 32, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', color: 'var(--bgc)', fontFamily: SANS, overflowY: 'auto', overscrollBehavior: 'contain' },
  top: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: 16 },
  pill: { borderRadius: 24, background: 'var(--bgc)' },
  countBox: { display: 'flex', flexDirection: 'column', alignItems: 'center', background: SCRIM, borderRadius: 12, padding: '8px 16px', minWidth: 64 },
  count: { fontSize: 36, fontWeight: 600, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' },
  small: { fontSize: 14, lineHeight: 1.3 },
  panel: { background: 'var(--tx)', minHeight: '44dvh', boxSizing: 'border-box', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 },
  words: { display: 'flex', flexDirection: 'column', minHeight: 64 },
  state: { fontFamily: '"DM Serif Display", Georgia, serif', fontSize: 28, lineHeight: 1.2 },
  hint: { fontSize: 16, lineHeight: 1.4 },
  ribbon: { width: '100%', height: 144, flex: '1 1 144px', display: 'block' },
  stats: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8, margin: 0 },
  stat: { display: 'flex', flexDirection: 'column', justifyContent: 'space-between' },
  value: { fontSize: 20, fontWeight: 600, margin: 0, fontVariantNumeric: 'tabular-nums' },
  foot: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
}
