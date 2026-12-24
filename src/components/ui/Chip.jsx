/**
 * Chip — a small status label that is not clickable (2026-12-23).
 *
 *   tone  neutral (default) · pink (current, highlighted) ·
 *         success · warning · info · error
 *
 * The word carries the meaning, never the colour alone.
 */
export default function Chip({ tone = 'neutral', style, children, ...rest }) {
  return <span style={{ ...S.chip, ...S[tone], ...style }} {...rest}>{children}</span>
}

const S = {
  chip: {
    display: 'inline-flex', alignItems: 'center', padding: '0 8px', minHeight: 24, borderRadius: 12,
    border: '1px solid', fontFamily: '"DM Sans", system-ui, sans-serif', fontWeight: 600, fontSize: 12,
    lineHeight: 1.5, whiteSpace: 'nowrap', boxSizing: 'border-box',
  },
  neutral: { background: 'var(--bgc)',    borderColor: 'var(--bds)',    color: 'var(--tx2)' },
  pink:    { background: 'var(--bgp)',    borderColor: 'var(--pkbs)',   color: 'var(--pkdd)' },
  success: { background: 'var(--ok-bg)',   borderColor: 'var(--ok-bd)',   color: 'var(--ok-tx)' },
  warning: { background: 'var(--warn-bg)', borderColor: 'var(--warn-bd)', color: 'var(--warn-tx)' },
  info:    { background: 'var(--info-bg)', borderColor: 'var(--info-bd)', color: 'var(--info-tx)' },
  error:   { background: 'var(--err-bg)', borderColor: 'var(--err-bd)', color: 'var(--err-tx)' },
}
