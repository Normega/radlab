import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom'
import { signOutEverywhere } from '../lib/signOutEverywhere'
import { useDisplayName } from '../hooks/useDisplayName'
import SchedulerHealth from '../components/admin/SchedulerHealth'

const NAV_SECTIONS = [
  {
    header: null,
    items: [
      { to: '/admin/sessions',        label: 'Sessions'       },
      { to: '/admin/studies',         label: 'Studies'        },
      // How-to pages for RAs, read before a shift (2026-11-10).
      { to: '/admin/guides',          label: 'Lab Guides'     },
    ],
  },
  // 'Elements' split into Instruments and Media (Norm, 2026-08-19). The three
  // entries under /admin/instruments/* are the composable-surveys adoptions —
  // each links to a status page with the live sample until Dana's package is
  // integrated. `end` on Instrument Styles so it doesn't also light up on them.
  {
    header: 'Instruments',
    items: [
      { to: '/admin/instruments',     label: 'Instrument Styles', end: true },
      { to: '/admin/screeners',       label: 'Screeners'      },
      { to: '/admin/questionnaires',  label: 'Questionnaires' },
      // Rating Scales split apart (Norm, 2026-08-24): VAS and Numeric Sliders
      // each own their list on an /admin/instruments/:slug page; packages
      // became Assessments below. The legacy /admin/vas library stays
      // routable for CRUD flows — these pages link into it.
      { to: '/admin/instruments/vas',             label: 'VAS' },
      { to: '/admin/displays',        label: 'Displays'       },
      { to: '/admin/instruments/likert-slider',   label: 'Likert Sliders' },
      { to: '/admin/instruments/numeric-slider',  label: 'Numeric Sliders' },
      { to: '/admin/instruments/multiple-choice', label: 'Multiple Choice' },
      { to: '/admin/instruments/open-list',       label: 'Open Text Lists' },
      { to: '/admin/instruments/open-text',       label: 'Open Text Responses' },
      { to: '/admin/instruments/hierarchy',       label: 'Belief Hierarchies' },
      { to: '/admin/instruments/assessments',     label: 'Assessments' },
    ],
  },
  {
    header: 'Media',
    items: [
      { to: '/admin/games',           label: 'Games'          },
      { to: '/admin/videos',          label: 'Videos'         },
      { to: '/admin/audio',           label: 'Audio'          },
    ],
  },
  // Tasks (Norm, 2026-10-08): the Task Library — preview and share the game
  // tasks the session builder offers — sits directly above Training.
  {
    header: 'Tasks',
    items: [
      { to: '/admin/tasks',           label: 'Task Library'   },
      { to: '/admin/training',        label: 'Training'       },
    ],
  },
  {
    header: null,
    items: [
      { to: '/admin/compensation',    label: 'Compensation'   },
      { to: '/admin/export',          label: 'Export'         },
      // Outside /admin — the Workbench is its own partition, open to any
      // signed-in lab member. Linked from here because that is where the
      // people who read shared sessions already are. `end` so it does not
      // also light up on /workbench/admin, which has its own entry below.
      { to: '/workbench',             label: 'Workbench', end: true },
    ],
  },
]

// Super-admin-only entries — appended to the nav when superAdmin is true,
// under a rule so it reads as a separate tier rather than more of the same
// list. The pages behind them enforce the real gate server-side (RPCs raise
// 'forbidden' for non-supers); hiding the links is just tidiness.
const SUPER_ADMIN_SECTION = {
  header: null,
  divider: true,
  items: [
    { to: '/admin/users',       label: 'Users'           },
    { to: '/admin/diagnostics', label: 'Diagnostics'     },
    { to: '/workbench/admin',   label: 'Workbench admin' },
  ],
}

function Sidebar({ session, superAdmin, onClose }) {
  const navigate = useNavigate()
  const location = useLocation()
  // Collapsed state per section header, persisted across visits. A section
  // holding the active route always renders expanded.
  const [collapsed, setCollapsed] = useState(() => {
    try { return JSON.parse(localStorage.getItem('adminNavCollapsed') ?? '{}') } catch { return {} }
  })
  function toggleSection(header) {
    setCollapsed(prev => {
      const next = { ...prev, [header]: !prev[header] }
      try { localStorage.setItem('adminNavCollapsed', JSON.stringify(next)) } catch { /* ignore */ }
      return next
    })
  }
  const { displayName } = useDisplayName(session?.user, 'Lab member')

  async function handleSignOut() {
    await signOutEverywhere()
    navigate('/')
  }

  return (
    <div style={S.sidebar}>
      <Link to="/" style={S.logoLink} onClick={onClose}>
        <img src="/RADlab_Logo.svg" alt="RADlab" style={S.logo} />
      </Link>

      <nav style={S.nav}>
        {(superAdmin ? [...NAV_SECTIONS, SUPER_ADMIN_SECTION] : NAV_SECTIONS).map((section, si) => {
          const sectionActive = section.items.some(it => location.pathname.startsWith(it.to))
          const isCollapsed   = section.header && collapsed[section.header] && !sectionActive
          return (
            <div key={si} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {section.divider && <div style={S.divider} />}
              {section.header && (
                <button
                  type="button"
                  style={S.navHeader}
                  onClick={() => toggleSection(section.header)}
                  aria-expanded={!isCollapsed}
                >
                  <span style={{ ...S.chevron, transform: isCollapsed ? 'rotate(0deg)' : 'rotate(90deg)' }}>▸</span>
                  {section.header}
                </button>
              )}
              {!isCollapsed && section.items.map(({ to, label, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  style={({ isActive }) => ({
                    ...S.navLink,
                    ...(section.header ? S.navIndent : {}),
                    ...(isActive ? S.navActive : {}),
                  })}
                  onClick={onClose}
                >
                  {label}
                </NavLink>
              ))}
            </div>
          )
        })}
      </nav>

      <div style={S.bottom}>
        <p style={S.userName}>{displayName}</p>
        <Link to="/dashboard" style={S.backLink} onClick={onClose}>← Back to platform</Link>
        <button style={S.signOut} onClick={handleSignOut}>Sign out</button>
      </div>
    </div>
  )
}

export default function AdminLayout({ session, superAdmin }) {
  const [open, setOpen] = useState(false)

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg)' }}>

      {/* Desktop sidebar — hidden on mobile via Tailwind */}
      <div className="hidden md:block" style={{ width: 220, flexShrink: 0 }}>
        <div style={{ position: 'sticky', top: 0, height: '100vh', overflowY: 'auto' }}>
          <Sidebar session={session} superAdmin={superAdmin} onClose={() => {}} />
        </div>
      </div>

      {/* Mobile drawer */}
      {open && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,0.32)' }}
          onClick={() => setOpen(false)}
        >
          <div style={{ width: 240, height: '100%', background: '#fff' }} onClick={e => e.stopPropagation()}>
            <Sidebar session={session} superAdmin={superAdmin} onClose={() => setOpen(false)} />
          </div>
        </div>
      )}

      {/* Main */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {/* Mobile topbar */}
        <div className="flex md:hidden" style={S.mobilebar}>
          <button style={S.hamburger} onClick={() => setOpen(true)} aria-label="Open menu">
            ☰
          </button>
          <Link to="/admin" style={{ fontFamily: '"DM Serif Display",Georgia,serif', fontSize: 18, color: 'var(--tx)', textDecoration: 'none' }}>
            Admin
          </Link>
        </div>

        <div style={S.content}>
          <SchedulerHealth />
          <Outlet />
        </div>
      </div>
    </div>
  )
}

const S = {
  sidebar: {
    display: 'flex', flexDirection: 'column',
    height: '100%', minHeight: '100vh',
    background: '#fff',
    borderRight: '1px solid var(--bd)',
    padding: '24px 0',
  },
  logoLink: {
    display: 'block', padding: '0 20px 28px',
    textDecoration: 'none',
  },
  logo: { height: 36, display: 'block' },
  nav: {
    display: 'flex', flexDirection: 'column', gap: 10,
    padding: '0 10px',
  },
  navHeader: {
    display: 'flex', alignItems: 'center', gap: 6,
    fontFamily: '"Space Mono",monospace', fontSize: 12,
    color: 'var(--tx3)', textTransform: 'uppercase', letterSpacing: '0.08em',
    padding: '6px 12px 2px',
    background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', width: '100%',
  },
  chevron: {
    display: 'inline-block', fontSize: 12,
    transition: 'transform 0.15s', flexShrink: 0,
  },
  navIndent: { paddingLeft: 22 },
  divider: {
    height: 1, background: 'var(--bd)',
    margin: '4px 12px 10px',
  },
  navLink: {
    display: 'block', padding: '9px 12px', borderRadius: 8,
    fontFamily: '"DM Sans",system-ui,sans-serif',
    fontSize: 14, fontWeight: 600,
    color: 'var(--tx2)', textDecoration: 'none',
  },
  navActive: {
    background: 'var(--pkb)', color: 'var(--pkd)',
  },
  bottom: {
    marginTop: 'auto', padding: '20px',
    borderTop: '1px solid var(--bd)',
  },
  userName: {
    fontFamily: '"Space Mono",monospace',
    fontSize: 12, color: 'var(--tx)',
    margin: '0 0 8px', fontWeight: 700,
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
  },
  backLink: {
    display: 'block', fontSize: 14, color: 'var(--tx2)',
    textDecoration: 'none', marginBottom: 8,
    fontFamily: '"DM Sans",system-ui,sans-serif',
  },
  signOut: {
    background: 'none', border: 'none', cursor: 'pointer', padding: 0,
    fontSize: 14, color: 'var(--tx3)',
    fontFamily: '"DM Sans",system-ui,sans-serif',
  },
  mobilebar: {
    alignItems: 'center', gap: 12,
    padding: '12px 16px',
    background: '#fff',
    borderBottom: '1px solid var(--bd)',
  },
  hamburger: {
    background: 'none', border: 'none', cursor: 'pointer',
    fontSize: 20, color: 'var(--tx)', padding: '0 4px',
  },
  content: {
    flex: 1, padding: '32px 24px',
    maxWidth: 960, width: '100%', margin: '0 auto',
  },
}
