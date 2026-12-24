/**
 * Card — white container, 12px radius, hairline border (2026-12-23).
 * `as` picks the element (section, li, article …); `title` adds a serif heading.
 */
export default function Card({ as: Tag = 'div', title, titleAs: Title = 'h2', style, children, ...rest }) {
  return (
    <Tag style={{ ...S.card, ...style }} {...rest}>
      {title && <Title style={S.title}>{title}</Title>}
      {children}
    </Tag>
  )
}

const S = {
  card:  { background: 'var(--bgc)', border: '1px solid var(--bd)', borderRadius: 12, padding: 24, boxSizing: 'border-box' },
  title: { fontFamily: '"DM Serif Display", Georgia, serif', fontWeight: 400, fontSize: 20, lineHeight: 1.3, color: 'var(--tx)', margin: '0 0 16px' },
}
