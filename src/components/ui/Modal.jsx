import { useEffect, useId, useRef } from 'react'

/**
 * Modal — a dialog over the page (2026-12-23). Built on <dialog>, so the browser
 * keeps the keyboard inside it, closes it on Escape and returns focus after.
 *
 *   <Modal open={open} onClose={() => setOpen(false)} title="Delete this study?"
 *          actions={<><Button variant="secondary" …>Cancel</Button><Button variant="danger" …>Delete</Button></>}>
 *     …
 *   </Modal>
 *
 * Pressing the backdrop closes it too, unless `sticky` (a form with typing in it).
 */
export default function Modal({ open, onClose, title, actions, sticky = false, wide = false, children }) {
  const ref = useRef(null)
  const titleId = useId()

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  if (!open) return null
  return (
    <dialog
      ref={ref}
      className="ui-modal"
      aria-labelledby={title ? titleId : undefined}
      style={{ maxWidth: wide ? 'var(--container-sm)' : 480 }}
      onCancel={(e) => { e.preventDefault(); onClose?.() }}
      onMouseDown={(e) => { if (e.target === ref.current && !sticky) onClose?.() }}
    >
      <div style={S.box}>
        {title && <h2 id={titleId} style={S.title}>{title}</h2>}
        {children}
        {actions && <div style={S.actions}>{actions}</div>}
      </div>
    </dialog>
  )
}

const S = {
  box:     { padding: 24, fontFamily: '"DM Sans", system-ui, sans-serif', fontSize: 16, lineHeight: 1.6, color: 'var(--tx)' },
  title:   { fontFamily: '"DM Serif Display", Georgia, serif', fontWeight: 400, fontSize: 20, lineHeight: 1.3, margin: '0 0 16px' },
  actions: { display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8, marginTop: 24 },
}
