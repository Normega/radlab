import { useEffect, useId, useRef } from 'react'
import { INK } from '../paper/index.js'
import { Card } from './Paper.jsx'

// The ink frame means "you can press this". A real button underneath.
//   quiet  the option not suggested: a greyer frame, lighter weight
//   held   drawn pressed in, with hatching (a pad being held down)
//   big    a breath pad
//   hint   a key name, in mono
export function InkButton({ quiet = false, held, big = false, wide = false, hint, className = '', children, type = 'button', ...rest }) {
  const cls = ['ww-btn', quiet && 'ww-btn--quiet', big && 'ww-btn--big', wide && 'ww-btn--wide', held && 'is-held', className].filter(Boolean).join(' ')
  return (
    <button type={type} className={cls} {...rest}>
      {children}
      {hint && <span className="ww-btn-hint">{hint}</span>}
    </button>
  )
}

// A stamped label in mono. Written in lower case; it is never upper-cased here.
export function Label({ as: Tag = 'p', plum = false, className = '', children, ...rest }) {
  return <Tag className={`ww-label ${plum ? 'ww-label--plum' : ''} ${className}`} {...rest}>{children}</Tag>
}

// A modal on a card. Native <dialog>: focus is held inside it and Esc closes it.
export function Dialog({ open, onClose, title, children, actions, dismissable = true, edge = 'deckle' }) {
  const ref = useRef(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} className="ww-dialog" aria-labelledby={title ? id : undefined}
      onCancel={(e) => { if (!dismissable) e.preventDefault() }}
      onClose={() => onClose?.()}>
      <Card edge={edge} lift>
        {title && <h2 className="ww-name" id={id} style={{ marginBottom: 12 }}>{title}</h2>}
        {children}
        {actions && <div className="ww-dialog-actions">{actions}</div>}
      </Card>
    </dialog>
  )
}

// One to six, no midpoint. Radio buttons underneath: arrow keys move, each is 48 px or more.
export function Picker({ legend, value, onChange, low, high, name, count = 6, disabled = false }) {
  const auto = useId()
  return (
    <fieldset className="ww-pick" disabled={disabled}>
      <legend>{legend}</legend>
      <div className="ww-pick-row">
        {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
          <label key={n}>
            <input type="radio" name={name ?? auto} value={n} checked={value === n} onChange={() => onChange?.(n)} />
            <span>{n}</span>
          </label>
        ))}
      </div>
      {(low || high) && <div className="ww-pick-ends"><span>{low}</span><span>{high}</span></div>}
    </fieldset>
  )
}

const RING = <svg width="24" height="28" viewBox="0 0 24 28" aria-hidden="true"><circle cx="12" cy="14" r="6" fill="#f6efe0" stroke={INK} strokeWidth="2" /></svg>
const KITE = <svg width="24" height="28" viewBox="0 0 24 28" aria-hidden="true"><path d="M12 2 L19 13 L12 26 L5 13 Z" fill={INK} stroke={INK} strokeWidth="1.5" strokeLinejoin="round" /></svg>

// A 0 to 100 line with no mark on it until the player makes one.
//   value      null until marked
//   marks      earlier answers to show: [{ at, kind: 'before' | 'after' }] (a ring, then a kite)
//   readOnly   show marks only
//   decline    the words for "prefer not to answer"; onDecline is called when it is pressed
export function RatingLine({ label, low, high, value = null, onChange, marks = [], readOnly = false, decline, onDecline, unmarked }) {
  const id = useId()
  const set = (v) => onChange?.(Math.max(0, Math.min(100, Math.round(v))))
  // a first press at the middle changes nothing in a native range, so read the place ourselves
  const place = (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    set(((e.clientX - box.left - 10) / (box.width - 20)) * 100)
  }
  return (
    <div className={`ww-rate ${readOnly ? 'ww-rate--read' : ''}`}>
      {label && <div className="ww-rate-q" id={id}>{label}</div>}
      <div className="ww-rate-track">
        {marks.map((m, i) => <span key={i} className="ww-rate-mark" style={{ left: `${m.at}%` }}>{m.kind === 'before' ? RING : KITE}</span>)}
        {value != null && <span className="ww-rate-mark" style={{ left: `${value}%` }}>{KITE}</span>}
        {!readOnly && (
          <input type="range" min="0" max="100" step="1" value={value ?? 50} aria-labelledby={label ? id : undefined}
            aria-valuetext={value == null ? unmarked : `${value}`}
            onPointerDown={place}
            onKeyDown={(e) => { if (value == null && /^(Arrow|Home|End|Page)/.test(e.key)) set(50) }}
            onChange={(e) => set(Number(e.target.value))} />
        )}
      </div>
      <div className="ww-rate-ends"><span>{low}</span><span>{high}</span></div>
      {decline && !readOnly && <InkButton quiet className="ww-rate-decline" onClick={onDecline}>{decline}</InkButton>}
    </div>
  )
}
