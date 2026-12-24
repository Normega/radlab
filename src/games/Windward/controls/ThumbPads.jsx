import { useCallback, useEffect, useRef, useState } from 'react'
import { useFingers, useLook, useQuietGlass } from './glass'
import { timeOf } from './fingers'
import { WORDS } from './words'
import './controls.css'

const KEYS = { ArrowUp: 'in', ArrowDown: 'out' }

// A track for one thumb. The first finger down is the thumb; any other is ignored.
export default function ThumbPads({ round, live, now, onChange, words }) {
  const w = { ...WORDS, ...words }
  const glass = useQuietGlass()
  const track = useRef(null)
  const knob = useRef(null)
  const finger = useRef(null)
  const [on, setOn] = useState(false)
  useFingers({ to: round, round, live, now, onChange, keys: KEYS })
  const { thumb } = round

  const lift = useCallback((t) => { if (finger.current !== null) { finger.current = null; thumb.up(t) } }, [thumb])
  useEffect(() => { if (!live) lift(now()) }, [live, lift, now])
  const place = (e) => {
    const box = track.current.getBoundingClientRect()
    const y = Math.min(box.height - 32, Math.max(32, e.clientY - box.top))
    knob.current.style.transform = `translate(-50%, ${y - box.height / 2}px)`
  }
  const joining = useLook(useCallback(() => (round.view(now()).state === 'wait' ? 'join' : ''), [round, now])) === 'join'
  const end = (e) => {
    if (finger.current !== null && e.pointerId !== finger.current) return
    lift(timeOf(e)); setOn(false); onChange()
  }
  return (
    <div className="wwc" ref={glass}>
      <button
        type="button" ref={track} data-track className={`wwc-track${on && live ? ' is-held' : ''}`} aria-label={w.track} aria-disabled={!live}
        onPointerDown={(e) => {
          if (!live || finger.current !== null || (e.pointerType === 'mouse' && e.button !== 0)) return
          try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* it still counts */ }
          finger.current = e.pointerId
          thumb.down(timeOf(e), e.clientY)
          setOn(true); place(e); onChange()
        }}
        onPointerMove={(e) => { if (e.pointerId === finger.current) { thumb.move(timeOf(e), e.clientY); place(e) } }}
        onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      >
        <span className="wwc-up">↑ {w.up}</span>
        <span className="wwc-knob" ref={knob} aria-hidden="true" />
        <span className={`wwc-down${joining ? ' is-due' : ''}`}>↓ {w.down}</span>
      </button>
    </div>
  )
}
