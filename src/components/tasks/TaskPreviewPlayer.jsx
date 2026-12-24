import { lazy, Suspense, useEffect, useMemo } from 'react'
import { makePreviewClient, PREVIEW_ROW_ID } from '../../lib/previewClient'
import { setDemoOverride, DEMO_SECS } from '../../lib/demoMode'

// Plays a task with nothing saved (website.md §25a). Shared by the public
// share-link page (/preview/:token) and the lab's own preview
// (/admin/tasks/preview/:slug), so the lab sees exactly what a recipient sees.
//
// Every game here gets a stub database client that never reaches Supabase.
// Adding a game: it must take `supabaseClient` and use it for every write, and
// must not read data (see previewClient.js); then set previewable in taskRegistry.

const GAMES = {
  aptitude_suite: lazy(() => import('../../games/AptitudeSuite/AptitudeSuite')),
  color_max:      lazy(() => import('../../games/ColorMax/ColorMax')),
  word_max:       lazy(() => import('../../games/WordMax/WordMax')),
  foggy_valleys:  lazy(() => import('../../games/FoggyValleys/FoggyValleys')),
  // writes nothing at all yet (Stage B); arm and version from ?arm=&demo=&simulate= or its own chooser
  bcat_threshold: lazy(() => import('../../games/BcatThreshold/BcatThreshold')),
  // the participant-pool study's step setting (Part B on, arms breath and vision), exactly as its session step runs it
  bcat_threshold_ab_pool: lazy(() => import('../../games/BcatThreshold/BcatThresholdAbPool')),
  // the scanner pilot's two sessions; session 2 follows a simulated session 1, so the stub client is never read
  bcat_pilot_1: lazy(() => import('../../games/BcatPilot/BcatPilotSession1')),
  bcat_pilot_2: lazy(() => import('../../games/BcatPilot/BcatPilotSession2')),
}

// The lab's preview can also play a game with one study's settings (TaskPreview.jsx
// reads them and renders the chooser as `controls`): Word Probe's letter board, the
// norms its ranks come from (src/games/norms), and
// the study's comprehension check on the start screen. The check runs but is never
// saved; see useComprehensionCheck's `preview`.
export default function TaskPreviewPlayer({ slug, name, quickDemo = false, controls = null, study = null, scoreNorms = null }) {
  const client = useMemo(() => makePreviewClient(), [])
  const Game = GAMES[slug]

  // Games read isDemoMode() while rendering, so the override is set before the
  // game's first render, not only in an effect.
  setDemoOverride(quickDemo)
  useEffect(() => {
    setDemoOverride(quickDemo)
    return () => setDemoOverride(false)
  }, [quickDemo])

  if (!Game) {
    return <p style={S.missing}>This task does not have a preview yet.</p>
  }

  return (
    <div style={S.page}>
      <div style={S.banner} role="note">
        <span style={S.tag}>Preview</span>
        <span>
          {name ? `${name}. ` : ''}Nothing you do here is saved.
          {quickDemo ? ` The timer is cut to ${DEMO_SECS} seconds.` : ''}
        </span>
        {controls}
      </div>
      <Suspense fallback={null}>
        <Game
          key={study?.id ?? 'none'}
          supabaseClient={client}
          userId={PREVIEW_ROW_ID}
          letterBoard={study ? study.letterBoard : undefined}
          previewCheck={study?.check ?? null}
          scoreNorms={scoreNorms ?? study?.scoreNorms ?? null}
        />
      </Suspense>
    </div>
  )
}

const S = {
  page: { minHeight: '100vh', background: 'var(--bg)' },
  banner: {
    display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
    padding: '8px 16px',
    background: 'var(--bgp)', borderBottom: '1px solid var(--pkb)',
    fontFamily: '"DM Sans",system-ui,sans-serif', fontSize: 14, color: 'var(--tx2)',
  },
  tag: {
    fontFamily: '"Space Mono",monospace', fontSize: 12, fontWeight: 700,
    letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--pkd)',
  },
  missing: {
    padding: 40, textAlign: 'center',
    fontFamily: '"DM Sans",system-ui,sans-serif', fontSize: 16, color: 'var(--tx2)',
  },
}
