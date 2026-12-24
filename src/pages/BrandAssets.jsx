import { useState } from 'react'

/*
 * /brand — the RADlab design system and brand assets, in one hidden, unlinked page.
 *
 * Source of truth for the tokens below: src/index.css (:root) and tailwind.config.js,
 * which mirror resources/designhandoff/RADlab-Onboarding-Redesign-V1-Dev-Spec.md §1,
 * the gate rulings in design-audit/DRIFT-REPORT.md §9, and the 2026-08-26 adoption of
 * the expanded Figma system (Brand_Aug26_2026.fig, "RADLAB Official Design System").
 * website.md §9 summarises the same set in prose. If you change a token, change it in
 * all of those places.
 *
 * The 2026-08-26 adoption took the Figma expansion's additions (semantic colour layer,
 * named type styles, spacing scale, effects, layout containers) but kept three settled
 * rulings where the Figma conflicted: the 12/24/50% radii rule (no radius/sm 8px),
 * the type scale (no 24px steps), and the translucent rgba border tokens (no opaque
 * border aliases). Body/XS 10px was declined too, then adopted 2026-09-04 for hint
 * text, captions and fine print only (Norm, 2026-10-04: avoid it where possible),
 * which makes the scale seven steps: 10 / 12 / 14 / 16 / 20 / 28 / 36. See the
 * "Implementation status" section below and docs/markdowns/brand_enforcement_plan.md.
 *
 * The "Implementation status" section is deliberately honest about what the live
 * site does versus what the system specifies — see design-audit/DRIFT-REPORT-2026-08-12.md
 * for the measurements behind those numbers. Keep them in sync or delete them; a
 * stale compliance claim is worse than none.
 */

const SERIF = "'DM Serif Display', Georgia, serif"
const SANS  = "'DM Sans', system-ui, sans-serif"
const MONO  = "'Space Mono', 'Courier New', monospace"

// Primitives — the raw values. Semantic tokens below alias these; use the semantic
// token in code, the primitive name when talking to design.
const PRIMITIVES = [
  { name: 'pink/50',     hex: '#FCF0F5', token: '--bg' },
  { name: 'pink/100',    hex: '#FBEAF3', token: '--bgp' },
  { name: 'pink/500',    hex: '#F068A4', token: '--pk' },
  { name: 'pink/700',    hex: '#BA417A', token: '--pkd' },
  { name: 'pink/800',    hex: '#A3396B', token: '--pkdd' },
  { name: 'neutral/0',   hex: '#FFFFFF', token: '--bgc' },
  { name: 'neutral/400', hex: '#ABADB0', token: '--gy' },
  { name: 'neutral/600', hex: '#6B6C70', token: '--tx2' },
  { name: 'neutral/900', hex: '#1C1C1E', token: '--tx' },
  { name: 'red/50',      hex: '#FCEBEB', token: '--err-bg' },
  { name: 'red/300',     hex: '#F09595', token: '--err-bd' },
  { name: 'red/700',     hex: '#A32D2D', token: '--err-tx' },
  { name: 'green/50',      hex: '#E8F5EC', token: '--ok-bg' },
  { name: 'green/300',     hex: '#8CCBA0', token: '--ok-bd' },
  { name: 'green/700',     hex: '#1F6B3A', token: '--ok-tx' },
  { name: 'amber/50',      hex: '#FDF3DA', token: '--warn-bg' },
  { name: 'amber/300',     hex: '#E6C063', token: '--warn-bd' },
  { name: 'amber/700',     hex: '#7A5200', token: '--warn-tx' },
  { name: 'blue/50',       hex: '#E8F1FB', token: '--info-bg' },
  { name: 'blue/300',      hex: '#92B9E6', token: '--info-bd' },
  { name: 'blue/700',      hex: '#1F5A96', token: '--info-tx' },
]

// Semantic layer (2026-08-26 expansion) — role-named aliases onto the primitives.
const SEMANTIC_GROUPS = [
  {
    group: 'Background',
    items: [
      { name: 'Base',    alias: 'pink/50',     css: '#FCF0F5', token: '--bg',     use: 'Page background' },
      { name: 'Surface', alias: 'neutral/0',   css: '#FFFFFF', token: '--bgc',    use: 'Cards, modals, inputs' },
      { name: 'Tint',    alias: 'pink/100',    css: '#FBEAF3', token: '--bgp',    use: 'Subtle section fills' },
      { name: 'Error',   alias: 'red/50',      css: '#FCEBEB', token: '--err-bg', use: 'Error box fill' },
      { name: 'Success', alias: 'green/50',    css: '#E8F5EC', token: '--ok-bg',   use: 'Saved, done, open' },
      { name: 'Warning', alias: 'amber/50',    css: '#FDF3DA', token: '--warn-bg', use: 'Needs attention soon; nothing has failed' },
      { name: 'Info',    alias: 'blue/50',     css: '#E8F1FB', token: '--info-bg', use: 'Neutral news: a date, a scheduled change' },
    ],
  },
  {
    group: 'Text',
    items: [
      { name: 'Main',        alias: 'neutral/900', css: '#1C1C1E', token: '--tx',     use: 'Headings and body copy' },
      { name: 'Secondary',   alias: 'neutral/600', css: '#6B6C70', token: '--tx2',    use: 'Supporting copy' },
      { name: 'Muted',       alias: 'neutral/400', css: '#ABADB0', token: '--gy',     use: 'Placeholders and disabled text only. Never text people need to read (2.0–2.3 : 1)' },
      { name: 'Accent',      alias: 'pink/700',    css: '#BA417A', token: '--pkd',    use: 'Links, pink labels, any pink text people read (4.6 : 1 on Base, 5.1 on white)' },
      { name: 'Accent Soft', alias: 'pink/500',    css: '#F068A4', token: '--pk',     use: 'Not for text. Fills, borders, dots and bars only (2.6 : 1 on Base)' },
      { name: 'On Action',   alias: 'neutral/0',   css: '#FFFFFF', token: '--bgc',    use: 'Text on filled CTAs' },
      { name: 'Error',       alias: 'red/700',     css: '#A32D2D', token: '--err-tx', use: 'Error message text' },
      { name: 'Success',     alias: 'green/700',   css: '#1F6B3A', token: '--ok-tx',   use: 'Text on the success fill, or on Base or white' },
      { name: 'Warning',     alias: 'amber/700',   css: '#7A5200', token: '--warn-tx', use: 'Text on the warning fill, or on Base or white' },
      { name: 'Info',        alias: 'blue/700',    css: '#1F5A96', token: '--info-tx', use: 'Text on the info fill, or on Base or white' },
    ],
  },
  {
    group: 'Action',
    items: [
      { name: 'Default',  alias: 'pink/700',    css: '#BA417A', token: '--pkd',  use: 'CTA fill, selected options (white label 5.1 : 1)' },
      { name: 'Emphasis', alias: 'pink/800',    css: '#A3396B', token: '--pkdd', use: 'Hover and pressed states' },
      { name: 'Disabled', alias: 'neutral/400', css: '#ABADB0', token: '--gy',  use: 'Inactive controls' },
    ],
  },
  {
    group: 'Icon',
    items: [
      { name: 'Default',   alias: 'neutral/600', css: '#6B6C70', token: '--tx2', use: 'Standard icons' },
      { name: 'Accent',    alias: 'pink/700',    css: '#BA417A', token: '--pkd', use: 'Active or highlighted icons' },
      { name: 'On Action', alias: 'neutral/0',   css: '#FFFFFF', token: '--bgc', use: 'Icons on filled CTAs' },
    ],
  },
  {
    group: 'Overlay',
    items: [
      { name: 'Scrim', alias: 'neutral/400 @ 55%', css: 'rgba(171,173,176,0.55)', token: '--ov-scrim', use: 'Locked or gated content' },
      { name: 'Wash',  alias: 'pink/50 @ 70%',     css: 'rgba(252,240,245,0.70)', token: '--ov-wash',  use: 'Hover wash over cards' },
    ],
  },
]

// Borders keep the translucent supplements — the 2026-08-26 ruling declined the
// Figma expansion's opaque border aliases so borders keep blending over any ground.
const BORDER_TOKENS = [
  { token: '--bd',     value: 'rgba(180, 100, 140, 0.13)', label: 'Border — default',     use: 'Default card and panel border' },
  { token: '--bds',    value: 'rgba(180, 100, 140, 0.25)', label: 'Border — strong',      use: 'Emphasised dividers, menus' },
  { token: '--pkb',    value: 'rgba(240, 104, 164, 0.18)', label: 'Border — pink subtle', use: 'Tinted panels and chips' },
  { token: '--pkbs',   value: 'rgba(240, 104, 164, 0.35)', label: 'Border — pink strong', use: 'Active edges, focus rings' },
  { token: '--err-bd', value: '#F09595',                   label: 'Border — error',       use: 'Error box border (opaque, red/300)' },
  { token: '--ok-bd',   value: '#8CCBA0',                  label: 'Border — success',     use: 'Success box or chip (opaque, green/300)' },
  { token: '--warn-bd', value: '#E6C063',                  label: 'Border — warning',     use: 'Warning box or chip (opaque, amber/300)' },
  { token: '--info-bd', value: '#92B9E6',                  label: 'Border — info',        use: 'Info box or chip (opaque, blue/300)' },
]

// Named type styles (2026-08-26 expansion), constrained to the seven-step scale
// 10 / 12 / 14 / 16 / 20 / 28 / 36 — plus Display/Hero, the one sanctioned exception.
// Not adopted from the Figma: Heading/3 24, Body/XL Emphasis 24 (off-scale).
// Body/XS 10 was adopted 2026-09-04, scoped to hints, captions and fine print.
const TYPE_BLOCKS = [
  {
    family: 'DM Serif Display',
    role: 'Display',
    stack: SERIF,
    weights: '400 only — the family ships one weight; never declare heavier',
    steps: [
      { name: 'Display/Hero', px: 72, weight: 400, sample: 'How sharp is your mind?', role: 'Homepage hero. One per site — the sanctioned exception to the scale' },
      { name: 'Heading/1',    px: 36, weight: 400, sample: 'Meet your Ripple',        role: 'Page titles and the RADlab wordmark' },
      { name: 'Heading/2',    px: 28, weight: 400, sample: 'Still Water',             role: 'Serif focal text: card and panel titles, game titles, auth headings, dialog titles' },
    ],
  },
  {
    family: 'DM Sans',
    role: 'Body',
    stack: SANS,
    weights: '400 and 600',
    steps: [
      { name: 'Body/L Emphasis', px: 16, weight: 600, sample: 'Dashboard',                       role: 'Button labels, nav items, table row labels' },
      { name: 'Body/L',          px: 16, weight: 400, sample: 'Ears & species',                  role: 'Body copy in cards and list rows' },
      { name: 'Body/M',          px: 14, weight: 400, sample: 'example@email.com',               role: 'Values in key–value rows and field content' },
      { name: 'Body/S Emphasis', px: 12, weight: 600, sample: 'Rename',                          role: 'Inline links and checkbox labels' },
      { name: 'Body/S',          px: 12, weight: 400, sample: 'It takes one minute to reset.',   role: 'Helper and description text beneath headings' },
      { name: 'Body/XS',         px: 10, weight: 400, sample: 'This is what appears on your profile.', role: 'Hint text under a field, captions, fine print only — avoid where possible, and never for information needed to answer' },
    ],
  },
  {
    family: 'Space Mono',
    role: 'Label',
    stack: MONO,
    weights: '400 (700 for game and admin data readouts only)',
    steps: [
      { name: 'Label/XL Bold', px: 20, weight: 700, sample: 'DAILY REMINDERS ON', role: 'Data readouts and onboarding emphasis. Use sparingly' },
      { name: 'Label/XL',      px: 20, weight: 400, sample: 'TODAY’S CHECK-IN',   role: 'Page-level section eyebrow labels' },
      { name: 'Label/L',       px: 14, weight: 400, sample: 'ACCOUNT DETAILS',    role: 'Section-level eyebrow labels' },
      { name: 'Label/M',       px: 12, weight: 400, sample: 'UNLOCKED',           role: 'Card-level eyebrow labels and metadata' },
    ],
  },
]

// Spacing scale (2026-08-26 expansion): the only legal values for padding and gaps.
const SPACE_STEPS = [4, 8, 12, 16, 24, 32, 40, 48, 64]

// Layout containers (2026-08-26 expansion), drawn proportionally to a 1440 frame.
const CONTAINERS = [
  { name: 'container/lg · 1120px', width: 1120, token: '--container-lg', note: 'Grids and data: Games, Dashboard, About. Leaves 160px per side at 1440.' },
  { name: 'container/sm · 840px',  width: 840,  token: '--container-sm', note: 'Forms and prose: Account, My Ripple, Onboarding. Leaves 300px per side at 1440.' },
  { name: 'full-bleed · 1440px',   width: 1440, token: null,             note: 'Navigation only. Spans the full width and aligns to neither container.' },
]

const BREAKPOINTS = [
  { range: '≥ 1280',     gutter: 'flex', note: 'Designed state. Containers at full width; the gutter absorbs the remainder.' },
  { range: '768 – 1279', gutter: '32',   note: 'Both containers go fluid. Game cards 2-up. Dashboard panels stack.' },
  { range: '< 768',      gutter: '16',   note: 'Single column throughout. Nav collapses to a menu.' },
]

// One logo, everywhere (Norm, 2026-10-04). RADlab_Logo_light.svg, a variant
// with the white shape drawn near-black, is no longer offered; the file stays
// in public/ only so links already shared outside keep working.
const LOGOS = [
  { file: '/RADlab_Logo.svg', label: 'RADlab logo', note: 'The one RADlab logo. Use it on every surface: the pink ground, white, and dark backgrounds alike.', bg: 'var(--bg)' },
  { file: '/RADlab_Logo.svg', label: 'RADlab logo — on white', note: 'The same file on a white ground.', bg: '#FFFFFF' },
]

const CRESTS = [
  { file: '/RADlab_Logo.svg', label: 'RADlab crest', bg: '#FFFFFF' },
  { file: '/UofT_Logo.svg', label: 'University of Toronto crest', bg: '#FFFFFF' },
]

const OTHER_MARKS = [
  { file: '/HQlogo.png', label: 'HQ mark' },
  { file: '/HQlogo.only.png', label: 'HQ mark — icon only' },
  { file: '/HQlogo_square.png', label: 'HQ mark — square' },
  { file: '/favicon.svg', label: 'Favicon' },
]

const FONTS = [
  {
    family: 'DM Serif Display',
    weights: '400',
    use: 'Headings, section titles, game titles',
    stack: SERIF,
    href: 'https://fonts.google.com/specimen/DM+Serif+Display',
  },
  {
    family: 'DM Sans',
    weights: '400, 600',
    use: 'Body copy, UI, nav links, CTAs',
    stack: SANS,
    href: 'https://fonts.google.com/specimen/DM+Sans',
  },
  {
    family: 'Space Mono',
    weights: '400, 700',
    use: 'Labels, chips, data readouts',
    stack: MONO,
    href: 'https://fonts.google.com/specimen/Space+Mono',
  },
]

// Components that exist as shared primitives in src/components/ui/.
const BUILT_COMPONENTS = [
  ['Button/PrimaryCTA',      'BgPink · BgWhite · Inactive'],
  ['Button/SecondaryCTA',    'BgNoFill outline'],
  ['ButtonNav',              'Active · Inactive'],
  ['Button',                 'primary · secondary · onPink · quiet · danger, in md and sm, with a busy state (2026-12-23). PrimaryCTA and SecondaryCTA are this component'],
  ['Field',                  'Labelled input, select or textarea with a hint and an error (2026-12-23)'],
  ['Card',                   'White container, 12px radius, optional heading (2026-12-23)'],
  ['Chip',                   'Status label: neutral · pink · success · warning · info · error (2026-12-23)'],
  ['Modal',                  'Dialog over the page, with keyboard handling built in (2026-12-23)'],
  ['PageShell',              'Page frame: one main, one h1, two shared widths (2026-12-23)'],
  ['EyebrowLabel',           'BgPink · BgWhite · NoBg'],
  ['FillableBox',            'Text input — Inactive · Active'],
  ['Checkbox',               'Active · Inactive'],
  ['CredentialsBox',         'Login and signup form container'],
  ['NavigationIcon',         'Close · Back'],
  ['OnboardingNavigation',   'OnlyL · OnlyR · BothButtons'],
  ['GameCard',               'Default · Hover · HoverGuest · Locked — games grid + About carousel (2026-09-14). Lives in src/components/, not ui/'],
  ['MenuAvatar',             'Account-menu trigger: avatar in a 46px circle, initial fallback (see Menu avatar, under Shape)'],
  ['EditableName',           'Closed · Open — Ripple name and display name (2026-09-14)'],
  ['LongRow',                'Value left · mono category right — Account Details, Progress Tracker (2026-09-14)'],
]

// Designed in Figma, with no shared primitive in src/components/ui/ — each live
// instance is currently hand-styled, which is where new drift enters. The
// 2026-08 Figma expansion redesigned most of these across eight component
// sections plus revised Account/Games/Dashboard test screens.
const UNBUILT_COMPONENTS = [
  ['Header',          'Designed as one component; the live site mounts Nav.jsx per page in 20+ files'],
  ['ToggleSwitch',    'Added to Figma late; /account ships its own'],
  ['ToggleSetting',   'Row wrapper for a labelled toggle'],
  ['SettingOptions',  'Grouped settings block'],
  ['Question',        'SingleSelect · Scale — onboarding demographics'],
  ['InfoBox / InfoCard / BenefitCard / OnboardingInfo', 'Marketing and onboarding content cards'],
  ['RADLabLogo',      'Ships as an SVG asset, not a component'],
  ['Icon',            'Pattern · Pencil · Clock'],
]

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function CopyableSwatch({ token, name, hex }) {
  const [copied, setCopied] = useState(false)
  // Pick whichever ink actually contrasts better, rather than painting white with
  // a shadow everywhere — half this palette is near-white. 0.179 is the crossover
  // where WCAG contrast against black overtakes contrast against white.
  const ink = luminance(hex) > 0.179 ? 'var(--tx)' : '#FFFFFF'

  function copy() {
    navigator.clipboard.writeText(hex)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <button onClick={copy} className="brand-swatch" style={{ background: hex, color: ink }} title={`Copy ${hex}`}>
      <span className="brand-swatch__hex">{copied ? 'copied!' : hex}</span>
      <span className="brand-swatch__label">
        {name}
        <span className="brand-swatch__use">{token}</span>
      </span>
    </button>
  )
}

function SemanticCard({ name, alias, css, token, use }) {
  return (
    <div className="brand-sem-card">
      <div className="brand-sem-card__chip" style={{ background: css }} />
      <span className="brand-sem-card__name">{name}</span>
      <span className="brand-sem-card__alias">→ {alias} · {token}</span>
      <span className="brand-sem-card__use">{use}</span>
    </div>
  )
}

function AssetCard({ file, label, note, bg }) {
  return (
    <div className="brand-asset-card">
      <div className="brand-asset-card__preview" style={{ background: bg ?? 'var(--bg)' }}>
        <img src={file} alt={label} />
      </div>
      <div className="brand-asset-card__meta">
        <span className="brand-asset-card__label">{label}</span>
        {note && <span className="brand-asset-card__note">{note}</span>}
        <a href={file} download className="brand-asset-card__download">Download {file.split('.').pop().toUpperCase()}</a>
      </div>
    </div>
  )
}

function StatusRow({ name, note, built }) {
  return (
    <li className="brand-list__row">
      <span className="brand-list__name">{name}</span>
      <span className="brand-list__note">{note}</span>
      <span className={`brand-status brand-status--${built ? 'built' : 'pending'}`}>
        {built ? 'in code' : 'Figma only'}
      </span>
    </li>
  )
}

function Gap({ title, children }) {
  return (
    <div className="brand-gap">
      <p className="brand-gap__title">{title}</p>
      <p className="brand-gap__body">{children}</p>
    </div>
  )
}

export default function BrandAssets() {
  return (
    <div className="lab-page brand-page">
      <div className="brand-page__header">
        <h1 className="brand-page__title">RADlab Design System</h1>
        <p className="brand-page__subtitle">
          The colour, type, spacing, shape and layout rules the platform is built on, plus
          the logo and crest files for press, partners and collaborators. This page
          isn&rsquo;t linked from the site &mdash; bookmark or share the URL directly.
        </p>
      </div>

      {/* ── Colour ─────────────────────────────────────────────────────────── */}
      <section className="lab-section">
        <h2 className="brand-heading">Colour</h2>
        <p className="brand-section-note">
          Two layers. <strong>Primitives</strong> are the raw values, named for what they are.
          <strong> Semantic tokens</strong> alias a primitive and are named for what they do
          &mdash; code should reach for the semantic token (<code>var(--pk)</code>, Tailwind{' '}
          <code>bg-primary</code>), so a value can change in one place. Click any primitive
          to copy its hex.
        </p>

        <p className="brand-subheading">Primitives &mdash; raw values</p>
        <div className="brand-swatch-grid">
          {PRIMITIVES.map((c) => <CopyableSwatch key={c.name} {...c} />)}
        </div>

        {SEMANTIC_GROUPS.map((g) => (
          <div key={g.group}>
            <p className="brand-subheading">{g.group}</p>
            <div className="brand-sem-grid">
              {g.items.map((item) => <SemanticCard key={g.group + item.name} {...item} />)}
            </div>
          </div>
        ))}

        <p className="brand-subheading">Borders &mdash; translucent by ruling</p>
        <p className="brand-section-note">
          Border tokens stay translucent so they blend over any ground &mdash; the 2026-08-26
          adoption declined the Figma expansion&rsquo;s opaque border aliases. Shown as borders
          rather than fills. CSS vars only, no Tailwind keys.
        </p>
        <div className="brand-border-grid">
          {BORDER_TOKENS.map((b) => (
            <div key={b.token} className="brand-border-card" style={{ border: `1px solid ${b.value}` }}>
              <span className="brand-border-card__name">{b.label}</span>
              <span className="brand-border-card__value">{b.token}</span>
              <span className="brand-border-card__value">{b.value}</span>
              <span className="brand-border-card__use">{b.use}</span>
            </div>
          ))}
        </div>

        <p className="brand-section-note" style={{ marginTop: 20 }}>
          <strong>Changed 2026-12-23:</strong> <code>--tx3</code>, the muted text grey, now
          resolves to <code>#6B6C70</code>, the same as <code>--tx2</code>, because
          <code>#ABADB0</code> was too pale to read (2.0&ndash;2.3 : 1). Study sessions keep the
          old value until the studies now running close. Use <code>--tx2</code> for text people read, <code>--gy</code> only for
          placeholders and disabled states. <strong>Still missing:</strong>{' '}
          success and warning semantics &mdash; error is the only status set, which is why
          admin status colours are currently invented per surface.
        </p>

        <p className="brand-subheading">Contrast &mdash; which colours text may use</p>
        <p className="brand-section-note">
          Text people read meets WCAG AA: 4.5 : 1, or 3 : 1 at 24px and above.{' '}
          <strong>Text uses <code>--tx</code>, <code>--tx2</code> or <code>--pkd</code>.</strong>{' '}
          <code>--pk</code> (2.6 : 1 on Base) and <code>--gy</code> (2.0 on Base, 2.3 on white) never
          carry text people need; they are for fills, borders, dots, placeholders and disabled states.
          Filled buttons are <code>--pkd</code> with a white label (5.1 : 1) and hover to{' '}
          <code>--pkdd</code>. Decided 2026-10-04 (Norm): until then this page claimed the palette
          passed, while white on <code>--pk</code> &mdash; every primary button &mdash; measured 2.9 : 1.
          Pink/700 moved from <code>#C04A82</code> (4.2 on Base, just short) to{' '}
          <code>#BA417A</code> at the same time.
        </p>
      </section>

      {/* ── Type styles ────────────────────────────────────────────────────── */}
      <section className="lab-section">
        <h2 className="brand-heading">Type styles</h2>
        <p className="brand-section-note">
          Named styles on the shared scale <strong>10 / 12 / 14 / 16 / 20 / 28 / 36 px</strong>,
          150% line-height, 0% letter-spacing. <code>Display/Hero</code> is the one sanctioned
          exception to the scale &mdash; one per site. Samples render at true size.
          Not adopted from the Figma: <code>Heading/3</code> and <code>Body/XL Emphasis</code>{' '}
          (24px is off-scale). <code>Heading/4</code> (serif 20px) was <strong>deleted</strong> in
          the 2026-09-02 guide; its 35 card, panel and dialog titles moved up to{' '}
          <code>Heading/2</code> (Norm chose it from a live preview of the alternatives,
          2026-09-04). 20px survives in the scale for <code>Label/XL</code> only &mdash; mono
          eyebrows, not serif headings.
        </p>
        <p className="brand-section-note">
          <strong>One sanctioned exception.</strong> The daily check-in prompt
          (<code>ripple/CheckinFlow</code>) keeps serif 20px. It is not a heading &mdash; it is
          the question a participant answers, centred in a narrow column under its own eyebrow,
          and at 28px the longer prompts run to three lines and the screen reads as a raised
          voice. It is marked in the source so a future sweep does not &ldquo;correct&rdquo; it.
          The real fix is a <code>question</code> role in the guide rather than a heading style
          borrowed for text that asks something.
        </p>
        <p className="brand-section-note">
          <strong>On the 10px step.</strong> This page asserted for months that
          &ldquo;12px is a hard floor (WCAG)&rdquo;. That was wrong: WCAG 2.x sets no minimum
          font size &mdash; it requires resize to 200% (1.4.4) and sufficient contrast (1.4.3)
          (Gerold, 2026-09-04). <code>Body/XS</code> is therefore
          adopted, with a scope rule that is now the real constraint:{' '}
          <strong>10px carries hint text, captions and fine print only, never information a
          participant needs in order to answer &mdash; and is avoided where 12px fits</strong>{' '}
          (Norm, 2026-10-04). The requirement belongs in the field label; the hint only
          elaborates. 12px (<code>--fs-min</code>) remains the floor for everything else. Small
          text still has to pass contrast, so hints use <code>--tx2</code> (5.2 : 1), never{' '}
          <code>--gy</code>.
        </p>

        {TYPE_BLOCKS.map((block) => (
          <div key={block.family} className="brand-type-block">
            <p className="brand-type-block__family">{block.role} &mdash; {block.family}</p>
            <p className="brand-type-block__stack">{block.weights}</p>
            {block.steps.map((step) => (
              <div key={step.name} className="brand-type-row">
                <span
                  className="brand-type-row__sample"
                  style={{ fontFamily: block.stack, fontSize: step.px, fontWeight: step.weight }}
                >
                  {step.sample}
                </span>
                <span className="brand-type-row__meta">
                  {step.name} · {step.px}px · {step.weight}
                  <span className="brand-type-row__role">{step.role}</span>
                </span>
              </div>
            ))}
          </div>
        ))}
      </section>

      {/* ── Spacing ────────────────────────────────────────────────────────── */}
      <section className="lab-section">
        <h2 className="brand-heading">Spacing</h2>
        <p className="brand-section-note">
          Nine steps, and <strong>only these nine values are legal for padding and gaps</strong>.
          12 is for the inside of small things: chips, table cells, tight lists.
          Available as CSS custom properties (<code>var(--sp-16)</code>). Adopted 2026-08-26,
          12 added 2026-12-23; existing surfaces migrate opportunistically.
        </p>
        <div className="brand-space-rows">
          {SPACE_STEPS.map((px) => (
            <div key={px} className="brand-space-row">
              <span className="brand-space-row__name">space/{px}</span>
              <div className="brand-space-row__bar" style={{ width: px }} />
              <span className="brand-space-row__px">{px}px</span>
            </div>
          ))}
        </div>
      </section>

      {/* ── Shape ──────────────────────────────────────────────────────────── */}
      <section className="lab-section">
        <h2 className="brand-heading">Shape</h2>
        <p className="brand-section-note">
          Radius encodes clickability. <strong>24px means you can click it</strong>; 12px means
          you cannot; 50% is avatars and dots. Nothing else, so the affordance stays legible
          &mdash; the 2026-08-26 adoption declined an 8px small radius for this reason.
          Available as Tailwind <code>rounded-btn</code> and <code>rounded-card</code>.
        </p>
        <div className="brand-radii">
          <div className="brand-radii__item">
            <div className="brand-radii__demo"><button className="brand-demo-btn" type="button" tabIndex={-1}>Primary CTA</button></div>
            <span className="brand-radii__caption">24px &mdash; clickable</span>
          </div>
          <div className="brand-radii__item">
            <div className="brand-radii__demo"><button className="brand-demo-btn brand-demo-btn--outline" type="button" tabIndex={-1}>Secondary</button></div>
            <span className="brand-radii__caption">24px &mdash; clickable</span>
          </div>
          <div className="brand-radii__item">
            <div className="brand-radii__demo"><span className="brand-demo-label">Eyebrow label</span></div>
            <span className="brand-radii__caption">12px &mdash; not clickable</span>
          </div>
          <div className="brand-radii__item">
            <div className="brand-radii__demo"><div className="brand-demo-card">Card / panel</div></div>
            <span className="brand-radii__caption">12px &mdash; container</span>
          </div>
          <div className="brand-radii__item">
            <div className="brand-radii__demo"><div className="brand-demo-avatar" /></div>
            <span className="brand-radii__caption">50% &mdash; avatars, dots</span>
          </div>
        </div>

        <p className="brand-subheading">Menu avatar</p>
        <p className="brand-section-note">
          The account-menu trigger, identical on the main site and every academic page
          (<code>src/components/ui/MenuAvatar.jsx</code>): the user&rsquo;s ripple avatar
          <strong> filling a 46px circle</strong>, with <strong>no plate behind it</strong> &mdash;
          no white disc (retired 2026-09-05), no pink ring (retired 2026-09-04), no other
          treatment. The avatar is drawn at 57px and cropped back to 46 because RippleAvatar
          letterboxes a 200&times;185 viewBox into a square, so a plain 46px render would leave
          the head at ~29px in dead space. 57 is a deliberate point on a trade: larger renders
          grow the head but cut the hair, so it buys ~6px of crown clearance and keeps the head
          at 34&ndash;39px depending on species. Signed in with no avatar yet: the account&rsquo;s
          initial in Space&nbsp;Mono <code>--pkd</code> on a <code>--bgp</code> ground &mdash; a
          bare letter has no silhouette, so the fallback alone keeps a plate. The avatar
          <strong> is</strong> the menu affordance &mdash; never use it as a bare profile link, and
          never present an account menu behind anything else.
        </p>

        <p className="brand-subheading">Strokes</p>
        <div>
          <div className="brand-stroke-row">
            <span className="brand-stroke-row__name">stroke/hairline · 1px</span>
            <div className="brand-stroke-row__line" style={{ height: 1 }} />
          </div>
          <div className="brand-stroke-row">
            <span className="brand-stroke-row__name">stroke/strong · 2px</span>
            <div className="brand-stroke-row__line" style={{ height: 2 }} />
          </div>
        </div>
      </section>

      {/* ── Effects ────────────────────────────────────────────────────────── */}
      <section className="lab-section">
        <h2 className="brand-heading">Effects</h2>
        <p className="brand-section-note">
          One shadow and two overlays. Anything else is off-system.
        </p>
        <div className="brand-fx-grid">
          <div className="brand-fx-card">
            <div className="brand-fx-card__stage">
              <div className="brand-fx-card__demo brand-fx-card__demo--elevated">Hovered card</div>
            </div>
            <span className="brand-fx-card__name">Elevation/Hover</span>
            <span className="brand-fx-card__note">
              Even drop shadow, 0/0/20 at 12% (<code>var(--sh-hover)</code>). The only shadow
              in the system.
            </span>
          </div>
          <div className="brand-fx-card">
            <div className="brand-fx-card__stage">
              <div className="brand-fx-card__demo">
                Card content
                <div className="brand-fx-card__veil" style={{ background: 'var(--ov-wash)' }} />
              </div>
            </div>
            <span className="brand-fx-card__name">Overlay/Wash</span>
            <span className="brand-fx-card__note">
              Pink wash at 70% (<code>var(--ov-wash)</code>) over a hovered card. Content stays
              legible beneath it.
            </span>
          </div>
          <div className="brand-fx-card">
            <div className="brand-fx-card__stage">
              <div className="brand-fx-card__demo">
                Locked content
                <div className="brand-fx-card__veil" style={{ background: 'var(--ov-scrim)' }} />
              </div>
            </div>
            <span className="brand-fx-card__name">Overlay/Scrim</span>
            <span className="brand-fx-card__note">
              Grey wash at 55% (<code>var(--ov-scrim)</code>) over locked or gated content.
            </span>
          </div>
        </div>
      </section>

      {/* ── Layout ─────────────────────────────────────────────────────────── */}
      <section className="lab-section">
        <h2 className="brand-heading">Layout</h2>
        <p className="brand-section-note">
          Content sits in one of two centred containers; the gutter is whatever space remains,
          not a fixed value. Diagrams are proportional to a 1440px frame. Adopted 2026-08-26 as
          the target &mdash; live pages still vary (see Implementation status).
        </p>
        {CONTAINERS.map((c) => (
          <div key={c.name}>
            <p className="brand-layout-caption">{c.name}{c.token ? <> · <code>var({c.token})</code></> : null}</p>
            <div className="brand-layout-diagram">
              <div className="brand-layout-diagram__inner" style={{ width: `${(c.width / 1440) * 100}%` }}>
                {c.width}px
              </div>
            </div>
            <p className="brand-layout-note">{c.note}</p>
          </div>
        ))}
        <div className="brand-rules-box">
          <p className="brand-rules-box__title">The two rules that always apply</p>
          <p className="brand-rules-box__body">
            Content never exceeds its container width. &middot; The gutter never drops below 16px.
          </p>
        </div>

        <p className="brand-subheading">Breakpoints &middot; gutter</p>
        <div>
          {BREAKPOINTS.map((b) => (
            <div key={b.range} className="brand-bp-row">
              <span className="brand-bp-row__range">{b.range}</span>
              <span className="brand-bp-row__gutter">{b.gutter}</span>
              <span className="brand-bp-row__note">{b.note}</span>
            </div>
          ))}
        </div>
        <p className="brand-section-note" style={{ marginTop: 12 }}>
          Breakpoint values are developer-facing and intentionally not stored as design tokens.
        </p>
      </section>

      {/* ── Components ─────────────────────────────────────────────────────── */}
      <section className="lab-section">
        <h2 className="brand-heading">Components</h2>
        <p className="brand-section-note">
          Shared primitives live in <code>src/components/ui/</code> and are rendered in every
          variant at <code>/dev/ui-kit</code> (super admin only, on the live site as well as
          locally). The second list is designed in Figma but has no
          shared implementation, so each live instance is hand-styled &mdash; the main route by
          which new drift enters. The 2026-08 Figma expansion redesigned these across eight
          component sections with revised Account, Games and Dashboard screens; build-out order
          is in <code>docs/markdowns/brand_enforcement_plan.md</code>.
        </p>

        <p className="brand-subheading">Built</p>
        <ul className="brand-list">
          {BUILT_COMPONENTS.map(([name, note]) => (
            <StatusRow key={name} name={name} note={note} built />
          ))}
        </ul>

        <p className="brand-subheading">Designed, not yet shared</p>
        <ul className="brand-list">
          {UNBUILT_COMPONENTS.map(([name, note]) => (
            <StatusRow key={name} name={name} note={note} built={false} />
          ))}
        </ul>
      </section>

      {/* ── Honest status ──────────────────────────────────────────────────── */}
      <section className="lab-section">
        <h2 className="brand-heading">Implementation status</h2>
        <p className="brand-section-note">
          What the system specifies is above; what the codebase actually does is below.
          Drift is measured by <code>npm run audit:design</code>{' '}
          (<code>scripts/design-audit.mjs</code>), which runs as a ratchet in CI:{' '}
          <code>audit:design:check</code> fails any push in which a file drifts further than the
          committed <code>design-audit/baseline.json</code> records for it, and a new file starts
          at zero (per file since 2026-12-23, when it also began to count bare-number spacing,
          short hex and rgb() colours it had missed; the figures below are from 2026-10-04). It was set on 2026-09-03 but ran
          nowhere until 2026-10-03, and failed unseen for that month; it was re-baselined at the
          counts below when CI took it on. Sanctioned content — game artwork, avatar colour
          palettes, talk decks — is reported but never ratcheted. The
          2026-08-12 hand-run audit remains in <code>design-audit/</code>; its counts used
          different exclusions and are not 1:1 comparable.
        </p>

        <Gap title="The 2026-08-26 expansion — adopted with three exclusions">
          The expanded Figma system (&ldquo;RADLAB Official Design System&rdquo;) contributed
          the semantic colour layer, named type styles, the spacing scale, effects and layout
          containers. Three of its proposals conflicted with settled rulings and were declined
          (Norm, 2026-08-26): <code>radius/sm</code> at 8px (radius encodes clickability), 24px
          type steps (off the scale), and opaque border aliases (borders stay translucent). A
          fourth, <code>Body/XS</code> at 10px, was declined at the time and adopted on
          2026-09-04 for hints, captions and fine print (below).
          Precedence is unchanged: where Figma and the written spec disagree, the written
          spec wins.
        </Gap>

        <Gap title="The 10px floor we invented — corrected 2026-09-04">
          Four places in this codebase asserted that 12px was a <em>WCAG</em> minimum
          (this page, <code>index.css</code>, <code>FillableBox</code>, website.md §9). No such
          rule exists in WCAG 2.x. It was a house convention wearing a standard&rsquo;s name,
          which made it un-arguable for months &mdash; nobody questions an accessibility
          standard. <code>Body/XS</code> is now adopted for hint and caption text, the false
          attribution is removed everywhere, and the real rule is stated as what it is: our
          choice, scoped to roles where the text elaborates rather than instructs.
        </Gap>

        <Gap title="Type scale — 77% compliant and ratcheted">
          Of 2,202 font-size declarations in ratcheted scope, 1,694 land on the seven steps.
          The 13&nbsp;&rarr;&nbsp;14 migration (2026-08-27) and the sub-12px cleanup
          (2026-08-30) had both reached zero, but with no ratchet running, 38 new 13px sizes
          and about 200 other off-scale sizes arrived in September &mdash; mostly in new
          Lecture Lounge and Field Guide screens. 470 off-scale declarations remain
          (15/17/18/22px and rem equivalents). Compliance was 85% on 2026-08-31.
        </Gap>

        <Gap title="Colour — token layer sound, literals not cleaned up">
          145 occurrences hard-code a token value instead of referencing it &mdash; cosmetic
          rather than visible drift. 645 hexes are genuinely off-palette, the bulk of them
          admin and Lecture Lounge status tints awaiting success and warning semantics; the
          single worst file is admin&rsquo;s TrainingUpload.
        </Gap>

        <Gap title="Weights — fully migrated">
          <code>font-weight: 500</code> is at zero occurrences site-wide, down from 135 — in CSS
          and in SVG presentation attributes alike. The last four hid as <code>fontWeight="500"</code>{' '}
          on Still Water&rsquo;s wheel diagram, where a CSS-shaped search could not see them; they
          were the only ones left (2026-08-13). Only 400/600 are loaded for DM Sans, matching the
          spec. Eight uses of weight 800 remain in one game, where the browser synthesises a faux
          bold.
        </Gap>

        <Gap title="Radii — carried by the primitives">
          24px went from 3 uses to 38 as the button primitives landed (2026-08-12). The long
          tail of 8/10/16px cards persists &mdash; 579 off-system radius declarations in
          ratcheted scope &mdash; and migrates opportunistically, now without being allowed
          to grow.
        </Gap>

        <Gap title="Spacing & layout — scale adopted, not yet implemented">
          The spacing scale and the two shared containers exist as tokens as of 2026-08-26, but
          no page uses them yet: Dashboard is 1100px wide, Games 1024, About 1200, Talks 960,
          this page 900. Moving between pages still shifts the content column, and 1,351
          off-scale padding/gap/margin values mark the migration&rsquo;s starting line.
          Migration order is in <code>docs/markdowns/brand_enforcement_plan.md</code> — this
          stops being an open design question and becomes ordinary unfinished work.
        </Gap>

        <Gap title="Precedence — the written spec is authoritative">
          Where the Figma and the written spec disagree, <strong>the written spec wins</strong>{' '}
          (Norm, 2026-08-12; reaffirmed 2026-08-26). Per-screen CSS still wins over both where a
          screen deliberately differs &mdash; the homepage hero was the standing example, now
          formalised as <code>Display/Hero</code> (72px on wide screens since 2026-10-04).
        </Gap>
      </section>

      {/* ── Assets ─────────────────────────────────────────────────────────── */}
      <section className="lab-section">
        <h2 className="brand-heading">Logos</h2>
        <p className="brand-section-note">
          Never redraw the mark &mdash; always use one of these files.
        </p>
        <div className="brand-asset-grid">
          {LOGOS.map((l) => <AssetCard key={l.label} {...l} />)}
        </div>
      </section>

      <section className="lab-section">
        <h2 className="brand-heading">Crests</h2>
        <div className="brand-asset-grid">
          {CRESTS.map((c) => <AssetCard key={c.file} {...c} />)}
        </div>
      </section>

      <section className="lab-section">
        <h2 className="brand-heading">Other marks</h2>
        <div className="brand-asset-grid">
          {OTHER_MARKS.map((m) => <AssetCard key={m.file} {...m} />)}
        </div>
      </section>

      <section className="lab-section">
        <h2 className="brand-heading">Font files</h2>
        <p className="brand-section-note">
          Sourced from Google Fonts via <code>@fontsource</code> &mdash; no local font files ship
          with the site. Click a family name to get it from Google Fonts.
        </p>
        <div className="brand-font-list">
          {FONTS.map((f) => (
            <div key={f.family} className="brand-font-row">
              <div className="brand-font-row__meta">
                <a href={f.href} target="_blank" rel="noopener noreferrer" className="brand-font-row__name">{f.family}</a>
                <span className="brand-font-row__detail">Weights {f.weights} &middot; {f.use}</span>
              </div>
              <div className="brand-font-row__specimen" style={{ fontFamily: f.stack }}>Aa Bb Cc 123</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
