// ── BCAT scanner pilot: the order of each session ───────────────────────────
//
// No React and no DOM: `present` shows a trial (pilotPresenter.js live, pilotSimulate.js in tests and previews), and
// `pages` are the screens between trials. Every trial becomes one row (makeRow), saved as soon as it is answered.
//
// Session 1: practice (three rounds with feedback, repeated until the keys are held well enough, up to three sets), then
//   the adaptive trials, breathing along, with two pauses.
// Session 2: 12 recalibration trials at each person's current 50% size; then the size is FIXED per direction; two
//   practice rounds with the wait and the confidence question; then three runs of 15.
// Instruction group: `guess` is told to give a best guess. `strict` is told to answer "same" rather than guess, and at
//   each pause sees how many of the unchanged rounds it called "same". Both groups get the same pauses.
//
// Interruptions (the page or full screen left before the question). Session 1 and recalibration: the answer is kept
//   but not used; the engine adds another change trial (session 1), or the item comes again at the end (recalibration).
//   Runs: the trial is shown once more at the end of its run. Past max_interrupted the session ends.
//
// Reload. `restore` holds the rows already saved, in order (seq runs on across reloads). Answers are replayed from the
//   recorded seed; the trial that was on screen was never saved, so it is shown again, marked after_reload. The fixed
//   sizes are read back from the first run row, never worked out again.

import { practiceTrials } from '../BcatThreshold/trialPlan.js'
import { createPracticeGate, createTimeLimit } from '../BcatThreshold/sessionRules.js'
import { createSession1Engine, createSizer, trialSpec } from './pilotEngine.js'
import { buildSession2Plan } from './pilotPlan.js'

const cancelled = Object.freeze({ cancelled: true })
const CORRECT = { speeding: 'sped_up', slowing: 'slowed', no_change: 'same' }

export class ReplayError extends Error { constructor(m) { super(m); this.name = 'ReplayError' } }

/** 'noticed' | 'missed' | 'wrong_direction' on a change trial; 'correct_same' | 'false_alarm' with no change */
export function outcomeOf(cell, response) {
  if (!response) return null
  if (cell === 'no_change') return response === 'same' ? 'correct_same' : 'false_alarm'
  return response === 'same' ? 'missed' : response === CORRECT[cell] ? 'noticed' : 'wrong_direction'
}

/** One trial as saved. Everything here is a recorded fact; pilotStore.js maps it to columns. */
export function makeRow({ runId, seq, phase, arm, kind, run = null, item = null, repeatOf = null, spec, shown, compliance, reminder, used = false,
  practiceGate = null, afterReload = false, fixedSizes = null, engine = null }) {
  const p = shown.pres, a = shown.answer
  return {
    run_id: runId, seq, phase, arm, trial_kind: kind, run_number: run, item, repeat_of: repeatOf,
    cell: spec.cell, is_change: spec.is_change, magnitude: spec.magnitude, log_ratio: spec.log_ratio, changed_pulse_s: spec.changed_pulse_s,
    response: a.response, response_key: a.key, rt_ms: a.rtMs, question_onset_ms: a.questionOnsetMs, outcome: outcomeOf(spec.cell, a.response),
    confidence: shown.confidence ? shown.confidence.value : null, confidence_rt_ms: shown.confidence ? shown.confidence.rtMs : null,
    interrupted: !!shown.interrupted, interruption_reasons: shown.interruptionReasons || [], used_for_size: used, after_reload: afterReload,
    compliant: compliance.compliant, compliance_coverage: compliance.coverage, compliance_skip: compliance.skip, noncompliant_streak: compliance.streak ?? null,
    reminder_shown: !!reminder.line, reminder_page_shown: !!reminder.page,
    practice_gate: practiceGate, fixed_sizes: fixedSizes, engine,
    timing: { t_start_ms: shown.tStartMs, planned_boundaries_ms: p.planned_boundaries_ms, delivered_boundaries_ms: p.delivered_boundaries_ms,
      dropped_frames: p.dropped_frames, max_frame_gap_ms: p.max_frame_gap_ms, frame_period_ms: p.frame_period_ms, n_frames: p.n_frames,
      t_end_ms: p.t_end, confidence_onset_ms: shown.confidence ? shown.confidence.onsetMs : null, answers_ignored_early: a.early ?? 0,
      fullscreen_at_onset: shown.fullscreenAtOnset ?? null },
    key_events: shown.keys?.events ?? [], focus_events: shown.focusEvents || [], wallclock_start: shown.wallclockStart,
  }
}

/** False alarms among a set of rows (repeats and interrupted trials left out). */
export function sameCount(rows) {
  const nc = rows.filter(r => r.cell === 'no_change' && r.phase !== 'practice' && !r.interrupted && r.response && !r.repeat_of)
  return { unchanged: nc.length, said_same: nc.filter(r => r.response === 'same').length }
}

function makeShower(o, rows) {
  const { cfg, present, saveTrial, runId, isCancelled, gate = null, beforeTrial = null, complianceFor, timeLimit } = o
  const restored = o.restore ? o.restore.rows : []
  let seq = restored.reduce((m, r) => Math.max(m, r.seq), 0)
  let first = restored.length > 0
  let interrupted = restored.filter(r => r.interrupted && r.phase !== 'practice').length
  const comp = {}
  const complianceOf = arm => {
    if (!comp[arm]) { comp[arm] = complianceFor(arm); if (restored.length) comp[arm].restore(restored.filter(r => r.arm === arm)) }
    return comp[arm]
  }
  /** @returns the saved row, or { cancelled }, { timed_out } or { capped, row } */
  async function show({ phase, arm, kind, spec, run, item, repeatOf, delayed = false, usable = false, extra = () => ({}) }) {
    const c = complianceOf(arm)
    if (isCancelled()) return cancelled
    if (timeLimit.exceeded()) return { timed_out: true }
    const reminder = await c.before()
    if (isCancelled()) return cancelled
    let shown
    for (;;) {
      if (beforeTrial) await beforeTrial()
      if (gate) await gate()
      if (isCancelled()) return cancelled
      if (timeLimit.exceeded()) return { timed_out: true }
      timeLimit.start()
      shown = await present({ phase, arm, spec, reminder: reminder.line, questionAfterChangeMs: delayed ? cfg.pilot.session2.question_after_change_ms : null, confidence: delayed })
      if (shown.cancelled) return cancelled
      if (!shown.fullscreen_lost) break
    }
    const compliance = c.after(shown)
    seq += 1
    const row = makeRow({ runId, seq, phase, arm, kind, run, item, repeatOf, spec, shown, compliance, reminder,
      used: usable && !shown.interrupted, afterReload: first, ...extra({ shown, compliance }) })
    first = false
    rows.push(row)
    await saveTrial(row)
    if (row.interrupted && phase !== 'practice') { interrupted += 1; if (interrupted > cfg.pilot.max_interrupted) return { capped: true, row } }
    return row
  }
  return { show }
}
const ending = r => (r.cancelled ? cancelled : r.timed_out ? { status: 'timed_out' } : r.capped ? { status: 'interruption_cap' } : null)

function commonStart(o) {
  const rows = o.restore ? o.restore.rows.slice() : []
  const timeLimit = createTimeLimit({ limitMs: o.cfg.session.max_total_ms, now: o.clock || (() => performance.now()) })
  if (rows.length) timeLimit.resumeFrom(o.restore.elapsedMs || 0)
  return { rows, timeLimit, ...makeShower({ ...o, timeLimit }, rows) }
}

/** @returns {Promise<{ cancelled: true } | { status, rows, readout, sizes, elapsedMs, practice }>} */
export async function runSession1(o) {
  const { cfg, seed, pages = {} } = o
  const arm = 'breath'
  const { rows, timeLimit, show } = commonStart(o)
  const engine = createSession1Engine(cfg.engine, seed)
  const practice = createPracticeGate({ cfg, arm })
  const done = (status) => ({ status, rows, elapsedMs: timeLimit.elapsed(), practice: practice.summary(), readout: rows.some(r => r.phase === 'main') ? engine.readout() : null,
    sizes: status === 'completed' ? sizesFrom(cfg, rows, 1) : null })
  // replay
  const main = rows.filter(r => r.phase === 'main')
  main.forEach((r, i) => {
    const t = engine.current
    if (!t || t.trial_index !== r.item || t.cell !== r.cell || Math.abs(t.magnitude - r.magnitude) > 1e-9) throw new ReplayError(`session 1: saved trial ${i + 1} is not the one the engine offers`)
    engine.answer(r.used_for_size ? r.response : null)
  })
  practice.restore(rows)
  if (!practice.completed && !main.length) {
    if (pages.practiceIntro) await pages.practiceIntro()
    for (;;) {
      let verdict = null
      const specs = practiceTrials(cfg)
      for (let i = 0; i < specs.length; i++) {
        const spec = specs[i]
        const r = await show({ phase: 'practice', arm, kind: 'practice', spec, extra: ({ compliance }) => {
          practice.add(compliance)
          if (i === specs.length - 1) verdict = practice.closeSet()
          return { practiceGate: verdict }
        } })
        const e = ending(r); if (e) return e.cancelled ? e : done(e.status)
        if (pages.practiceFeedback) await pages.practiceFeedback(spec.cell)
      }
      if (verdict.completed) break
      if (verdict.verdict === 'failed') return done('practice_failed')
      if (pages.practiceRetry) await pages.practiceRetry()
    }
  }
  if (o.isCancelled()) return cancelled
  if (pages.ready) await pages.ready()
  let n = main.length
  while (engine.current) {
    const spec = engine.current
    const r = await show({ phase: 'main', arm, kind: spec.placement === 'no_change' ? 'no_change' : 'adaptive', spec, item: spec.trial_index, usable: true })
    const e = ending(r)
    if (e) return e.cancelled ? e : done(e.status)
    engine.answer(r.used_for_size ? r.response : null)
    n += 1
    if (cfg.pilot.session1.pause_after.includes(n) && engine.current && pages.pause) {
      const from = [0, ...cfg.pilot.session1.pause_after].filter(x => x < n).at(-1)
      await pages.pause(sameCount(rows.filter(x => x.phase === 'main').slice(from, n)))
      if (o.isCancelled()) return cancelled
    }
  }
  return done('completed')
}

const usedAnswers = rows => rows.filter(r => r.used_for_size && r.response).map(r => ({ cell: r.cell, magnitude: r.magnitude, response: r.response }))
const sizerOpts = (cfg, weight) => ({ weight, target: cfg.pilot.target_noticed, min: cfg.pilot.session2.size_min, max: cfg.pilot.session2.size_max })
export function sizesFrom(cfg, session1Rows, weight, session2Rows = []) {
  const z = createSizer(cfg.engine, usedAnswers(session1Rows), sizerOpts(cfg, weight))
  for (const t of usedAnswers(session2Rows)) z.update(t)
  return { speeding: z.size('speeding'), slowing: z.size('slowing') }
}

/** @param {object} o  as session 1, plus session1Rows (its saved main rows) and circlePosition */
export async function runSession2(o) {
  const { cfg, seed, pages = {}, session1Rows, circlePosition } = o
  const { rows, timeLimit, show } = commonStart(o)
  const plan = buildSession2Plan(cfg.pilot, seed, circlePosition)
  const st = cfg.engine.stimulus, s2 = cfg.pilot.session2
  let sizes = rows.find(r => r.fixed_sizes)?.fixed_sizes ?? null
  const done = status => ({ status, rows, elapsedMs: timeLimit.elapsed(), sizes, practice: null, readout: null })

  if (!sizes) {
    const sizer = createSizer(cfg.engine, usedAnswers(session1Rows), sizerOpts(cfg, s2.session1_weight))
    for (const t of usedAnswers(rows)) sizer.update(t)
    if (pages.recalIntro && !rows.length) await pages.recalIntro()
    // shown once each; then those interrupted, once more
    const seen = new Set(rows.filter(r => r.phase === 'recal').map(r => r.item))
    const again = new Set(rows.filter(r => r.phase === 'recal' && r.repeat_of).map(r => r.repeat_of))
    const queue = plan.recal.filter(it => !seen.has(it.item)).map(it => ({ it, repeatOf: null }))
    for (const r of rows) if (r.phase === 'recal' && r.interrupted && !r.repeat_of && !again.has(r.item)) queue.push({ it: plan.recal[r.item - 1], repeatOf: r.item })
    while (queue.length) {
      const { it, repeatOf } = queue.shift()
      const target = it.cell === 'no_change' ? null : sizer.size(it.cell)
      const spec = trialSpec(st, { cell: it.cell, magnitude: target ? target.magnitude : 0 })
      const r = await show({ phase: 'recal', arm: 'breath', kind: it.kind, spec, item: it.item, repeatOf, usable: true, extra: () => ({ engine: target }) })
      const e = ending(r); if (e) return e.cancelled ? e : done(e.status)
      if (r.used_for_size) sizer.update({ cell: r.cell, magnitude: r.magnitude, response: r.response })
      else if (!repeatOf) queue.push({ it, repeatOf: it.item })
    }
    sizes = { speeding: sizer.size('speeding'), slowing: sizer.size('slowing') }
  }

  // practice for the wait and the confidence question, until a run has begun
  const started = rows.some(r => r.phase === 'main')
  if (!started) {
    if (pages.runsIntro) await pages.runsIntro()
    for (const cell of ['slowing', 'no_change']) {
      const spec = trialSpec(st, { cell, magnitude: cell === 'no_change' ? 0 : Math.log(1.5) })
      const r = await show({ phase: 'practice', arm: 'breath', kind: 'practice', spec, delayed: true })
      const e = ending(r); if (e) return e.cancelled ? e : done(e.status)
      if (pages.practiceFeedback) await pages.practiceFeedback(cell)
    }
  }
  if (o.isCancelled()) return cancelled

  const magnitudeOf = it => (it.kind === 'threshold' ? sizes[it.cell].magnitude : it.kind === 'obvious' ? s2.obvious[it.cell] : 0)
  for (const run of plan.runs) {
    const mine = () => rows.filter(r => r.phase === 'main' && r.run_number === run.run)
    const seen = new Set(mine().filter(r => !r.repeat_of).map(r => r.item))
    const queue = run.items.filter(it => !seen.has(it.item)).map(it => ({ it, repeatOf: null }))
    for (const r of mine()) if (r.interrupted && !r.repeat_of && !mine().some(x => x.repeat_of === r.item)) queue.push({ it: run.items.find(i => i.item === r.item), repeatOf: r.item })
    if (!queue.length) continue
    if (pages.runIntro) await pages.runIntro({ run: run.run, n: plan.runs.length, arm: run.arm })
    if (o.isCancelled()) return cancelled
    while (queue.length) {
      const { it, repeatOf } = queue.shift()
      const spec = trialSpec(st, { cell: it.cell, magnitude: magnitudeOf(it) })
      const r = await show({ phase: 'main', arm: run.arm, kind: it.kind, spec, run: run.run, item: it.item, repeatOf, delayed: true, extra: () => ({ fixedSizes: sizes }) })
      const e = ending(r); if (e) return e.cancelled ? e : done(e.status)
      if (r.interrupted && !repeatOf) queue.push({ it, repeatOf: it.item })
    }
    if (run.run < plan.runs.length && pages.pause) { await pages.pause(sameCount(mine())); if (o.isCancelled()) return cancelled }
  }
  return done('completed')
}
