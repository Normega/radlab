// "stop" and "dizzy or short of air", the same on every screen between the first and
// the last, and the panels they open.

import { useCallback, useEffect, useRef } from 'react'
import Button from '../../../components/ui/Button'
import { DIZZY, PLAY, SAFETY, STOP } from './copy'

// A button that answers the touch itself. Phones make no click for a second finger
// while the first is down, so with a thumb on a pad an ordinary button does nothing.
// Keys and screen readers arrive as clicks with no detail. The touch makes no click of
// its own, which would land on whatever the button's screen gives way to.
function NowButton({ onNow, ...rest }) {
  const quiet = useCallback((el) => {
    if (!el) return undefined
    const no = (e) => e.preventDefault()
    el.addEventListener('touchstart', no, { passive: false })
    return () => el.removeEventListener('touchstart', no)
  }, [])
  return (
    <Button
      ref={quiet} {...rest}
      onPointerDown={(e) => { if (e.pointerType !== 'mouse' || e.button === 0) onNow() }}
      onClick={(e) => { if (e.detail === 0) onNow() }}
    />
  )
}

export function Exits({ onStop, onDizzy }) {
  return (
    <div className="wct-exits">
      <NowButton variant="secondary" data-exit="stop" className="wct-exit" onNow={onStop}>{PLAY.stop}</NowButton>
      <NowButton variant="danger" data-exit="dizzy" className="wct-exit" aria-label={PLAY.dizzyLabel} onNow={onDizzy}>{PLAY.dizzy}</NowButton>
    </div>
  )
}

// open: null | 'stop' | 'dizzy'
export function ExitPanel({ open, onDizzy, onCarryOn, onFinish, onResults }) {
  if (!open) return null
  if (open === 'dizzy') {
    return (
      <Panel key="dizzy" title={DIZZY.title} lines={DIZZY.lines} onClose={onResults}>
        <NowButton onNow={onResults}>{DIZZY.next}</NowButton>
      </Panel>
    )
  }
  return (
    <Panel key="stop" title={STOP.title} lines={[STOP.line, ...SAFETY]} onClose={onCarryOn}>
      <NowButton variant="danger" onNow={onDizzy}>{PLAY.dizzy}</NowButton>
      <NowButton onNow={onCarryOn}>{STOP.carryOn}</NowButton>
      <NowButton variant="secondary" onNow={onFinish}>{STOP.finish}</NowButton>
    </Panel>
  )
}

// The first button, dizzy, takes the focus. A browser may close a dialog on a second Esc
// whatever the page says; that carries on, or shows the results.
function Panel({ title, lines, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => { ref.current.showModal() }, [])
  return (
    <dialog ref={ref} className="ui-modal wct-panel" aria-labelledby="wct-panel-title" onCancel={(e) => e.preventDefault()} onClose={onClose}>
      <h2 id="wct-panel-title">{title}</h2>
      {lines.map((l) => <p key={l}>{l}</p>)}
      <div className="wct-actions">{children}</div>
    </dialog>
  )
}
