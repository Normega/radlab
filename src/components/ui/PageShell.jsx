import EyebrowLabel from './EyebrowLabel'

/**
 * PageShell — the frame of an ordinary page (2026-12-23): one <main>, one <h1>
 * and one of the two shared widths, so the column stops moving as people go from
 * page to page. The tab title is set by route, in src/components/titleFor.js.
 *
 *   width  lg (1120px, grids and data) · sm (840px, reading and forms)
 *
 * The page brings its own nav; this starts below it.
 */
export default function PageShell({ title, eyebrow, intro, actions, width = 'lg', children }) {
  return (
    <main className="ui-page" style={{ maxWidth: `var(--container-${width})` }}>
      <header style={S.head}>
        <div style={S.words}>
          {eyebrow && <EyebrowLabel variant="nobg">{eyebrow}</EyebrowLabel>}
          <h1 style={S.title}>{title}</h1>
          {intro && <p style={S.intro}>{intro}</p>}
        </div>
        {actions && <div style={S.actions}>{actions}</div>}
      </header>
      {children}
    </main>
  )
}

const S = {
  head:    { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, marginBottom: 32 },
  words:   { flex: '1 1 320px', minWidth: 0 },
  title:   { fontFamily: '"DM Serif Display", Georgia, serif', fontWeight: 400, fontSize: 36, lineHeight: 1.2, color: 'var(--tx)', margin: 0 },
  intro:   { fontFamily: '"DM Sans", system-ui, sans-serif', fontSize: 16, lineHeight: 1.6, color: 'var(--tx2)', margin: '8px 0 0', maxWidth: 640 },
  actions: { display: 'flex', flexWrap: 'wrap', gap: 8 },
}
