import { useEffect, useRef, useState } from 'react'
import '../BcatThreshold/bcatThreshold.css'
import Circle from '../BcatThreshold/Circle'
import { configHash } from '../BcatThreshold/config.js'
import { createCompliance } from '../BcatThreshold/compliance.js'
import { createFullscreen, createReturnGate } from '../BcatThreshold/fullscreen.js'
import { measureFramePeriod, nextPaint } from '../BcatThreshold/presenter.js'
import { deviceProblem, readDeviceEnv } from '../BcatThreshold/device.js'
import { pageContinueAllowed, clearStrayCaret } from '../BcatThreshold/pageInput.js'
import { newSeed, newRunId } from '../BcatThreshold/records.js'
import { richParts, instructionPages, CONTINUE_HINT, CONTINUE, PRACTICE_FEEDBACK, pacerReminder, complianceLine, armReminderPage, releaseKeysCue,
  ANSWER_QUESTION, ANSWER_LABELS, ANSWER_PICTURE_ALT, DONE, DEVICE, ERRORS, FULLSCREEN, practiceRetryPage, endPage, RESTORING, SAVING, SAVE_FAILED,
} from '../BcatThreshold/texts.js'
import { supabase } from '../../lib/supabase'
import { pilotConfig, PILOT_VERSION, INSTRUCTIONS } from './pilotConfig.js'
import { createPilotPresenter } from './pilotPresenter.js'
import { createPilotSimulator } from './pilotSimulate.js'
import { runSession1, runSession2, sameCount, ReplayError } from './pilotSession.js'
import { createPilotStore, createMemoryStore, loadSession, loadSession1 } from './pilotStore.js'
import { studyCondition, previewCondition, tooSoon } from './pilotOptions.js'
import { READY, PRACTICE_INTRO_1, CONFIDENCE_QUESTION, CONFIDENCE_LABELS, CONFIDENCE_ALT, NO_SESSION_1, TOO_SOON, recalIntroPage, runsIntroPage, runIntroPage, pausePage } from './pilotTexts.js'

// The online rehearsal of the BCAT scanner task (pilotConfig.js says what each session is). This file is only the
// screens: pilotSession.js is the order, pilotPresenter.js one trial, pilotStore.js the saving. Rendered by
// BcatPilotSession1.jsx and BcatPilotSession2.jsx, one session-builder entry each.
//   study step   condition from the slots bcat_instruction and bcat_circle_position; saves, or does not start
//   preview      /admin/tasks/preview/bcat_pilot_1 (or _2), nothing saved; session 2 then follows a simulated session 1

const BASE = pilotConfig()
const KEYS = BASE.keys, DISPLAY = BASE.display
const CONNECTION = ['lookup', 'no_context', 'no_client', 'unsaved', 'permanent']

function Rich({ text }) {
  return <>{richParts(text).map((p, i) => (typeof p === 'string' ? <span key={i}>{p}</span> : <kbd key={i} className="bt-key">{p.key}</kbd>))}</>
}
function Page({ children }) {
  return <div className="bt"><main className="bt-wrap"><section className="bt-card">{children}</section></main></div>
}
function Dial({ fast }) {
  return (
    <svg className="bt-answer-icon" viewBox="0 0 48 32" aria-hidden="true">
      <path d="M6 28a18 18 0 0 1 36 0" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d={fast ? 'M24 28l12-11' : 'M24 28l-12-11'} fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <circle cx="24" cy="28" r="3" fill="currentColor" />
    </svg>
  )
}
function Equals() {
  return <svg className="bt-answer-icon" viewBox="0 0 48 32" aria-hidden="true"><path d="M10 11h28M10 23h28" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg>
}
function Arrow({ turn }) {
  return (
    <svg className="bt-arrow" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 8h11M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" transform={`rotate(${turn} 8 8)`} />
    </svg>
  )
}
function AnswerPanel() {
  return (
    <div className="bt-answer" role="img" aria-label={ANSWER_PICTURE_ALT}>
      <p className="bt-answer-q">{ANSWER_QUESTION}</p>
      <div className="bt-answer-row">
        <div className="bt-answer-opt"><Dial /><kbd className="bt-key"><Arrow turn={180} /></kbd><span>{ANSWER_LABELS.slowed}</span></div>
        <div className="bt-answer-opt"><Equals /><kbd className="bt-key"><Arrow turn={-90} /></kbd><span>{ANSWER_LABELS.same}</span></div>
        <div className="bt-answer-opt"><Dial fast /><kbd className="bt-key"><Arrow turn={0} /></kbd><span>{ANSWER_LABELS.sped_up}</span></div>
      </div>
    </div>
  )
}
function ConfidencePanel() {
  return (
    <div className="bt-answer" role="img" aria-label={CONFIDENCE_ALT}>
      <p className="bt-answer-q">{CONFIDENCE_QUESTION}</p>
      <div className="bt-answer-row">
        {CONFIDENCE_LABELS.map((label, i) => <div key={label} className="bt-answer-opt"><kbd className="bt-key">{i + 1}</kbd><span>{label}</span></div>)}
      </div>
    </div>
  )
}

const clientFacts = framePeriodMs => ({
  user_agent: navigator.userAgent, screen_w: window.screen?.width ?? null, screen_h: window.screen?.height ?? null,
  window_w: window.innerWidth, window_h: window.innerHeight, device_pixel_ratio: window.devicePixelRatio || 1,
  refresh_hz_estimate: framePeriodMs ? 1000 / framePeriodMs : null,
})

/** Preview only: a simulated person's session 1, so session 2 has a threshold to start from. */
async function simulatedSession1(cfg) {
  const present = createPilotSimulator({ cfg, seed: 1 })
  const out = await runSession1({ cfg, seed: 1, present, runId: 'simulated', saveTrial: async () => {}, isCancelled: () => false, clock: present.now,
    complianceFor: arm => createCompliance({ cfg, arm }) })
  return out.rows.filter(r => r.phase === 'main')
}

export default function BcatPilot({ sessionNumber, studyMode = false, userId = null, studyId = null, scheduleId = null, enrollmentId = null,
  onSessionComplete = null, supabaseClient = null, isSimMode = false, assignments = null }) {
  const preview = !studyMode && !!supabaseClient?.isPreviewClient
  const [choice, setChoice] = useState(() => {
    if (studyMode) return studyCondition(assignments)
    const c = previewCondition(window.location.search)
    return c.instruction ? c : { ...c, choose: true }
  })
  const [view, setView] = useState({ kind: 'blank' })
  const [cue, setCue] = useState(null)
  const circleRef = useRef(null), questionRef = useRef(null), confidenceRef = useRef(null), cueRef = useRef(null)
  const completedRef = useRef(false)

  const complete = result => { if (completedRef.current) return; completedRef.current = true; onSessionComplete?.(result) }

  useEffect(() => {
    if (choice.choose || choice.error) return
    let stopped = false
    const isCancelled = () => stopped
    const show = v => { if (!stopped) setView(v) }
    const group = choice.instruction
    const sim = isSimMode || (preview && choice.simulate)
    const cfg = pilotConfig({ demo: preview && !!choice.demo })
    const db = studyMode && !isSimMode ? (supabaseClient ?? supabase) : null
    const runStart = performance.now()
    let framePeriod = 1000 / 60, live = null
    const onUi = preview ? ui => { window.__bcatPilot = { ...(window.__bcatPilot || {}), ui: { ...ui, at: performance.now() } } } : () => {}
    const fullscreen = createFullscreen({ enabled: cfg.fullscreen.enabled, simulated: sim, now: () => performance.now() - runStart })
    fullscreen.attach()
    const page = ({ gesture, ...spec }) => new Promise(resolve => {
      if (stopped) return
      onUi({ what: 'page', id: spec.id })
      let done = false
      setView({ kind: 'page', shownAt: performance.now(), ...spec, onContinue: () => { if (done) return; done = true; gesture?.(); resolve() } })
    })
    const toTrialScreen = async () => { show({ kind: 'trial' }); await nextPaint(); if (!stopped) clearStrayCaret() }

    ;(async () => {
      if (!sim) {
        const problem = deviceProblem(readDeviceEnv())
        if (problem) { show({ kind: 'message', text: DEVICE[problem], alert: true }); return }
      }
      if (studyMode && !isSimMode && !enrollmentId) throw Object.assign(new Error('no enrollment'), { kind: 'no_context' })
      const store = db ? createPilotStore({ db, userId, studyId, scheduleId }) : createMemoryStore()

      // what is already saved
      let saved = { runs: [], rows: [], result: null }, session1 = null
      if (db) {
        saved = await loadSession(db, { userId, studyId, scheduleId })
        if (stopped) return
        if (saved.result) {
          if (saved.result.status === 'completed') { complete({ run_id: saved.result.run_id, status: 'completed', reopened: true }); return }
          show({ kind: 'done', status: saved.result.status }); return
        }
      }
      if (sessionNumber === 2) {
        session1 = db ? await loadSession1(db, { userId, studyId }) : { rows: await simulatedSession1(cfg), result: { id: null }, instruction: group }
        if (stopped) return
        if (!session1 || !session1.rows.length || session1.instruction !== group) {
          console.error('bcat pilot: no usable session 1 for this participant', session1 ? { recorded: session1.instruction, drawn: group } : null)
          show({ kind: 'message', text: NO_SESSION_1, alert: true }); return
        }
      }
      if (db && sessionNumber === 2 && !saved.runs.length && tooSoon({ completedAt: session1.result.completed_at, now: Date.now(), minDays: cfg.pilot.min_gap_days })) {
        show({ kind: 'message', text: TOO_SOON }); return
      }
      const root = saved.runs[0] || null
      const hash = configHash(cfg)
      const seed = root ? Number(root.seed) : newSeed()
      const runId = newRunId()
      const changed = root && (root.config_hash !== hash || root.version !== PILOT_VERSION)
      const restore = saved.rows.length ? { rows: saved.rows, elapsedMs: Math.max(0, Date.now() - Date.parse(saved.rows[0].wallclock_start)) } : null
      if (restore) { show({ kind: 'message', text: RESTORING }); await nextPaint() }

      const present = sim ? createPilotSimulator({ cfg, seed }) : null
      if (!sim) {
        live = createPilotPresenter({ cfg, runStart, isCancelled, fullscreen, onUi, framePeriodMs: () => framePeriod,
          els: () => ({ circle: circleRef.current, question: questionRef.current, confidence: confidenceRef.current, cue: cueRef.current }),
          setCue: c => { if (!stopped) setCue(c) } })
        live.attach()
        if (fullscreen.wanted) {
          let req = null
          await page({ id: 'fullscreen_enter', paragraphs: [FULLSCREEN.enter], hint: FULLSCREEN.hint, gesture: () => { req = fullscreen.enter() } })
          await req
          if (stopped) return
        }
        framePeriod = await measureFramePeriod()
        if (stopped) return
      }
      await store.saveRun({ id: runId, root_run_id: root ? root.id : runId, resumed_from: saved.runs.at(-1)?.id ?? null, started_at: new Date().toISOString(),
        kind: studyMode ? 'study' : sim ? 'simulated' : 'preview', session_number: sessionNumber, instruction: group,
        circle_position: sessionNumber === 2 ? choice.circlePosition : null, seed, version: PILOT_VERSION, engine_version: cfg.engine_version, config_hash: hash,
        config: cfg, session1_result_id: session1?.result?.id ?? null, frame_period_ms: sim ? null : framePeriod, client: clientFacts(sim ? null : framePeriod), fullscreen: fullscreen.runFacts() })
      if (stopped) return

      const saveUntilDone = async () => {
        show({ kind: 'message', text: SAVING })
        for (;;) {
          const f = await store.flush()
          if (f.problem) throw f.problem
          if (!f.unsaved || stopped) return
          await new Promise(resolve => show({ kind: 'save_failed', onRetry: () => { show({ kind: 'message', text: SAVING }); resolve() } }))
        }
      }
      const end = async out => {
        const c = sameCount(out.rows)
        await store.saveResult({ run_id: runId, root_run_id: root ? root.id : runId, session_number: sessionNumber, completed_at: new Date().toISOString(), status: out.status,
          n_rows: out.rows.length, n_interrupted: out.rows.filter(r => r.interrupted).length, n_no_change: c.unchanged, n_false_alarms: c.unchanged - c.said_same,
          size_speeding: out.sizes?.speeding.magnitude ?? null, size_slowing: out.sizes?.slowing.magnitude ?? null, sizes: out.sizes ?? null,
          readout: out.readout ?? null, practice: out.practice ?? null, elapsed_ms: out.elapsedMs ?? null, fullscreen: fullscreen.summary() })
        await saveUntilDone()
        if (stopped) return
        fullscreen.exit()
        onUi({ what: 'done', status: out.status })
        show({ kind: 'done', status: out.status, runId, summary: { ...c, rows: out.rows.length, sizes: out.sizes }, data: preview ? store.data : null })
      }
      if (changed) { await end({ status: 'engine_changed', rows: saved.rows, sizes: null }); return }

      const thenTrial = p => async (...a) => { await page(p(...a)); await toTrialScreen() }
      const quiet = {}
      const pages = sim ? quiet : {
        practiceIntro: async () => {
          const ps = instructionPages('breath', cfg.engine.stimulus.n_pulses, cfg.keys)
          for (let i = 0; i < ps.length; i++) await page({ id: `instructions_${i + 1}`, counter: `${i + 1} / ${ps.length}`, ...ps[i] })
          await thenTrial(() => ({ id: 'practice_intro', paragraphs: [PRACTICE_INTRO_1] }))()
        },
        practiceFeedback: thenTrial(cell => ({ id: 'practice_feedback', paragraphs: [PRACTICE_FEEDBACK[cell]] })),
        practiceRetry: thenTrial(() => ({ id: 'practice_retry', ...practiceRetryPage('breath', cfg.keys) })),
        ready: thenTrial(() => ({ id: 'ready', paragraphs: [READY[group]] })),
        recalIntro: thenTrial(() => ({ id: 'recal_intro', ...recalIntroPage(group, cfg.keys) })),
        runsIntro: thenTrial(() => ({ id: 'runs_intro', ...runsIntroPage(group) })),
        runIntro: thenTrial(r => ({ id: 'run_intro', arm: r.arm, ...runIntroPage(r, cfg.keys) })),
        pause: thenTrial(c => ({ id: 'pause', ...pausePage(group, c) })),
      }
      const returnGate = createReturnGate({ fullscreen, isCancelled, showPage: gesture => page({ id: 'fullscreen_return', paragraphs: [FULLSCREEN.return], hint: FULLSCREEN.hint, gesture }) })
      const common = { cfg, seed, runId, isCancelled, restore, pages, saveTrial: r => store.saveTrial(r),
        present: sim ? present : async req => { await toTrialScreen(); return live.present(req) },
        clock: sim ? present.now : () => performance.now(),
        gate: sim ? null : async () => { if (await returnGate() && !stopped) await toTrialScreen() },
        beforeTrial: async () => { if (store.problem) throw store.problem; if (store.stalled) { await saveUntilDone(); await toTrialScreen() } },
        complianceFor: arm => createCompliance({ cfg, arm, showPage: sim ? null : async () => { await page({ id: 'compliance_reminder', ...armReminderPage(arm, cfg.keys) }); await toTrialScreen() } }) }
      show({ kind: 'trial' })
      let out
      try {
        out = sessionNumber === 1 ? await runSession1(common) : await runSession2({ ...common, session1Rows: session1.rows, circlePosition: choice.circlePosition })
      } catch (e) {
        if (!(e instanceof ReplayError)) throw e
        console.error('bcat pilot:', e)
        out = { status: 'chain_broken', rows: saved.rows, sizes: null }
      }
      if (out.cancelled || stopped) return
      await end(out)
    })().catch(err => {
      if (stopped) return
      console.error('bcat pilot: the session stopped', err)
      fullscreen.exit()
      onUi({ what: 'error', message: String(err?.message) })
      setView({ kind: 'message', text: CONNECTION.includes(err?.kind) ? ERRORS.start : ERRORS.engine, alert: true })
    })
    return () => { stopped = true; live?.detach(); fullscreen.exit(); fullscreen.detach() }
  }, [choice]) // eslint-disable-line react-hooks/exhaustive-deps -- one run per condition; a step's props are fixed

  useEffect(() => {
    if (view.kind !== 'page') return
    const onKey = ev => {
      if (ev.code !== 'Space' && ev.key !== ' ') return
      ev.preventDefault()
      if (!ev.repeat && pageContinueAllowed({ detail: 1, shownAt: view.shownAt, now: performance.now() })) view.onContinue()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [view])

  let screen = null
  if (choice.error) {
    screen = <Page><p className="bt-err" role="alert">{ERRORS.no_arm}</p></Page>
  } else if (choice.choose) {
    screen = <Chooser sessionNumber={sessionNumber} initial={choice} onStart={setChoice} />
  } else if (view.kind === 'message') {
    screen = <Page><p className={view.alert ? 'bt-err' : undefined} role={view.alert ? 'alert' : 'status'}>{view.text}</p></Page>
  } else if (view.kind === 'page') {
    screen = (
      <Page>
        {view.counter && <p className="bt-counter">{view.counter}</p>}
        {view.heading && <h2>{view.heading}</h2>}
        {view.paragraphs.map((p, i) => <p key={i}><Rich text={p} /></p>)}
        <div className="bt-actions">
          <button type="button" className="bt-btn" onClick={e => { if (pageContinueAllowed({ detail: e.detail, shownAt: view.shownAt, now: performance.now() })) view.onContinue() }}>{CONTINUE}</button>
          <p className="bt-hint"><Rich text={view.hint || CONTINUE_HINT} /></p>
        </div>
      </Page>
    )
  } else if (view.kind === 'save_failed') {
    screen = (
      <Page>
        <p className="bt-err" role="alert">{SAVE_FAILED.message}</p>
        <div className="bt-actions"><button type="button" className="bt-btn" onClick={() => view.onRetry()}>{SAVE_FAILED.retry}</button></div>
      </Page>
    )
  } else if (view.kind === 'done') {
    const ended = view.status === 'completed' ? null : endPage(view.status, 'prolific')
    screen = (
      <Page>
        {ended ? ended.paragraphs.map((p, i) => <p key={i} role={i === 0 ? 'alert' : undefined}>{p}</p>)
          : <><h2>{DONE.heading}</h2>{DONE.paragraphs.map((p, i) => <p key={i}>{p}</p>)}</>}
        {preview && view.summary && <><h3>Preview only</h3><pre className="bt-readout">{JSON.stringify(view.summary, null, 1)}</pre></>}
        {!ended && !preview && <div className="bt-actions"><button type="button" className="bt-btn" onClick={() => complete({ run_id: view.runId, status: view.status })}>{CONTINUE}</button></div>}
      </Page>
    )
  }
  const cueText = !cue ? '' : cue.kind === 'release' ? releaseKeysCue(KEYS) : cue.kind === 'compliance' ? complianceLine(cue.arm, KEYS) : pacerReminder(cue.arm, KEYS)
  return (
    <>
      {screen}
      <div className="bt bt-stage" hidden={view.kind !== 'trial' || !!choice.choose || !!choice.error}>
        <p className="bt-cue" ref={cueRef} aria-live="polite">{cueText && <Rich text={cueText} />}</p>
        <Circle ref={circleRef} maxSize={DISPLAY.circle_max_size} minSize={DISPLAY.circle_min_size} />
        <div className="bt-question" ref={questionRef}><AnswerPanel /></div>
        <div className="bt-question" ref={confidenceRef}><ConfidencePanel /></div>
      </div>
    </>
  )
}

// Preview only.
function Chooser({ sessionNumber, initial, onStart }) {
  const [instruction, setInstruction] = useState('guess')
  const [circlePosition, setPosition] = useState(initial.circlePosition)
  const [version, setVersion] = useState(initial.demo ? 'demo' : initial.simulate ? 'simulate' : 'full')
  const Choice = ({ label, value, options, onPick }) => (
    <div className="bt-choice" role="group" aria-label={label}>
      {options.map(([v, t]) => <button key={v} type="button" className="bt-btn quiet" aria-pressed={value === v} onClick={() => onPick(v)}>{t}</button>)}
    </div>
  )
  return (
    <Page>
      <p className="bt-counter">Preview · nothing is saved</p>
      <h2>BCAT scanner pilot, session {sessionNumber}</h2>
      {Choice({ label: 'Instruction', value: instruction, onPick: setInstruction, options: INSTRUCTIONS.map(i => [i, i === 'guess' ? 'Best guess' : 'Same if guessing']) })}
      {sessionNumber === 2 && Choice({ label: 'Circle-alone run', value: circlePosition, onPick: setPosition, options: [1, 2, 3].map(p => [p, `Watch in part ${p}`]) })}
      {Choice({ label: 'Version', value: version, onPick: setVersion, options: [['full', 'Full session'], ['demo', 'Short demo'], ['simulate', 'Simulated']] })}
      <div className="bt-actions"><button type="button" className="bt-btn" onClick={() => onStart({ instruction, circlePosition, demo: version === 'demo', simulate: version === 'simulate' })}>Start</button></div>
    </Page>
  )
}
