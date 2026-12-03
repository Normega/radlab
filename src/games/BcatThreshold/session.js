// ── BCAT threshold: the order of a run (practice, engine trials, repeats) ──
//
// No React and no DOM: everything that shows a trial is a `present` function passed in, so the same code runs
// a live session (presenter.js, in the browser) and a simulated one (simulate.js, in a preview or in node).
// session.test.mjs runs whole simulated sessions through it on the engine's main-thread controller.
//
// present({ phase, spec, reminder } | { phase, specPromise, reminder }) resolves to
//   { pres, answer: { response, key, rtMs, questionOnsetMs }, interrupted, focusEvents, keys, tStartMs, wallclockStart }
// or { no_trial: true } (specPromise gave null) or { cancelled: true }, or { fullscreen_lost: true } when the
// participant was out of full screen as the trial was about to start (presenter.js): nothing was shown, and the
// trial is asked for again after the return page.
//
// Engine trials (PLAN.md section 3): the answer goes to the engine at once, and while the engine updates (in
// its worker) the next trial already starts with fixation and its baseline pulses, its level arriving within a few
// hundred ms (trialLoop.js holds the circle if it ever does not). That needs the previous reply's
// last_trial === false, which says the session goes on whatever this answer is; otherwise it waits for the
// reply. What the engine is given, and what is shown again later, is sequence.js's rule.
//
// Compliance reminders (compliance.js), when a `compliance` object is passed: before each trial it may show the
// page reminder (awaited, so the next trial waits for Continue; the engine meanwhile computes as usual) and
// asks the presenter for the fixation line (present({ ..., reminder: true })); after each trial it scores the
// trial. Neither touches what the engine is given. Without one, rows carry no compliance facts.
//
// Full screen (fullscreen.js), when a `gate` is passed: after the compliance page and right before each trial,
// gate() shows the return-to-full-screen page if the participant is out of full screen, and the trial waits for
// it (it resolves true if the page was shown). If they leave full screen after that and before the circle starts
// (for instance while the keys-up gate waits for W and S to be let go), present() starts nothing and says so,
// and the return page comes first again. A full-screen exit during a trial reaches sequence.js as an
// interruption, through present()'s `interrupted`, like a blur. Without a gate nothing is asked.
//
// The session's own rules (sessionRules.js; Norm, 2026-11-19), in runSession:
//   practice gate  practice runs in sets; after each set the gate decides: go on, another set (after
//                  pages.practiceRetry), or end ('practice_failed'). Vision: one set, no gate.
//   break          before the first main trial once breakAfterMain(planned) main trials have been shown,
//                  pages.breakPage (the participant leaves it when they like); recorded on that trial's row.
//   time limit     checked before every trial (practice, main, repeat) and again after the pages before it; past
//                  it no new trial starts, the trial on screen finishes, and the run ends 'timed_out'.
//   moving average after every main trial, recorded on its row (createMovingCompliance). It never stops anything.
// The order before each trial: time limit, break page, compliance page, time limit again, beforeTrial (the
// store's check), return-to-full-screen page, the trial.
//
// Saving (Stage C; review items 4 and 5). saveTrial is called as soon as a trial's row can be made; for a main
// trial that is when the engine has replied (the row carries the posterior after the update), and if the engine
// call fails the row is saved without the reply before the error goes on, so an answered trial is never lost.
// `beforeTrial`, when passed, runs before every trial: the step uses it to stop at once on a permanent save
// failure and to wait for a stalled save queue (BcatThreshold.jsx), so a failed save is not found only at the end.
//
// Resume (resume.js), when `restore` is passed to runSession: the practice gate, the compliance reminders, the
// moving average and the time limit are rebuilt from the chain's saved rows; practice runs only if it was not
// completed; the engine starts from `restore` (engine/taskController.js) instead of `init`; the engine trial that
// was on screen when the page closed (restore.lostTrial) is recorded as lost_on_reload, sent to the engine as
// unanswered and queued to be repeated, by sequence.js's rule; the break is not shown again if it was taken.
//
// Part B (Stage R, 2026-11-29), when cfg.part_b is set (partB.js has the plan, passed as o.partB.plan). After Part A
// (practice, the adaptive trials with the midpoint break, Part A's repeats): the page between the parts
// (pages.partBIntro; it counts as a break: shown, start, end and duration go on the first Part B row and the result),
// the two practice rating trials (one in each order; never sent to the engine), then the blocks. Each block opens with
// its line (pages.blockIntro(block)), then its trials in the plan's order, then the repeats of its interrupted trials.
// A Part B trial is a Part A trial plus one rating, before or after the detection question (present({ ..., rating:
// { order } })): the same fixation, key holds, compliance scoring and reminders, interruption rule, full-screen gate,
// time limit and saving. Its level is planned by the engine when the trial is about to start, from the posterior
// after every earlier answer ('part_b_trial'), and the detection answer goes to the engine as in Part A. The engine's
// readout when Part A ended is saved on the main row whose answer ended it (`part_a_readout`) and on the result.
// Every row of a Part B run says its part ('A' or 'B'); with Part B off, nothing in this file changes what a run does
// or records (sessionRun.test.mjs, Stage C's own rows bit for bit).
// Resume within Part B (restore.partB, resume.js): the engine replays Part A and Part B (taskController.js); if no
// Part B main trial was saved yet, the page between the parts and the practice come again; otherwise Part B continues
// at the plan's next item, which counts as on screen when the page closed (lost_on_reload, unanswered for the engine,
// repeated once at the end of its block), and the block's line is shown again first. Repeats still owed are shown at
// the end of the block the session resumes in.

import { practiceTrials } from './trialPlan.js'
import { makeTrialRecord } from './records.js'
import { engineItem, partBTag } from './partB.js'
import { breakAfterMain, createPracticeGate, createTimeLimit, createMovingCompliance } from './sessionRules.js'

const cancelled = Object.freeze({ cancelled: true })
const NO_REMINDER = Object.freeze({ line: false, page: false })
const before = compliance => (compliance ? compliance.before() : NO_REMINDER)
const after = (compliance, shown) => (compliance ? compliance.after(shown) : null)
const fullscreenGate = async gate => (gate ? !!(await gate()) : false)
const timeUp = timeLimit => !!timeLimit && timeLimit.exceeded()
// what present() reports about full screen and the interruption, for makeTrialRecord
const shownFacts = shown => ({ interruptionReasons: shown.interruptionReasons, fullscreenAtOnset: shown.fullscreenAtOnset })
const defaultClock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
// In a Part B run every row says its part; in any other run nothing is added (records.js adds no Part B field).
const partA = cfg => (cfg && cfg.part_b ? { part: 'A' } : {})

// The return page (when needed), then the trial; again if full screen was lost before the circle could start.
async function showTrial({ gate, present, req, isCancelled, timeLimit, beforeTrial = null }) {
  let fullscreenReturn = false
  for (;;) {
    if (beforeTrial) await beforeTrial()
    if (isCancelled()) return { shown: cancelled, fullscreenReturn }
    if (await fullscreenGate(gate)) fullscreenReturn = true
    if (isCancelled()) return { shown: cancelled, fullscreenReturn }
    if (timeLimit) timeLimit.start()           // the first trial's start is the time limit's origin
    const shown = await present(req)
    if (shown && shown.fullscreen_lost) { fullscreenReturn = true; continue }
    return { shown, fullscreenReturn }
  }
}

/**
 * The practice: sets of the configured trials, each trial followed by afterEach(spec) (the feedback page). Never
 * sent to the engine. With a practice gate (touch, breath), after each set the gate decides; a set that does not
 * pass is followed by retryPage(verdict) and another set, up to the gate's max_sets.
 * @returns {Promise<{ done: true, status: 'completed' } | { status: 'practice_failed' | 'timed_out' } | { cancelled: true }>}
 *   with `gate`: the gate's summary (null without one)
 */
export async function runPractice({ cfg, arm = null, present, sequence, saveTrial, runId, afterEach, retryPage = null, isCancelled = () => false,
  compliance = null, gate = null, timeLimit = null, practiceGate = null, beforeTrial = null }) {
  const specs = practiceTrials(cfg)
  const pg = practiceGate ?? (arm ? createPracticeGate({ cfg, arm }) : null)
  const summary = () => (pg ? pg.summary() : null)
  if (!specs.length) return { done: true, status: 'completed', gate: summary() }
  for (;;) {
    const setNo = (pg ? pg.setsDone : 0) + 1
    let verdict = null
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i]
      if (isCancelled()) return cancelled
      if (timeUp(timeLimit)) return { status: 'timed_out', gate: summary() }
      const reminder = await before(compliance)
      if (isCancelled()) return cancelled
      if (timeUp(timeLimit)) return { status: 'timed_out', gate: summary() }
      const { shown, fullscreenReturn } = await showTrial({ gate, present, req: { phase: 'practice', spec, reminder: reminder.line }, isCancelled, timeLimit, beforeTrial })
      if (shown.cancelled) return cancelled
      const comp = after(compliance, shown)
      if (pg) pg.add(comp)
      if (pg && i === specs.length - 1) verdict = pg.closeSet()
      const seq = sequence.nextSeq()
      await saveTrial(makeTrialRecord({ runId, seq, phase: 'practice', spec, pres: shown.pres, answer: shown.answer,
        interrupted: shown.interrupted, focusEvents: shown.focusEvents, keys: shown.keys, tStartMs: shown.tStartMs,
        wallclockStart: shown.wallclockStart, compliance: comp, reminder, fullscreenReturn, ...shownFacts(shown),
        practiceSet: setNo, practiceGate: verdict, ...partA(cfg) }))
      if (afterEach) await afterEach(spec)
    }
    if (!pg || verdict.completed) return { done: true, status: 'completed', gate: summary() }
    if (verdict.verdict === 'failed') return { status: 'practice_failed', gate: summary() }
    if (isCancelled()) return cancelled
    if (retryPage) {
      await retryPage(verdict)
      // the retry page repeats the arm's instruction: it stands in for a compliance page reminder now due
      if (compliance && compliance.tracker) compliance.tracker.pageShownElsewhere()
    }
  }
}

// The break: the page (if any) and what to record. `shown` false where nothing is shown (a simulated run).
async function takeBreak({ breakPage, afterMain, afterSeq, clock }) {
  const t0 = clock(), startedAt = new Date().toISOString()
  if (breakPage) await breakPage()
  const t1 = clock()
  return { after_main: afterMain, after_seq: afterSeq, shown: !!breakPage, started_at: startedAt, ended_at: new Date().toISOString(), duration_ms: t1 - t0 }
}

/**
 * The adaptive trials, from init to the engine's last trial (or the time limit).
 * @param {object} o
 * @param {number|null} [o.breakAt]     the break comes before the first main trial after this many (null: none)
 * @param {() => Promise<void>} [o.breakPage]
 * @param {ReturnType<typeof createMovingCompliance>} [o.moving]
 * @param {ReturnType<typeof createTimeLimit>} [o.timeLimit]
 * @returns {Promise<{ init: object, n: number, stopped: null|'timed_out'|'interruption_cap', break: object } | { cancelled: true }>}
 */
export async function runEngineTrials(o) {
  const saves = []
  try {
    return await engineTrials(o, saves)
  } catch (err) {
    await Promise.allSettled(saves)   // rows already handed over are saved even when the run stops on an error
    throw err
  }
}

async function engineTrials({ engine, cfg, seed, present, sequence, saveTrial, runId, isCancelled = () => false, prestart = true, compliance = null, gate = null,
  breakAt = null, breakPage = null, moving = null, timeLimit = null, clock = defaultClock, beforeTrial = null,
  start = null, lostFirst = false, n0 = 0, breakTaken = null }, saves) {
  const init = start ? await start() : await engine.call({ type: 'init', cfg: cfg.engine, seed })
  let source = init.trial ? { spec: init.trial } : null
  let lastFlag = init.last_trial
  let n = n0, stopped = null, breakFacts = null, partAReadout = null
  const breakDone = () => !!breakFacts || !!breakTaken
  // Part B runs: the answer that ends Part A brings the engine's readout, saved on that answer's row
  const withReadout = !!cfg.part_b
  // an engine reply, and the row saved whatever happens to it (review item 4)
  const respondAndSave = (spec, engineResponse, makeRow) => {
    const replyP = engine.call({ type: 'respond', trial_index: spec.trial_index, response: engineResponse })
    const rowP = !withReadout ? replyP.then(reply => makeRow(reply))
      : replyP.then(async reply => {
        if (reply.finished) partAReadout = (await engine.call({ type: 'readout' })).readout
        return makeRow(reply, reply.finished ? partAReadout : null)
      })
    const saved = rowP.then(row => saveTrial(row), async err => { await saveTrial(makeRow(null)); throw err })
    saved.catch(() => {})   // awaited below; this only stops an early "unhandled rejection"
    saves.push(saved)
    return replyP
  }
  const cancelledAfterSaves = async () => { await Promise.allSettled(saves); return cancelled }
  if (lostFirst && source) {
    // resume: the trial on screen when the page closed. The interruption rule: unanswered for the engine, repeated once.
    const spec = init.trial
    const decision = sequence.mainAnswered({ spec, response: null, interrupted: true })
    const seq = sequence.nextSeq()
    n += 1
    const comp = compliance && compliance.notAssessed ? compliance.notAssessed('lost_on_reload') : null
    const mv = moving ? moving.add(comp) : null
    const lostPres = { planned_boundaries_ms: null, t_end: null }
    const reply = await respondAndSave(spec, decision.engineResponse, (r, ro) => makeTrialRecord({ runId, seq, phase: 'main', spec, pres: lostPres,
      answer: { response: null, key: null, rtMs: null, questionOnsetMs: null }, interrupted: true, interruptionReasons: ['page_closed'],
      focusEvents: [], keys: null, engineResponse: decision.engineResponse, reply: r, repeatQueued: decision.repeatQueued,
      compliance: comp, moving: mv, lostOnReload: true, ...partAFields(cfg, ro) }))
    source = reply.finished || decision.capped ? null : { spec: reply.next_trial }
    lastFlag = reply.last_trial
    if (decision.capped) stopped = 'interruption_cap'
  }
  while (source) {
    if (isCancelled()) return cancelledAfterSaves()
    if (timeUp(timeLimit)) { stopped = 'timed_out'; break }
    let breakBefore = null
    if (breakAt !== null && breakAt > 0 && !breakDone() && n >= breakAt) {
      breakBefore = breakFacts = await takeBreak({ breakPage, afterMain: n, afterSeq: sequence.seq, clock })
      if (isCancelled()) return cancelledAfterSaves()
    }
    const reminder = await before(compliance)
    if (isCancelled()) return cancelledAfterSaves()
    if (timeUp(timeLimit)) { stopped = 'timed_out'; break }   // the break and the pages count toward the limit
    const { shown, fullscreenReturn } = await showTrial({ gate, present, req: { phase: 'main', ...source, reminder: reminder.line }, isCancelled, timeLimit, beforeTrial })
    if (shown.cancelled) return cancelledAfterSaves()
    if (shown.no_trial) break
    const spec = shown.pres.spec
    const comp = after(compliance, shown)
    const mv = moving ? moving.add(comp) : null
    // the engine gets the answer as sequence.js decides; compliance plays no part in it
    const decision = sequence.mainAnswered({ spec, response: shown.answer.response, interrupted: shown.interrupted })
    const seq = sequence.nextSeq()
    n += 1
    const replyP = respondAndSave(spec, decision.engineResponse, (reply, ro) => makeTrialRecord({ runId, seq, phase: 'main', spec, pres: shown.pres,
      answer: shown.answer, interrupted: shown.interrupted, focusEvents: shown.focusEvents, keys: shown.keys,
      engineResponse: decision.engineResponse, reply, repeatQueued: decision.repeatQueued, tStartMs: shown.tStartMs,
      wallclockStart: shown.wallclockStart, compliance: comp, reminder, fullscreenReturn, ...shownFacts(shown),
      moving: mv, breakBefore, ...partAFields(cfg, ro) }))
    if (decision.capped) { await replyP.catch(() => {}); stopped = 'interruption_cap'; break }   // review item 2
    if (prestart && lastFlag === false) {
      source = { specPromise: replyP.then(r => { lastFlag = r.last_trial; return r.next_trial }) }
    } else {
      const r = await replyP
      if (r.finished) break
      source = { spec: r.next_trial }
      lastFlag = r.last_trial
    }
  }
  await Promise.all(saves)
  const brk = breakFacts ? { taken: true, due_after_main: breakAt, ...breakFacts }
    : breakTaken ? { taken: true, due_after_main: breakAt, ...(typeof breakTaken === 'object' ? breakTaken : {}), before_reload: true }
      : { taken: false, due_after_main: breakAt }
  return { init, n, stopped, break: brk, partAReadout }
}

// A Part A main row of a Part B run: its part, and the readout if its answer ended Part A
const partAFields = (cfg, ro) => (cfg.part_b ? { part: 'A', ...(ro ? { partAReadout: ro } : {}) } : {})

/**
 * The repeats sequence.js queued, each shown once, data only. Stops at the time limit. A Part B trial's repeat (its
 * spec carries part_b) is a rating trial again, in its original's rating order. `cfg` is needed only in a Part B run.
 */
export async function runRepeats({ cfg = null, present, sequence, saveTrial, runId, isCancelled = () => false, compliance = null, gate = null, timeLimit = null, beforeTrial = null,
  firstRowFacts = null }) {
  let r, n = 0
  while (sequence.pendingRepeats > 0) {
    if (isCancelled()) return cancelled
    if (timeUp(timeLimit)) return { n, stopped: 'timed_out' }
    const reminder = await before(compliance)
    if (isCancelled()) return cancelled
    if (timeUp(timeLimit)) return { n, stopped: 'timed_out' }
    r = sequence.takeRepeat()
    const tagB = r.spec && r.spec.part_b ? r.spec.part_b : null
    const req = { phase: 'repeat', spec: r.spec, reminder: reminder.line, ...(tagB ? { rating: { order: tagB.order } } : {}) }
    const { shown, fullscreenReturn } = await showTrial({ gate, present, req, isCancelled, timeLimit, beforeTrial })
    if (shown.cancelled) return cancelled
    const seq = sequence.nextSeq()
    n += 1
    const part = cfg && cfg.part_b ? { part: tagB ? 'B' : 'A', ...(tagB ? { rating: shown.rating || null } : {}), ...(n === 1 && firstRowFacts ? firstRowFacts : {}) } : {}
    await saveTrial(makeTrialRecord({ runId, seq, phase: 'repeat', spec: r.spec, pres: shown.pres, answer: shown.answer,
      interrupted: shown.interrupted, focusEvents: shown.focusEvents, keys: shown.keys, repeatOf: r.repeatOf,
      tStartMs: shown.tStartMs, wallclockStart: shown.wallclockStart, compliance: after(compliance, shown), reminder, fullscreenReturn,
      ...shownFacts(shown), ...part }))
  }
  return { n, stopped: null }
}

/**
 * A whole run: practice (gated), the engine trials (with the break), the repeats, under the time limit.
 * @param {object} o   everything runPractice / runEngineTrials / runRepeats take, plus:
 * @param {string} o.arm
 * @param {number} o.plannedTrials   buildTrialPlan(cfg, seed).counts.total (where the break falls)
 * @param {() => number} [o.clock]   the time limit's and the break's clock (performance.now; a simulated run's own)
 * @param {{ practiceIntro?, practiceFeedback?, practiceRetry?, ready?, beforeMain?, breakPage? }} [o.pages]
 * @returns {Promise<{ status: 'completed'|'timed_out'|'practice_failed', engineStarted: boolean, practice: object|null,
 *   break: object|null, moving: object, main: { n: number }|null, elapsedMs: number, timeLimitMs: number|null } | { cancelled: true }>}
 */
export async function runSession(o) {
  const { cfg, arm, seed, engine, present, sequence, saveTrial, runId, isCancelled = () => false, compliance = null, gate = null,
    clock = defaultClock, pages = {}, plannedTrials, prestart = true, beforeTrial = null, restore = null } = o
  if (cfg.part_b && !(o.partB && o.partB.plan)) throw new Error('runSession: a Part B run needs o.partB.plan (partB.js buildPartBPlan)')
  const timeLimit = o.timeLimit ?? createTimeLimit({ limitMs: cfg.session.max_total_ms, now: clock })
  const practiceGate = createPracticeGate({ cfg, arm })
  const moving = createMovingCompliance({ cfg, arm })
  if (restore) {
    const rows = restore.rows || []
    practiceGate.restore(rows)
    moving.restore(rows)
    if (compliance && compliance.restore) compliance.restore(rows)
    if (restore.elapsedMs !== null && restore.elapsedMs !== undefined) timeLimit.resumeFrom(restore.elapsedMs)
  }
  const practiceDone = !!restore && !!restore.practiceCompleted
  let engineStarted = false, main = null, brk = null, partBOut = null
  const finish = status => ({
    status, engineStarted, main, break: brk, moving: moving.summary(),
    practice: cfg.practice.enabled ? practiceGate.summary() : null,
    elapsedMs: timeLimit.elapsed(), timeLimitMs: timeLimit.limitMs ?? null,
    ...(cfg.part_b ? { partB: partBOut } : {}),
  })
  if (cfg.practice.enabled && !practiceDone) {
    if (pages.practiceIntro) await pages.practiceIntro()
    if (isCancelled()) return cancelled
    const pr = await runPractice({ cfg, arm, present, sequence, saveTrial, runId, isCancelled, compliance, gate, timeLimit, practiceGate, beforeTrial,
      afterEach: pages.practiceFeedback || null, retryPage: pages.practiceRetry || null })
    if (pr.cancelled) return cancelled
    if (pr.status !== 'completed') return finish(pr.status)
    if (pages.ready) await pages.ready()
    if (isCancelled()) return cancelled
  }
  if (timeUp(timeLimit)) return finish('timed_out')
  if (pages.beforeMain) await pages.beforeMain()
  engineStarted = true
  const breakAt = cfg.session.break_at_half ? breakAfterMain(plannedTrials) : null
  const restoring = !!restore && practiceDone
  const m = await runEngineTrials({ engine, cfg, seed, present, sequence, saveTrial, runId, isCancelled, prestart, compliance, gate,
    breakAt, breakPage: pages.breakPage || null, moving, timeLimit, clock, beforeTrial,
    start: !restoring ? null : restore.engineStart || (() => engine.call({ type: 'restore', cfg: cfg.engine, seed, trials: restore.engineTrials,
      expect: { engine_version: restore.tip.engine_version, config_hash: restore.tip.config_hash },
      ...(cfg.part_b ? { part_b: { items: o.partB.plan.items } } : {}) })),
    lostFirst: restoring && !!restore.lostTrial, n0: restoring ? restore.mainShown || 0 : 0,
    breakTaken: restoring && restore.breakTaken ? restore.breakFacts || true : null })
  if (m.cancelled) return cancelled
  main = { n: m.n }
  brk = m.break
  if (m.stopped) return finish(m.stopped)
  const resumeB = restoring && cfg.part_b && restore.partB ? restore.partB : null
  // Part A's repeats (none are owed once Part B has started: they always come before it)
  if (!(resumeB && resumeB.started)) {
    const reps = await runRepeats({ cfg, present, sequence, saveTrial, runId, isCancelled, compliance, gate, timeLimit, beforeTrial })
    if (reps.cancelled) return cancelled
    if (reps.stopped) return finish(reps.stopped)
  }
  if (!cfg.part_b) return finish('completed')
  // Part A's readout: from the answer that ended Part A (this run, or the saved row on a resume)
  let partAReadout = m.partAReadout ?? (resumeB ? resumeB.partAReadout : null) ?? null
  if (!partAReadout && !(resumeB && resumeB.started)) partAReadout = (await engine.call({ type: 'readout' })).readout
  partBOut = { partAReadout, intro: resumeB ? resumeB.intro ?? null : null, completed: false, n: 0 }
  const b = await runPartB({ cfg, engine, present, sequence, saveTrial, runId, isCancelled, compliance, gate, timeLimit, beforeTrial, moving, clock,
    pages, plan: o.partB.plan, resumeB, onIntro: intro => { partBOut.intro = intro } })
  if (b.cancelled) return cancelled
  partBOut = { ...partBOut, intro: b.intro ?? partBOut.intro, completed: b.completed, n: b.n }
  if (b.stopped) return finish(b.stopped)
  return finish('completed')
}

// A page that may be shown (a simulated run shows none) and its facts.
async function pageFacts(show, clock, extra = {}) {
  const t0 = clock(), startedAt = new Date().toISOString()
  if (show) await show()
  return { ...extra, shown: !!show, started_at: startedAt, ended_at: new Date().toISOString(), duration_ms: clock() - t0 }
}

/**
 * Part B: the page between the parts, the practice rating trials, then the blocks (see the header).
 * @returns {Promise<{ n: number, stopped: null|'timed_out'|'interruption_cap', completed: boolean, intro: object|null } | { cancelled: true }>}
 */
export async function runPartB(o) {
  const saves = []
  try {
    return await partBTrials(o, saves)
  } catch (err) {
    await Promise.allSettled(saves)
    throw err
  }
}

async function partBTrials({ cfg, engine, present, sequence, saveTrial, runId, isCancelled = () => false, compliance = null, gate = null, timeLimit = null,
  beforeTrial = null, moving = null, clock = defaultClock, pages = {}, plan, resumeB = null, onIntro = null }, saves) {
  const items = plan.items
  const started = !!(resumeB && resumeB.started)
  let nDone = started ? resumeB.nItemsDone : 0
  let n = 0, stopped = null, intro = started ? resumeB.intro ?? null : null
  let pending = {}            // facts for the next Part B row saved (the page between the parts, a block's line)
  const takePending = () => { const p = pending; pending = {}; return p }
  const cancelledAfterSaves = async () => { await Promise.allSettled(saves); return cancelled }
  const out = () => ({ n, stopped, completed: !stopped && nDone >= items.length, intro })
  const specFor = it => engine.call({ type: 'part_b_trial', item: engineItem(it) }).then(r => ({ ...r.trial, part_b: partBTag(it) }))
  const respondAndSave = (spec, engineResponse, makeRow) => {
    const replyP = engine.call({ type: 'respond', trial_index: spec.trial_index, response: engineResponse })
    const saved = replyP.then(reply => saveTrial(makeRow(reply)), async err => { await saveTrial(makeRow(null)); throw err })
    saved.catch(() => {})
    saves.push(saved)
    return replyP
  }

  if (!started) {
    intro = await pageFacts(pages.partBIntro || null, clock)
    if (onIntro) onIntro(intro)
    pending = { partBIntro: intro }
    if (isCancelled()) return cancelled
    for (const p of plan.practice) {
      if (isCancelled()) return cancelled
      if (timeUp(timeLimit)) { stopped = 'timed_out'; return out() }
      const reminder = await before(compliance)
      if (isCancelled()) return cancelled
      if (timeUp(timeLimit)) { stopped = 'timed_out'; return out() }
      const spec = { ...p.spec, part_b: { practice: true, order: p.order } }
      const { shown, fullscreenReturn } = await showTrial({ gate, present, req: { phase: 'practice', spec, reminder: reminder.line, rating: { order: p.order } }, isCancelled, timeLimit, beforeTrial })
      if (shown.cancelled) return cancelled
      const comp = after(compliance, shown)
      const seq = sequence.nextSeq()
      await saveTrial(makeTrialRecord({ runId, seq, phase: 'practice', spec, pres: shown.pres, answer: shown.answer,
        interrupted: shown.interrupted, focusEvents: shown.focusEvents, keys: shown.keys, tStartMs: shown.tStartMs,
        wallclockStart: shown.wallclockStart, compliance: comp, reminder, fullscreenReturn, ...shownFacts(shown),
        part: 'B', rating: shown.rating || null, ...takePending() }))
    }
  }

  let lost = started && nDone < items.length
  for (const blk of plan.blocks) {
    const last = blk.first_item + blk.n - 1          // the block's last item number
    if (nDone >= last) continue
    if (isCancelled()) return cancelledAfterSaves()
    if (timeUp(timeLimit)) { stopped = 'timed_out'; break }
    const bi = await pageFacts(pages.blockIntro ? () => pages.blockIntro(blk) : null, clock, { block: blk.block, order: blk.order, resumed: nDone >= blk.first_item })
    pending = { ...pending, blockIntro: bi }
    if (isCancelled()) return cancelledAfterSaves()
    while (nDone < last) {
      const it = items[nDone]
      if (lost) {
        // resume: the item on screen (or about to be) when the page closed: unanswered for the engine, repeated once
        lost = false
        const spec = await specFor(it)
        const decision = sequence.mainAnswered({ spec, response: null, interrupted: true })
        const seq = sequence.nextSeq()
        nDone += 1; n += 1
        const comp = compliance && compliance.notAssessed ? compliance.notAssessed('lost_on_reload') : null
        const mv = moving ? moving.add(comp) : null
        const facts = takePending()
        await respondAndSave(spec, decision.engineResponse, r => makeTrialRecord({ runId, seq, phase: 'main', spec, pres: { planned_boundaries_ms: null, t_end: null },
          answer: { response: null, key: null, rtMs: null, questionOnsetMs: null }, interrupted: true, interruptionReasons: ['page_closed'],
          focusEvents: [], keys: null, engineResponse: decision.engineResponse, reply: r, repeatQueued: decision.repeatQueued,
          compliance: comp, moving: mv, lostOnReload: true, part: 'B', rating: null, ...facts }))
        if (decision.capped) { stopped = 'interruption_cap'; break }
        continue
      }
      if (isCancelled()) return cancelledAfterSaves()
      if (timeUp(timeLimit)) { stopped = 'timed_out'; break }
      const reminder = await before(compliance)
      if (isCancelled()) return cancelledAfterSaves()
      if (timeUp(timeLimit)) { stopped = 'timed_out'; break }
      // the level is planned now, from the posterior after every earlier answer; the circle starts meanwhile
      let specP = null
      const req = { phase: 'main', get specPromise() { if (!specP) specP = specFor(it); return specP }, reminder: reminder.line, rating: { order: it.order } }
      const { shown, fullscreenReturn } = await showTrial({ gate, present, req, isCancelled, timeLimit, beforeTrial })
      if (shown.cancelled) return cancelledAfterSaves()
      if (shown.no_trial) throw new Error('Part B: the engine offered no trial for item ' + it.item)
      const spec = shown.pres.spec
      const comp = after(compliance, shown)
      const mv = moving ? moving.add(comp) : null
      const decision = sequence.mainAnswered({ spec, response: shown.answer.response, interrupted: shown.interrupted })
      const seq = sequence.nextSeq()
      nDone += 1; n += 1
      const facts = takePending()
      const replyP = respondAndSave(spec, decision.engineResponse, reply => makeTrialRecord({ runId, seq, phase: 'main', spec, pres: shown.pres,
        answer: shown.answer, interrupted: shown.interrupted, focusEvents: shown.focusEvents, keys: shown.keys,
        engineResponse: decision.engineResponse, reply, repeatQueued: decision.repeatQueued, tStartMs: shown.tStartMs,
        wallclockStart: shown.wallclockStart, compliance: comp, reminder, fullscreenReturn, ...shownFacts(shown),
        moving: mv, part: 'B', rating: shown.rating || null, ...facts }))
      if (decision.capped) { await replyP.catch(() => {}); stopped = 'interruption_cap'; break }
      await replyP   // the next trial's level comes from the posterior after this answer (the worker answers in order)
    }
    if (stopped) break
    // the block's repeats (and, on a resume, any still owed), in their own rating order
    const reps = await runRepeats({ cfg, present, sequence, saveTrial, runId, isCancelled, compliance, gate, timeLimit, beforeTrial, firstRowFacts: Object.keys(pending).length ? takePending() : null })
    if (reps.cancelled) return cancelledAfterSaves()
    if (reps.stopped) { stopped = reps.stopped; break }
  }
  if (!stopped && sequence.pendingRepeats > 0) {
    // a resume after the last item: the repeats still owed
    const reps = await runRepeats({ cfg, present, sequence, saveTrial, runId, isCancelled, compliance, gate, timeLimit, beforeTrial })
    if (reps.cancelled) return cancelledAfterSaves()
    if (reps.stopped) stopped = reps.stopped
  }
  await Promise.all(saves)
  return out()
}
