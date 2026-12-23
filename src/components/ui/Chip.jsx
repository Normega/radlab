/**
 * Chip — a small status label that is not clickable (2026-12-23).
 *
 *   tone  neutral (default) · pink (current, highlighted) · error
 *
 * Only tones the design system has colours for. Success, warning and info wait
 * for Norm and Gerold to choose theirs; add them here, as tokens, when they do.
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
  error:   { background: 'var(--err-bg)', borderColor: 'var(--err-bd)', color: 'var(--err-tx)' },
}
