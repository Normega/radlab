import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import './bcatThreshold.css'
import Circle from './Circle'
import { makeConfig, tryMakeConfig } from './config.js'
import { buildTrialPlan } from './trialPlan.js'
import { createEngineClient } from './engineClient.js'
import { pickStore, StoreError } from './dbStore.js'
import { loadSession, planResume, closingResult, refusedStatus } from './resume.js'
import { supabase } from '../../lib/supabase'
import { createTrialSequence } from './sequence.js'
import { createCompliance } from './compliance.js'
import { createFullscreen, createReturnGate } from './fullscreen.js'
import { newSeed, newRunId, makeRunRecord, makeResultRecord } from './records.js'
import { runSession } from './session.js'
import { createLivePresenter, measureFramePeriod, nextPaint } from './presenter.js'
import { createSimulatedPresenter, SIM_SCENARIOS } from './simulate.js'
import { deviceProblem, readDeviceEnv } from './device.js'
import { pageContinueAllowed, clearStrayCaret } from './pageInput.js'
import { initialChoice, partBStartOrder, runConfigOptions } from './options.js'
import { buildPartBPlan } from './partB.js'
import { createRatingState, lineValue } from './rating.js'
import { isDemoMode } from '../../lib/demoMode'
import {
  richParts, instructionPages, CONTINUE_HINT, CONTINUE, PRACTICE_INTRO, PRACTICE_FEEDBACK, READY, pacerReminder, ANSWER_QUESTION, ANSWER_LABELS,
  releaseKeysCue, complianceLine, armReminderPage, ANSWER_PICTURE_ALT, DONE, DEVICE, ERRORS, FULLSCREEN,
  breakPageFor, practiceRetryPage, endPage, RESTORING, SAVING, SAVE_FAILED,
  RATING_CONFIRM, ratingHint, partBIntroPage, blockIntroPage,
} from './texts.js'

// BCAT threshold task (Stages B and C): the participant-facing screens of the adaptive breathing-pace threshold
// task (NextStudy/Thresholds/7_radlab_site_plan/PLAN.md). One study step: device check, the full-screen page, three
// instruction pages by arm, practice rounds with feedback in sets (touch and breath: the practice gate may ask for
// another set, after the arm's key instruction, or end the session), a "ready" page, the adaptive trials with one
// break at the midpoint, done. Past the time limit no new trial starts and the step ends on the time-limit page.
// A failed practice gate ends on its own page. Neither completes the step. Consent and debrief are separate steps.
//
//   study step (GameStepWrapper, studyMode): the arm is the assignment slot bcat_arm, nothing else; without
//     one the step shows an error and stops (options.js). Never demo, never simulated.
//   preview (TaskPreviewPlayer's no-save client, /admin/tasks/preview/bcat_threshold, /dev/bcat-threshold):
//     arm and version from the URL or a chooser; ends with a "Download data (JSON)" button.
//
// Data stay in memory in this stage (store.js); Stage C swaps the store for the database.
// The order of a run is session.js; one trial on screen is presenter.js and trialLoop.js; the interruption
// rule is sequence.js; the compliance reminders (the fixation line and the page) are compliance.js; full screen
// (entry, the page between trials, the windowed fallback) is fullscreen.js. This file is only the screens.
// The step renders in place on every route (study session, TaskPreviewPlayer, /dev/bcat-threshold), not in an
// iframe; were it ever framed without allow="fullscreen", fullscreen.js finds full screen not enabled and the
// task runs windowed, recorded on the run.
//
// Part B (Stage R, 2026-11-29): with the `partB` prop (true, or settings; config.js PART_B_DEFAULTS), or a preview's
// &part_b=1, the adaptive trials are Part A and the rating blocks follow (session.js, partB.js): the page between the
// parts, two practice rating trials, then each block's line and its trials. The rating is RatingScale below (state in
// rating.js). The starting rating order comes from the assignment slot bcat_rating_order in a study (none: the step
// fails closed, options.js) and from the seed in a preview or a simulated run.
//
// Step settings (Stage D, 2026-12-01; stepSettings.js). A session-builder entry other than game/bcat_threshold renders
// this step with `stepSetting`: the study's fixed setting (Part B and its counts, the arms the study may run, the end
// pages' platform wording), recorded on the run as config.step_setting and config.part_b. Without one the step is Stage
// C's exactly. The `partB` prop and a preview's &part_b=1 are ignored when a setting is given.

const DEFAULTS = makeConfig()
const KEYS = DEFAULTS.keys
const DISPLAY = DEFAULTS.display

function Rich({ text }) {
  return <>{richParts(text).map((p, i) => (typeof p === 'string' ? <span key={i}>{p}</span> : <kbd key={i} className="bt-key">{p.key}</kbd>))}</>
}

// The answer screen: our own icons (a speed dial low, an equals sign, a speed dial high), each over its arrow key.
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
  return (
    <svg className="bt-answer-icon" viewBox="0 0 48 32" aria-hidden="true">
      <path d="M10 11h28M10 23h28" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}
// The arrow on a key cap, drawn: the key-cap font (Space Mono) has no arrow glyphs, so ← → ↑ fell back to
// other fonts at different sizes.
function Arrow({ dir }) {
  const turn = { right: 0, left: 180, up: -90 }[dir]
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
        <div className="bt-answer-opt"><Dial /><kbd className="bt-key"><Arrow dir="left" /></kbd><span>{ANSWER_LABELS.slowed}</span></div>
        <div className="bt-answer-opt"><Equals /><kbd className="bt-key"><Arrow dir="up" /></kbd><span>{ANSWER_LABELS.same}</span></div>
        <div className="bt-answer-opt"><Dial fast /><kbd className="bt-key"><Arrow dir="right" /></kbd><span>{ANSWER_LABELS.sped_up}</span></div>
      </div>
    </div>
  )
}

// Part B's rating screen: no marker and no value until the participant places one; Confirm stays disabled until then
// and takes a pointer click only (rating.js). The onset is the frame the screen was painted in.
function RatingScale({ settings, onConfirm }) {
  const [st] = useState(() => createRatingState(settings))   // one per screen (the step keys it per trial)
  const [, setTick] = useState(0)
  const redraw = () => setTick(x => x + 1)
  const lineRef = useRef(null)
  useLayoutEffect(() => {
    const id = requestAnimationFrame(ts => st.shown(ts))
    return () => cancelAnimationFrame(id)
  }, [st])
  const fromPointer = e => {
    const r = lineRef.current.getBoundingClientRect()
    return lineValue((e.clientX - r.left) / r.width, settings.line_max)
  }
  const isLine = settings.scale === 'line'
  const v = st.value
  return (
    <div className="bt-rating" role="group" aria-label={settings.question}>
      <p className="bt-rating-q">{settings.question}</p>
      {isLine ? (
        <div className="bt-rating-scale">
          <div className="bt-rating-line" ref={lineRef} aria-label={settings.question}
            onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); if (st.press(fromPointer(e), e.timeStamp)) redraw() }}
            onPointerMove={e => { if (st.move(fromPointer(e), e.timeStamp)) redraw() }}
            onPointerUp={e => { if (st.release(e.timeStamp)) redraw() }}
            onPointerCancel={e => { if (st.release(e.timeStamp)) redraw() }}>
            <div className="bt-rating-track" />
            {v !== null && <div className="bt-rating-marker" style={{ left: `${(100 * v) / settings.line_max}%` }} />}
          </div>
          <div className="bt-rating-labels"><span>{settings.label_low}</span><span>{settings.label_high}</span></div>
        </div>
      ) : (
        <div className="bt-rating-scale">
          <div className="bt-rating-points" role="radiogroup" aria-label={settings.question}>
            {Array.from({ length: settings.n_points }, (_, i) => i + 1).map(p => (
              <div key={p} role="radio" aria-checked={v === p} className={`bt-rating-point${v === p ? ' on' : ''}`}
                onPointerDown={e => { e.preventDefault(); if (st.press(p, e.timeStamp)) redraw() }}>{p}</div>
            ))}
          </div>
          <div className="bt-rating-labels"><span>{settings.label_low}</span><span>{settings.label_high}</span></div>
        </div>
      )}
      <div className="bt-actions bt-rating-actions">
        <button type="button" className="bt-btn" disabled={!st.canConfirm}
          onClick={e => { if (e.detail < 1) return; const r = st.confirm(e.timeStamp); if (r) onConfirm(r) }}>{RATING_CONFIRM}</button>
        <p className="bt-hint">{ratingHint(settings.scale)}</p>
      </div>
    </div>
  )
}

function Page({ children }) {
  return <div className="bt"><main className="bt-wrap"><section className="bt-card">{children}</section></main></div>
}

function clientFacts(framePeriodMs) {
  return {
    user_agent: navigator.userAgent,
    screen_w: window.screen?.width ?? null,
    screen_h: window.screen?.height ?? null,
    window_w: window.innerWidth,
    window_h: window.innerHeight,
    device_pixel_ratio: window.devicePixelRatio || 1,
    refresh_hz_estimate: framePeriodMs ? 1000 / framePeriodMs : null,
  }
}

function fmt(v, d = 3) { return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : '–' }

function sessionText(counts) {
  const s = counts.session || {}, p = s.practice, b = s.break, m = s.moving || {}
  return [
    `status: ${counts.status}; elapsed ${fmt((s.elapsedMs ?? 0) / 60000, 1)} of ${s.timeLimitMs ? fmt(s.timeLimitMs / 60000, 1) : '–'} min`,
    p ? `practice: sets ${p.sets_used}; ${p.gated ? `gate ${p.passed === true ? 'passed' : p.passed === false ? 'FAILED' : 'not decided'}; window means ${p.sets.map(x => fmt(x.mean, 2)).join(', ')}` : 'no gate (vision)'}` : 'practice: off',
    b ? `break: ${b.taken ? `after main ${b.after_main} (seq ${b.after_seq}), ${fmt(b.duration_ms / 1000, 1)} s${b.shown ? '' : ', not shown (simulated)'}` : `not reached (due after ${b.due_after_main})`}` : 'break: –',
    `moving window ${m.moving_window}: ${m.coverage_moving_avg_min !== null && m.coverage_moving_avg_min !== undefined ? `min coverage ${fmt(m.coverage_moving_avg_min, 2)}; exclusion flag ${m.exclusion_flag_coverage ? 'YES' : 'no'}`
      : m.ws_press_moving_share_max !== null && m.ws_press_moving_share_max !== undefined ? `max W/S share ${fmt(m.ws_press_moving_share_max, 2)}` : 'no full window'}`,
  ].join('\n')
}

function readoutText(readout, counts) {
  if (!readout) return `no readout\n${sessionText(counts)}`
  const c = readout.cells, f = readout.flags || {}
  const line = (name, x) => `${name}: d′=2 at ${fmt(x.threshold.x)} [${fmt(x.threshold.x_ci_low)}, ${fmt(x.threshold.x_ci_high)}] (${fmt(x.threshold_pct_pulse_change, 1)}% pulse)`
  const a = counts.partB ? counts.partB.partAReadout : null
  return [
    readout.aborted ? 'ABORTED (time limit): the readout of what existed' : null,
    counts.partB ? `PART A (${a ? a.n_trials_total : '–'} trials): ${a ? `speeding ${fmt(a.cells.speeding.threshold.x)}, slowing ${fmt(a.cells.slowing.threshold.x)}` : 'no readout'}` : null,
    counts.partB ? `PART B: start ${counts.partB.startOrder ?? 'fixed'} (${counts.partB.orderSource}); main ${counts.partB.nMain}/${counts.partB.planned}; rated rows ${counts.partB.nRated}; completed ${counts.partB.completed ? 'yes' : 'no'}; FINAL readout below` : null,
    line('speeding', c.speeding), line('slowing ', c.slowing),
    `quality flag: ${f.quality_flag ? 'YES' : 'no'}; censored: speeding ${f.censored?.speeding ? 'YES' : 'no'}, slowing ${f.censored?.slowing ? 'YES' : 'no'}`,
    `engine trials ${readout.n_trials_total}; unanswered or withheld ${readout.n_missing_responses}; false alarms ${readout.false_alarms.n_false_alarms}/${readout.false_alarms.n_no_change}`,
    `rows ${counts.rows}; interrupted ${counts.interrupted}; repeats ${counts.repeats}; engine ${counts.engineMode}`,
    `non-compliant ${counts.noncompliant}; reminder lines ${counts.lines}; reminder pages ${counts.pages}`,
    `full screen: ${counts.fullscreen}`,
    sessionText(counts),
  ].filter(x => x !== null).join('\n')
}

export default function BcatThreshold({
  studyMode = false, userId = null, studyId = null, scheduleId = null, onSessionComplete = null,
  supabaseClient = null, isSimMode = false, assignments = null, mode = 'online', enrollmentId = null, partB = null,
  stepSetting = null,
}) {
  const preview = !studyMode && !!supabaseClient?.isPreviewClient
  const [choice, setChoice] = useState(() => initialChoice({
    studyMode, preview, assignments, search: window.location.search, quickDemo: preview && isDemoMode(), stepSetting,
  }))
  const [view, setView] = useState({ kind: 'blank' })
  const [cue, setCue] = useState(null)
  const [ratingAsk, setRatingAsk] = useState(null)
  const circleRef = useRef(null)
  const questionRef = useRef(null)
  const cueRef = useRef(null)
  const completedRef = useRef(false)

  // ── one run ───────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!choice?.arm) return
    const { arm } = choice
    const sim = !!choice.simulate && preview
    let cancelled = false
    const isCancelled = () => cancelled
    const show = v => { if (!cancelled) setView(v) }
    const made = tryMakeConfig(runConfigOptions({ mode, preview, choice, partB, stepSetting }))
    if (made.error) {
      console.error('bcat threshold: the configuration was refused', made.error)
      setView({ kind: 'error', message: ERRORS.start })
      return
    }
    const cfg = made.cfg
    // Part B's starting rating order (options.js): a real study step without an assigned one does not start
    const orderFor = seed => partBStartOrder({ cfg, studyMode, simulated: isSimMode || sim, assignments, seed, previewStart: choice.startOrder ?? null })
    if (cfg.part_b && orderFor(0).error) {
      console.error('bcat threshold: Part B is on with a counterbalanced rating order, and no valid value for assignment slot "bcat_rating_order"', assignments)
      setView({ kind: 'error', message: ERRORS.no_arm })
      return
    }
    // Where the rows go (dbStore.js, pickStore): a preview and every simulated run keep them in this tab; a real
    // study step writes them to the database and refuses to start without an enrollment or a client.
    const db = studyMode && !isSimMode ? (supabaseClient ?? supabase) : null
    const picked = pickStore({ studyMode, isSimMode, simulate: sim, db, userId, studyId, scheduleId, enrollmentId })
    if (picked.error) {
      console.error('bcat threshold: the step cannot save, so it does not start:', picked.error)
      setView({ kind: 'error', message: ERRORS.start })
      return
    }
    const store = picked.store
    const engine = createEngineClient()
    const rows = []
    const saveTrial = row => { rows.push(row); return store.saveTrial(row) }
    const runStart = performance.now()
    let framePeriod = 1000 / 60
    const onUi = preview ? ui => { window.__bcatThreshold = { ...(window.__bcatThreshold || {}), ui: { ...ui, at: performance.now() } } } : () => {}
    // one clock (review item 8): full-screen events count from the run's start, as trial times do
    const fullscreen = createFullscreen({ enabled: cfg.fullscreen.enabled, simulated: sim, now: () => performance.now() - runStart })
    fullscreen.attach()
    const live = createLivePresenter({
      cfg, arm, runStart, onUi, isCancelled, fullscreen,
      els: () => ({ circle: circleRef.current, question: questionRef.current, cue: cueRef.current }),
      setCue: c => { if (!cancelled) setCue(c) },
      framePeriodMs: () => framePeriod,
      // Part B: the rating screen on the trial stage; resolves on Confirm (rating.js's result)
      askRating: () => new Promise(resolve => {
        if (cancelled) return
        setRatingAsk({ id: Math.random(), settings: cfg.part_b.rating, onConfirm: r => { setRatingAsk(null); resolve(r) } })
      }),
    })
    live.attach()
    // spec.gesture: called inside the Continue click or space-bar press itself (full screen needs that)
    const page = ({ gesture, ...spec }) => new Promise(resolve => {
      if (cancelled) return
      onUi({ what: 'page', id: spec.id })
      let done = false
      const onContinue = () => { if (done) return; done = true; if (gesture) gesture(); resolve() }
      setView({ kind: 'page', shownAt: performance.now(), ...spec, onContinue })
    })
    // no text cursor on the trial screen: cleared once the page before is gone (pageInput.js clearStrayCaret; the
    // stage's CSS does the rest)
    const toTrialScreen = async () => { show({ kind: 'trial' }); await nextPaint(); if (!cancelled) clearStrayCaret() }
    // before each trial: the return-to-full-screen page while the participant is out of it (fullscreen.js)
    const returnGate = createReturnGate({ fullscreen, isCancelled,
      showPage: gesture => page({ id: 'fullscreen_return', paragraphs: [FULLSCREEN.return], hint: FULLSCREEN.hint, gesture }) })
    const gate = sim ? null : async () => { const shown = await returnGate(); if (shown && !cancelled) await toTrialScreen(); return shown }
    // the page reminder (compliance.js), then back to the trial screen; a simulated run shows nothing
    const compliance = createCompliance({ cfg, arm,
      showPage: sim ? null : async () => { await page({ id: 'compliance_reminder', ...armReminderPage(arm, cfg.keys) }); await toTrialScreen() } })
    // Saving until nothing is left unsaved: the "saving" screen, then, while rows stay unsaved, the retry screen.
    // A permanent failure stops the step (thrown). The participant is never told they are done before this returns.
    const saveUntilDone = async () => {
      show({ kind: 'saving' })
      for (;;) {
        const f = await store.flush()
        if (f.problem) throw f.problem
        if (!f.unsaved) return
        await new Promise(resolve => show({ kind: 'save_failed', onRetry: () => { show({ kind: 'saving' }); resolve() } }))
        if (cancelled) return
      }
    }
    // before every trial (review item 5): a failed save stops the step at once; a stalled queue is waited for
    const beforeTrial = picked.kind !== 'database' ? null : async () => {
      if (store.problem) throw store.problem
      if (store.stalled) { await saveUntilDone(); await toTrialScreen() }
    }
    const ended = async status => { await saveUntilDone(); if (cancelled) return; fullscreen.exit(); onUi({ what: 'done', status }); show({ kind: 'done', status, arm }) }

    ;(async () => {
      if (!sim) {
        const problem = deviceProblem(readDeviceEnv())
        if (problem) { onUi({ what: 'device', problem }); show({ kind: 'device', problem }); return }
      }
      // Resume (resume.js): what this participant already saved for this session. A failed read stops the step.
      let plan = { action: 'fresh' }, restored = null
      if (picked.kind === 'database') {
        show({ kind: 'blank' })
        const saved = await loadSession(db, { userId, studyId, scheduleId })
        if (cancelled) return
        plan = planResume({ ...saved, cfg, arm, nowMs: Date.now(), startOrder: cfg.part_b ? orderFor(0).order : null })
        if (plan.action === 'complete') {
          // a finished session reopened: the step completes at once
          if (!completedRef.current) { completedRef.current = true; onSessionComplete?.({ run_id: plan.result.run_id, arm, status: 'completed', reopened: true }) }
          return
        }
        if (plan.action === 'ended') { show({ kind: 'done', status: plan.status, arm, runId: plan.result?.run_id ?? null }); return }
        if (plan.action === 'refuse') {
          console.error('bcat threshold: the saved run cannot be continued:', plan.reason, plan.gap ?? '')
          store.adoptSavedRun(plan.tip.id)
          // closingResult (resume.js): with Part A's saved readout when Part A had ended. 'engine_changed', or
          // 'chain_broken' when the saved engine trials have a gap or an overlap (replay could never rebuild them)
          const status = refusedStatus(plan)
          await store.saveResult(closingResult({ plan, cfg, status }))
          await ended(status)
          return
        }
        if (plan.practiceCompleted && (plan.action === 'resume' || plan.engineTrials.length)) {
          onUi({ what: 'restoring' })
          show({ kind: 'restoring' })
          restored = await engine.call({ type: 'restore', cfg: cfg.engine, seed: Number(plan.tip.seed), trials: plan.engineTrials,
            expect: { engine_version: plan.tip.engine_version, config_hash: plan.tip.config_hash },
            ...(cfg.part_b ? { part_b: { items: buildPartBPlan(cfg, Number(plan.tip.seed), orderFor(Number(plan.tip.seed)).order).items } } : {}) })
          if (cancelled) return
        }
        if (plan.action === 'timed_out') {
          // past the time limit: cannot be resumed or completed. The chain is closed with what exists.
          const readout = restored ? (await engine.call({ type: 'abort' })).readout : null
          store.adoptSavedRun(plan.tip.id)
          await store.saveResult(closingResult({ plan, cfg, status: 'timed_out', readout, engineMode: engine.mode }))
          await ended('timed_out')
          return
        }
      }
      const resuming = plan.action === 'resume'
      const seed = resuming ? Number(plan.tip.seed) : newSeed()
      const runId = newRunId()
      const sequence = createTrialSequence(undefined, resuming ? { pending: plan.pending, repeated: plan.repeated, withheld: plan.withheld } : null)
      if (preview) window.__bcatThreshold = { runId, ui: { what: 'start' }, snapshot: () => store.snapshot(runId) }
      const kind = studyMode ? 'study' : sim ? 'simulated' : cfg.demo ? 'demo' : 'preview'
      const simulated = sim ? createSimulatedPresenter({ cfg, arm, seed, ...(choice.sim ? SIM_SCENARIOS[choice.sim] : {}) }) : null
      const present = sim ? simulated : live.present
      if (fullscreen.wanted) {
        // the test build's page: Continue (or the space bar) switches to full screen; if refused, windowed
        let req = null
        await page({ id: 'fullscreen_enter', paragraphs: [FULLSCREEN.enter], hint: FULLSCREEN.hint, gesture: () => { req = fullscreen.enter() } })
        await req
        if (cancelled) return
      }
      onUi({ what: 'fullscreen', ...fullscreen.runFacts() })
      const framesP = sim ? Promise.resolve(null) : measureFramePeriod().then(p => { framePeriod = p; return p })
      if (!sim) {
        const st = cfg.engine.stimulus
        const pages = instructionPages(arm, Number(st.n_lead_in_pulses) + Number(st.n_pulses), cfg.keys, stepSetting?.platform)
        for (let i = 0; i < pages.length; i++) {
          await page({ id: `instructions_${i + 1}`, counter: `${i + 1} / ${pages.length}`, ...pages[i] })
        }
      }
      const measured = await framesP
      await engine.ready()   // review item 9: the run records where the engine will run
      if (cancelled) return
      const plannedTrials = buildTrialPlan(cfg, seed).counts.total
      const start = cfg.part_b ? orderFor(seed) : null
      const partBPlan = cfg.part_b ? buildPartBPlan(cfg, seed, start.order) : null
      await store.saveRun(makeRunRecord({
        id: runId, arm, cfg, seed, kind, plannedTrials, policy: sequence.policy,
        engineMode: engine.mode, framePeriodMs: measured, client: clientFacts(measured), fullscreen: fullscreen.runFacts(),
        runStartPerfMs: runStart, perfTimeOriginMs: typeof performance.timeOrigin === 'number' ? performance.timeOrigin : null,
        resumedFrom: resuming ? plan.tip.id : null,
        resumeState: resuming ? { from_run: plan.tip.id, chain_runs: plan.chain.length, n_saved_rows: plan.rows.length,
          n_replayed: plan.engineTrials.length, practice_completed: plan.practiceCompleted, lost_trial: !!(plan.lostTrial && restored && restored.trial),
          lost_trial_index: plan.lostTrial && restored && restored.trial ? restored.trial.trial_index : null, pending_repeats: plan.pending.length,
          break_taken: plan.breakTaken, elapsed_ms_at_resume: plan.elapsedMs, replay_ms: restored ? restored.replay_ms ?? null : null,
          ...(cfg.part_b ? { part_b_started: !!plan.partB?.started, part_b_items_done: plan.partB?.nItemsDone ?? 0,
            n_part_b_replayed: restored ? restored.n_part_b_replayed ?? null : null } : {}) } : null,
        ...(cfg.part_b ? { partB: { startOrder: start.order, orderSource: start.source, plannedTrials: partBPlan.counts.total } } : {}),
      }))
      // In a simulated run nothing is shown: the practice pages and the break are skipped (the break is recorded
      // as not shown), and the rules run on the simulated presenter's clock.
      const pages = sim ? {
        beforeMain: async () => { onUi({ what: 'simulating' }); show({ kind: 'simulating' }) },
      } : {
        practiceIntro: () => page({ id: 'practice_intro', paragraphs: [PRACTICE_INTRO] }),
        practiceFeedback: spec => page({ id: 'practice_feedback', paragraphs: [PRACTICE_FEEDBACK[spec.cell]] }),
        practiceRetry: () => page({ id: 'practice_retry', ...practiceRetryPage(arm, cfg.keys, stepSetting?.platform) }),
        ready: () => page({ id: 'ready', paragraphs: [READY] }),
        beforeMain: toTrialScreen,
        breakPage: async () => { await page({ id: 'break', ...breakPageFor(stepSetting?.platform) }); await toTrialScreen() },
        ...(cfg.part_b ? {
          partBIntro: async () => {
            await page({ id: 'part_b_intro', ...partBIntroPage(cfg.part_b.rating, { counterbalanced: cfg.part_b.rating_order === 'counterbalanced', practice: partBPlan.practice.length > 0 }) })
            await toTrialScreen()
          },
          // b is the plan's block (session.js), so after a reload mid-Part-B the number shown is the true one
          blockIntro: async b => { await page({ id: 'block_intro', block: b.block, order: b.order, ...blockIntroPage(b, cfg.part_b, stepSetting?.platform) }); await toTrialScreen() },
        } : {}),
      }
      const outcome = await runSession({
        cfg, arm, seed, engine, sequence, saveTrial, runId, isCancelled, compliance, gate, pages, plannedTrials, beforeTrial,
        present: sim ? present : async req => { await toTrialScreen(); return present(req) },
        clock: sim ? simulated.now : () => performance.now(),
        restore: resuming ? { ...plan, engineStart: restored ? async () => restored : null } : null,
        ...(cfg.part_b ? { partB: { plan: partBPlan } } : {}),
      })
      if (outcome.cancelled) return
      const { status } = outcome
      // the readout: the engine's, complete; after the time limit, what existed (the engine's abort readout,
      // readout.aborted true); with no engine trials (practice failed, or timed out in practice), none
      const readout = status === 'completed' ? (await engine.call({ type: 'readout' })).readout
        : outcome.engineStarted ? (await engine.call({ type: 'abort' })).readout : null
      const fs = fullscreen.summary()
      // a resumed session's result counts the whole chain, as its readout does
      const chain = resuming ? [...plan.rows, ...rows] : rows
      await store.saveResult(makeResultRecord({ runId, trials: chain, readout, status, engineMode: engine.mode, fullscreen: fs, session: outcome,
        nRuns: resuming ? plan.chain.length + 1 : 1, ...(cfg.part_b ? { partB: { startOrder: start.order } } : {}) }))
      await saveUntilDone()
      engine.terminate()
      if (cancelled) return
      fullscreen.exit()
      const counts = { rows: chain.length, interrupted: chain.filter(r => r.interrupted).length,
        repeats: chain.filter(r => r.phase === 'repeat').length, engineMode: engine.mode, unsaved: store.unsaved ?? 0,
        noncompliant: chain.filter(r => r.compliant === false).length, lines: chain.filter(r => r.reminder_shown).length,
        pages: chain.filter(r => r.reminder_page_shown).length,
        fullscreen: `${fs.windowed_reason ? `windowed (${fs.windowed_reason})` : 'asked'}; entered ${fs.entered ? 'yes' : 'no'}; exits ${fs.exits}; `
          + `return pages ${rows.filter(r => r.fullscreen_return_shown).length}; interrupted by an exit ${rows.filter(r => r.interruption_reasons?.includes('fullscreen_exit')).length}`,
        status, session: outcome,
        partB: cfg.part_b ? { partAReadout: outcome.partB?.partAReadout ?? null, startOrder: start.order, orderSource: start.source, planned: partBPlan.counts.total,
          nMain: chain.filter(r => r.part === 'B' && r.phase === 'main').length, nRated: chain.filter(r => r.part === 'B' && r.rating_value !== null).length,
          completed: !!outcome.partB?.completed } : null }
      onUi({ what: 'done', status })
      setView({ kind: 'done', status, runId, arm, readout, counts, data: preview ? store.snapshot(runId) : null })
    })().catch(err => {
      if (cancelled) return
      console.error('bcat threshold: the run stopped', err)
      fullscreen.exit()
      onUi({ what: 'error', message: String(err && err.message) })
      const lookup = err instanceof StoreError && ['missing', 'lookup', 'no_context', 'no_run'].includes(err.kind)
      setView({ kind: 'error', message: lookup ? ERRORS.start : ERRORS.engine })
    })

    return () => { cancelled = true; setRatingAsk(null); live.detach(); fullscreen.exit(); fullscreen.detach(); engine.terminate() }
  }, [choice]) // eslint-disable-line react-hooks/exhaustive-deps -- one run per choice; the props are fixed for a step

  // ── the space bar continues a page ───────────────────────────────────────
  useEffect(() => {
    if (view.kind !== 'page') return
    const onKey = ev => {
      if (ev.code !== 'Space' && ev.key !== ' ') return
      ev.preventDefault()
      if (ev.repeat || !pageContinueAllowed({ detail: 1, shownAt: view.shownAt, now: performance.now() })) return
      view.onContinue()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [view])

  const complete = (status = 'completed') => {
    if (completedRef.current) return
    completedRef.current = true
    onSessionComplete?.({ run_id: view.runId ?? null, arm: view.arm, n_rows: view.counts?.rows ?? null, status })
  }

  const download = () => {
    const blob = new Blob([JSON.stringify(view.data, null, 1)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `bcat_threshold_${view.data?.run?.kind ?? 'preview'}_${view.arm}_${String(view.runId).slice(0, 8)}.json`
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  // ── screens ───────────────────────────────────────────────────────────────
  let screen = null
  if (choice?.error) {
    console.error(`bcat threshold: no valid drawn value for assignment slot "bcat_arm"${stepSetting ? ` (this step runs ${stepSetting.arms.join(', ')})` : ''}`, assignments)
    screen = <Page><p className="bt-err" role="alert">{ERRORS.no_arm}</p></Page>
  } else if (choice?.chooser) {
    screen = <PreviewChooser initial={choice} stepSetting={stepSetting} onStart={c => setChoice(c)} />
  } else if (view.kind === 'device') {
    screen = <Page><p role="alert">{DEVICE[view.problem]}</p></Page>
  } else if (view.kind === 'error') {
    screen = <Page><p className="bt-err" role="alert">{view.message}</p></Page>
  } else if (view.kind === 'page') {
    screen = (
      <Page>
        {view.counter && <p className="bt-counter">{view.counter}</p>}
        {view.heading && <h2>{view.heading}</h2>}
        {view.paragraphs.map((p, i) => <p key={i}><Rich text={p} /></p>)}
        <div className="bt-actions">
          <button type="button" className="bt-btn"
            onClick={e => { if (pageContinueAllowed({ detail: e.detail, shownAt: view.shownAt, now: performance.now() })) view.onContinue() }}>{CONTINUE}</button>
          <p className="bt-hint"><Rich text={view.hint || CONTINUE_HINT} /></p>
        </div>
      </Page>
    )
  } else if (view.kind === 'restoring') {
    screen = <Page><p role="status">{RESTORING}</p></Page>
  } else if (view.kind === 'saving') {
    screen = <Page><p role="status">{SAVING}</p></Page>
  } else if (view.kind === 'save_failed') {
    screen = (
      <Page>
        <p className="bt-err" role="alert">{SAVE_FAILED.message}</p>
        <div className="bt-actions"><button type="button" className="bt-btn" onClick={() => view.onRetry()}>{SAVE_FAILED.retry}</button></div>
      </Page>
    )
  } else if (view.kind === 'simulating') {
    screen = <Page><p className="bt-counter">Preview</p><p>Simulated run under way: a simulated observer answers every trial, nothing is shown.</p></Page>
  } else if (view.kind === 'done') {
    // completed: the done page and Continue (the step completes). Ended early: that page, and no Continue (the step
    // does not complete), except where the page says the session continues (a pool time limit, texts.js endPage):
    // then Continue completes the step with the result's status, so the session goes on to its debrief.
    const ended = endPage(view.status, stepSetting?.platform)
    screen = (
      <Page>
        {ended ? ended.paragraphs.map((p, i) => <p key={i} role={i === 0 ? 'alert' : undefined}>{p}</p>) : (
          <>
            <h2>{DONE.heading}</h2>
            {DONE.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
          </>
        )}
        {preview && view.counts ? (
          <>
            <h3>Preview only</h3>
            <pre className="bt-readout">{readoutText(view.readout, view.counts)}</pre>
            <div className="bt-actions">
              <button type="button" className="bt-btn" onClick={download}>Download data (JSON)</button>
              <button type="button" className="bt-btn quiet" onClick={() => window.location.reload()}>Start again</button>
            </div>
          </>
        ) : ended && !ended.continues ? null : (
          <div className="bt-actions">
            <button type="button" className="bt-btn" onClick={() => complete(ended ? view.status : 'completed')}>{CONTINUE}</button>
          </div>
        )}
      </Page>
    )
  }

  const cueText = !cue || !choice?.arm ? ''
    : cue.kind === 'release' ? releaseKeysCue(KEYS)
      : cue.kind === 'compliance' ? complianceLine(choice.arm, KEYS)
        : cue.kind === 'practice' ? pacerReminder(choice.arm, KEYS) : ''
  return (
    <>
      {screen}
      <div className="bt bt-stage" hidden={view.kind !== 'trial'}>
        <p className="bt-cue" ref={cueRef} aria-live="polite">{cueText && <Rich text={cueText} />}</p>
        <Circle ref={circleRef} maxSize={DISPLAY.circle_max_size} minSize={DISPLAY.circle_min_size} />
        <div className="bt-question" ref={questionRef}>
          <AnswerPanel />
        </div>
        {ratingAsk && <RatingScale key={ratingAsk.id} settings={ratingAsk.settings} onConfirm={ratingAsk.onConfirm} />}
      </div>
    </>
  )
}

const ARM_LABELS = { vision: 'Vision (watch)', touch: 'Touch (hold W / S)', breath: 'Breath (breathe, hold W / S)', vision_hold: 'Watch and hold (breathe normally, hold W / S)' }
const VERSIONS = [
  { id: 'full', label: 'Full session', demo: false, simulate: false },
  { id: 'demo', label: 'Short demo (about 9 trials)', demo: true, simulate: false },
  { id: 'sim', label: 'Simulated observer (no display)', demo: false, simulate: true },
]

// Preview only: pick the arm and the version. Never shown in a study run (options.js).
function PreviewChooser({ initial, stepSetting = null, onStart }) {
  const arms = stepSetting ? stepSetting.arms : Object.keys(ARM_LABELS)
  const [arm, setArm] = useState(initial.arm || (stepSetting ? arms[0] : 'touch'))
  const [version, setVersion] = useState(initial.simulate ? 'sim' : initial.demo ? 'demo' : 'full')
  const [practice, setPractice] = useState(initial.practice !== false)
  const [partB, setPartB] = useState(initial.partB ? (initial.partB.rating && initial.partB.rating.scale) || 'line' : 'off')
  const v = VERSIONS.find(x => x.id === version)
  return (
    <Page>
      <p className="bt-counter">Preview · nothing is saved</p>
      <h2>BCAT threshold task</h2>
      <p>In a study the arm comes from the slot <code>bcat_arm</code>. Here, choose one.</p>
      {stepSetting && (
        <p>Step setting <code>{stepSetting.slug}</code> ({stepSetting.name}): exactly what the study step runs. Part A {stepSetting.partB.part_a_change_trials_per_direction} change
          trials per direction, then Part B, {stepSetting.partB.n_blocks} blocks ({stepSetting.partB.n_no_change} no-change, {stepSetting.partB.n_threshold_per_direction} threshold-level
          and {stepSetting.partB.n_large_per_direction} large per direction), {stepSetting.partB.rating.scale} rating, starting order drawn here (in a study: slot <code>bcat_rating_order</code>).</p>
      )}
      <div className="bt-choice" role="group" aria-label="Arm">
        {arms.map(a => (
          <button key={a} type="button" className="bt-btn quiet" aria-pressed={arm === a} onClick={() => setArm(a)}>{ARM_LABELS[a]}</button>
        ))}
      </div>
      <div className="bt-choice" role="group" aria-label="Version">
        {VERSIONS.map(x => (
          <button key={x.id} type="button" className="bt-btn quiet" aria-pressed={version === x.id} onClick={() => setVersion(x.id)}>{x.label}</button>
        ))}
      </div>
      <div className="bt-choice">
        <button type="button" className="bt-btn quiet" aria-pressed={practice} onClick={() => setPractice(p => !p)}>Practice rounds: {practice ? 'on' : 'off'}</button>
      </div>
      {!stepSetting && (
        <div className="bt-choice" role="group" aria-label="Part B">
          {[['off', 'Part B off'], ['line', 'Part B, line rating'], ['points', 'Part B, 6-point rating']].map(([id, label]) => (
            <button key={id} type="button" className="bt-btn quiet" aria-pressed={partB === id} onClick={() => setPartB(id)}>{label}</button>
          ))}
        </div>
      )}
      <div className="bt-actions">
        <button type="button" className="bt-btn" onClick={() => onStart({ arm, demo: v.demo, simulate: v.simulate, practice,
          ...(!stepSetting && partB !== 'off' ? { partB: { ...(initial.partB && typeof initial.partB === 'object' ? initial.partB : {}), rating: { scale: partB } } } : {}),
          ...(initial.startOrder ? { startOrder: initial.startOrder } : {}) })}>Start</button>
      </div>
    </Page>
  )
}
