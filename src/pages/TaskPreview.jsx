import { useEffect, useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import TaskPreviewPlayer from '../components/tasks/TaskPreviewPlayer'
import { taskInfo } from '../components/tasks/taskRegistry'
import { validConfig } from '../components/study/useComprehensionCheck'

// Task preview (website.md §25a). Two routes:
//   /preview/:token            — a share link a lab member issued from
//                                /admin/tasks. No account needed; the token is
//                                checked by open_task_preview.
//   /admin/tasks/preview/:slug — the lab's own preview, behind AdminRoute.
// Either way the game runs against a stub client, so nothing is saved.
//
// The lab route can also play the game with one study's settings
// (?study=<id>, or the chooser in the banner): Word Probe's letter board
// (studies.wordprobe_letter_board) and the study's comprehension check
// (studies.comprehension_checks). They are read here with the lab's own client,
// never through the game's stub. The session builder's step Preview passes the
// study when its session belongs to exactly one. With no ?study=, the preview
// uses the one active study that sets anything for this game, if there is
// exactly one (Study 4 for the Aptitude Suite); ?study=none plays the defaults.
// ?norms=<key> ranks scores against those norms (src/games/norms) whatever the study sets.

// The study settings each game reads
function studySetsGame(study, slug) {
  return !!study.comprehension_checks?.[slug] ||
    (slug === 'aptitude_suite' && study.wordprobe_letter_board === true) ||
    (['aptitude_suite', 'color_max'].includes(slug) && !!study.score_norms)
}

function useStudySettings(slug, requested) {
  const [studies, setStudies] = useState(null)       // null loading · [] · rows
  const [settings, setSettings] = useState(null)     // what the player gets
  const [listProblem, setListProblem] = useState(null)
  const [checkProblem, setCheckProblem] = useState(null)

  useEffect(() => {
    if (!slug) return
    let live = true
    const read = cols => supabase.from('studies').select(cols).order('name')
    const COLS = 'id, name, active, wordprobe_letter_board, comprehension_checks'
    // 42703: studies.score_norms is not on this database yet (20261217_study4_prelaunch.sql)
    read(`${COLS}, score_norms`).then(r => r.error?.code === '42703' ? read(COLS) : r)
      .then(({ data, error }) => {
        if (!live) return
        if (error) { setListProblem('Study settings could not be read.'); setStudies([]); return }
        setStudies((data ?? []).filter(st => studySetsGame(st, slug) || st.id === requested))
      })
    return () => { live = false }
  }, [slug, requested])

  const studyId = useMemo(() => {
    if (requested === 'none' || !studies) return null
    if (requested) return requested
    const active = studies.filter(st => st.active)
    return active.length === 1 ? active[0].id : null
  }, [requested, studies])

  useEffect(() => {
    setCheckProblem(null)
    if (!studyId || !studies) { setSettings(null); return }
    const st = studies.find(x => x.id === studyId)
    if (!st) { setSettings(null); return }
    let live = true
    const checkSlug = st.comprehension_checks?.[slug]
    const base = { id: st.id, name: st.name, letterBoard: st.wordprobe_letter_board === true, scoreNorms: st.score_norms ?? null, check: null }
    if (!checkSlug) { setSettings(base); return }
    supabase.from('composable_instruments').select('id, slug, type, config').eq('slug', checkSlug).maybeSingle()
      .then(({ data, error }) => {
        if (!live) return
        const ok = !error && data?.type === 'comprehension_check' && validConfig(data.config)
        setCheckProblem(ok ? null : `This study's comprehension check (${checkSlug}) could not be read, so it is left out.`)
        setSettings({ ...base, check: ok ? data : null })
      })
    return () => { live = false }
  }, [slug, studyId, studies])

  return { studies, studyId, settings, problem: listProblem ?? checkProblem }
}

function StudyChooser({ studies, studyId, onChange, problem }) {
  if (!studies || (studies.length === 0 && !problem)) return null
  return (
    <span style={S.chooser}>
      {studies.length > 0 && (
        <label style={S.chooserLabel}>
          Settings from
          <select style={S.select} value={studyId ?? ''} onChange={e => onChange(e.target.value || 'none')}>
            <option value="">No study (game defaults)</option>
            {studies.map(st => (
              <option key={st.id} value={st.id}>{st.name}{st.active ? '' : ' (inactive)'}</option>
            ))}
          </select>
        </label>
      )}
      {problem && <span style={S.problem}>{problem}</span>}
    </span>
  )
}

const MESSAGES = {
  not_found: 'This preview link isn’t valid. Check that the whole link was copied.',
  expired:   'This preview link has expired. Ask the person who sent it for a new one.',
  revoked:   'This preview link has been turned off. Ask the person who sent it for a new one.',
  error:     'This preview couldn’t load. Check your connection and reload the page.',
}

export default function TaskPreview() {
  const { token, slug } = useParams()
  const [params, setParams] = useSearchParams()
  const requested = slug ? params.get('study') : null
  const { studies, studyId, settings, problem } = useStudySettings(slug, requested)
  function chooseStudy(id) {
    const next = new URLSearchParams(params)
    next.set('study', id)
    setParams(next, { replace: true })
  }
  // Lab route: nothing to look up.
  const [link, setLink] = useState(slug ? { state: 'ok', game_slug: slug, quick_demo: false } : null)

  useEffect(() => {
    if (!token) return
    let live = true
    supabase.rpc('open_task_preview', { p_token: token }).then(({ data, error }) => {
      if (!live) return
      setLink(error || !data ? { state: 'error' } : data)
    })
    return () => { live = false }
  }, [token])

  if (!link) return null

  if (link.state !== 'ok') {
    return (
      <div style={S.page}>
        <div style={S.card}>
          <img src="/RADlab_Logo.svg" alt="RADlab" style={S.logo} />
          <p style={S.msg}>{MESSAGES[link.state] ?? MESSAGES.not_found}</p>
        </div>
      </div>
    )
  }

  return (
    <TaskPreviewPlayer
      slug={link.game_slug}
      name={taskInfo(link.game_slug).name}
      quickDemo={!!link.quick_demo}
      study={settings}
      scoreNorms={slug ? params.get('norms') : null}
      controls={slug ? <StudyChooser studies={studies} studyId={studyId} onChange={chooseStudy} problem={problem} /> : null}
    />
  )
}

const S = {
  chooser: { display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginLeft: 'auto' },
  chooserLabel: { display: 'inline-flex', alignItems: 'center', gap: 8 },
  select: {
    fontFamily: 'inherit', fontSize: 14, color: 'var(--tx)',
    background: 'var(--bgc)', border: '1px solid var(--bd)', borderRadius: 24,
    padding: '4px 16px',
  },
  problem: { color: 'var(--tx2)' },
  page: {
    minHeight: '100vh', background: 'var(--bg)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
  },
  card: {
    maxWidth: 400, width: '100%', padding: 32,
    background: 'var(--bgc)', border: '1px solid var(--bd)', borderRadius: 12,
    textAlign: 'center',
  },
  logo: { height: 32, marginBottom: 16 },
  msg: {
    margin: 0, fontFamily: '"DM Sans",system-ui,sans-serif',
    fontSize: 16, lineHeight: 1.5, color: 'var(--tx)',
  },
}
