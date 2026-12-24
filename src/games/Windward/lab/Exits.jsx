import { useCallback, useEffect, useRef } from 'react'
import Button from '../../../components/ui/Button'
import { DIZZY, PLAY, SAFETY, STOP } from './copy'

// Answers the touch itself: a phone makes no click for a second finger while the first
// is still down on a pad.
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
    <div className="wwl-exits">
      <NowButton variant="secondary" data-exit="stop" onNow={onStop}>{PLAY.stop}</NowButton>
      <NowButton variant="danger" data-exit="dizzy" aria-label={PLAY.dizzyLabel} onNow={onDizzy}>{PLAY.dizzy}</NowButton>
    </div>
  )
}

// note: how to press, when the round stopped because no kites came.
export function StopPanel({ note, onDizzy, onGoOn, onSmaller, onEnd, endWord }) {
  return (
    <Panel key="stop" title={STOP.title} lines={[note, STOP.line, ...SAFETY].filter(Boolean)} onClose={onGoOn}>
      <NowButton variant="danger" onNow={onDizzy}>{PLAY.dizzy}</NowButton>
      <NowButton onNow={onGoOn}>{STOP.goOn}</NowButton>
      {onSmaller && <NowButton variant="secondary" onNow={onSmaller}>{STOP.smaller}</NowButton>}
      <NowButton variant="secondary" onNow={onEnd}>{endWord}</NowButton>
    </Panel>
  )
}
export function DizzyPanel({ onClose }) {
  return (
    <Panel key="dizzy" title={DIZZY.title} lines={DIZZY.lines} onClose={onClose}>
      <NowButton onNow={onClose}>{DIZZY.next}</NowButton>
    </Panel>
  )
}

// A browser may close a dialog on a second Esc whatever the page says; that is the
// same as onClose.
function Panel({ title, lines, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => { if (!ref.current.open) ref.current.showModal() }, [])
  return (
    <dialog ref={ref} className="ui-modal wwl-panel" aria-labelledby="wwl-panel-title" onCancel={(e) => e.preventDefault()} onClose={onClose}>
      <h2 id="wwl-panel-title">{title}</h2>
      {lines.map((l) => <p key={l}>{l}</p>)}
      <div className="wwl-actions">{children}</div>
    </dialog>
  )
}
