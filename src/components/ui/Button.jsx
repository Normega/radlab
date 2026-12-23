import { Link } from 'react-router-dom'

/**
 * Button — the one button (2026-12-23). PrimaryCTA and SecondaryCTA are this
 * component under their Figma names and look exactly as they did.
 *
 *   variant  primary    filled pink. One per screen: the thing to do next.
 *            secondary  grey outline. The other option of a pair.
 *            onPink     white, for a pink ground.
 *            quiet      no border, pink text. A minor action beside content.
 *            danger     red outline. Deletes or ends something.
 *   size     md (default, 16px) · sm (14px, for toolbars and table rows)
 *   busy     working: disabled, and announced as busy
 *
 * `to` renders a <Link>; `href` an <a> in a new tab; otherwise a <button>.
 * Radius 24 = clickable (Dev Spec §1.3).
 */
export default function Button({
  to, href, variant = 'primary', size = 'md', disabled = false, busy = false,
  type = 'button', style, children, ...rest
}) {
  const off = disabled || busy
  const s = {
    ...S.base, ...S.size[size], ...S.variant[variant],
    ...(off ? S.off[variant] ?? S.off.outline : null),
    ...style,
  }
  if (to && !off) return <Link to={to} style={s} {...rest}>{children}</Link>
  if (href && !off) return <a href={href} target="_blank" rel="noopener noreferrer" style={s} {...rest}>{children}</a>
  return (
    <button type={type} disabled={off} aria-busy={busy || undefined} style={s} {...rest}>
      {children}
    </button>
  )
}

const S = {
  base: {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    borderRadius: 24, border: 'none', background: 'transparent',
    fontFamily: '"DM Sans", system-ui, sans-serif', fontWeight: 600, lineHeight: 1.5,
    whiteSpace: 'nowrap', textDecoration: 'none', cursor: 'pointer',
    transition: 'background 0.15s ease, color 0.15s ease, border-color 0.15s ease',
  },
  size: {
    md: { padding: '10px 16px', fontSize: 16 },   // 10px: the Figma component's own padding
    sm: { padding: '4px 16px', fontSize: 14, minHeight: 32, boxSizing: 'border-box' },
  },
  variant: {
    primary:   { background: 'var(--pkd)', color: '#fff' },
    secondary: { border: '1px solid var(--tx2)', color: 'var(--tx2)' },
    onPink:    { background: 'var(--bgc)', color: 'var(--pkd)' },
    quiet:     { color: 'var(--pkd)' },
    danger:    { border: '1px solid var(--err-tx)', color: 'var(--err-tx)' },
  },
  off: {
    primary: { background: 'var(--gy)', color: '#fff', cursor: 'default' },
    onPink:  { background: 'var(--gy)', color: '#fff', cursor: 'default' },
    outline: { cursor: 'default', opacity: 0.55 },
  },
}
