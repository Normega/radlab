import { useId } from 'react'

/**
 * Field — a labelled input, select or textarea with a hint and an error (2026-12-23).
 *
 *   <Field label="Study name" value={…} onChange={…} />
 *   <Field as="select" label="Status" …><option>…</option></Field>
 *   <Field as="textarea" rows={4} label="Notes" error={problem} … />
 *
 * The label, hint and error are tied to the control for screen readers, and an
 * error is announced. For onboarding forms keep FillableBox (its Figma component,
 * mono label); this is for everything else.
 */
export default function Field({ as: Tag = 'input', label, hint, error, id, style, inputStyle, children, ...rest }) {
  const auto = useId()
  const inputId = id ?? auto
  const describedBy = [hint && `${inputId}-hint`, error && `${inputId}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div style={{ ...S.wrap, ...style }}>
      {label && <label htmlFor={inputId} style={S.label}>{label}</label>}
      <Tag
        id={inputId}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        style={{ ...S.input, ...(Tag === 'textarea' ? S.textarea : null), ...(error ? S.bad : null), ...inputStyle }}
        {...rest}
      >
        {children}
      </Tag>
      {hint && <p id={`${inputId}-hint`} style={S.hint}>{hint}</p>}
      {error && <p id={`${inputId}-error`} role="alert" style={S.error}>{error}</p>}
    </div>
  )
}

const SANS = '"DM Sans", system-ui, sans-serif'
const S = {
  wrap:  { display: 'flex', flexDirection: 'column', gap: 4, width: '100%' },
  label: { fontFamily: SANS, fontWeight: 600, fontSize: 14, lineHeight: 1.5, color: 'var(--tx)' },
  // 16px text: anything smaller makes iOS zoom the page when the field is tapped.
  input: {
    minHeight: 44, padding: '0 16px', boxSizing: 'border-box', width: '100%',
    background: 'var(--bgc)', border: '1px solid var(--bds)', borderRadius: 12,
    fontFamily: SANS, fontSize: 16, lineHeight: 1.5, color: 'var(--tx)',
  },
  textarea: { padding: '8px 16px', resize: 'vertical' },
  bad:   { borderColor: 'var(--err-tx)' },
  hint:  { margin: 0, fontFamily: SANS, fontSize: 14, lineHeight: 1.5, color: 'var(--tx2)' },
  error: { margin: 0, fontFamily: SANS, fontSize: 14, lineHeight: 1.5, color: 'var(--err-tx)' },
}
