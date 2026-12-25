// ── BCAT scanner pilot: showing a trial in the browser ─────────────────────
//
// The circle, its frame loop and the key log are the live task's own (trialLoop.js, keyLog.js). Two things are new,
// and are why this file exists instead of a call to the live task's presenter:
//   delayed question   in the scanner-style runs the question waits until a fixed time after the pace could have
//                      changed (questionAfterChangeMs), with the circle still. Leaving the page during that wait
//                      interrupts the trial, as leaving it during the circle does.
//   confidence         a second question, 1 to 4, after the answer.
// The rest follows the live presenter's rules: the keys-up gate, no answer accepted from before its question was
// painted, auto-repeats ignored, a blur lets go of every key.

import { createKeyTracker, createKeyLog, parseKeyLog, scoreHolds } from '../BcatThreshold/keyLog.js'
import { halfPulses } from '../BcatThreshold/pacerClock.js'
import { presentCircle } from '../BcatThreshold/trialLoop.js'
import { mustWaitForRelease } from '../BcatThreshold/keysGate.js'
import { interruptionReasons } from '../BcatThreshold/sequence.js'

const TASK_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '])

/** When the question is due (trial clock, ms): the fixed delay after the change point, never before the circle ends. */
export function questionDueMs({ timeline, changeIndex, delayMs }) {
  if (delayMs === null || delayMs === undefined) return timeline.totalMs
  return Math.max(timeline.pulses[changeIndex].startMs + delayMs, timeline.totalMs)
}

/**
 * @param {object} o
 * @param {object} o.cfg
 * @param {() => { circle, question, confidence, cue }} o.els
 * @param {(cue: { kind: string, arm: string } | null) => void} o.setCue
 * @param {() => boolean} o.isCancelled
 * @param {() => number} o.framePeriodMs
 * @param {number} o.runStart
 * @param {object} [o.fullscreen]
 * @param {(ui: object) => void} [o.onUi]   preview only
 */
export function createPilotPresenter(o) {
  const { cfg, els, setCue, isCancelled, runStart, onUi = () => {} } = o
  const raf = o.raf || (cb => requestAnimationFrame(cb))
  const now = o.now || (() => performance.now())
  const win = () => o.win || globalThis.window
  const doc = () => o.doc || globalThis.document
  const timeOrigin = o.timeOrigin ?? (typeof performance !== 'undefined' ? performance.timeOrigin : null)
  const tracker = createKeyTracker()
  const answerOf = Object.fromEntries(Object.entries(cfg.keys.answers).map(([resp, key]) => [key, resp]))
  const confKeys = cfg.pilot.confidence_keys
  let focused = true, log = null, t0 = null, focus = null, onKey = null, onRelease = null, onGateExit = null, onScreen = false, unsubscribe = null
  const rel = ts => (t0 === null ? null : ts - t0)
  const showCue = c => { setCue(c); const el = els().cue; if (el) el.style.visibility = c ? 'visible' : 'hidden' }

  const letGo = ts => { if (log) log.blur({ t: rel(ts), tHandler: rel(now()), tracker }); else tracker.releaseAll(); if (onRelease) onRelease() }
  const handlers = {
    keydown(ev) {
      if (onScreen && TASK_KEYS.has(ev.key)) ev.preventDefault()
      focused = true
      const kind = tracker.keydown(ev)
      if (log) log.keydown({ key: ev.key, code: ev.code, t: rel(ev.timeStamp), repeat: ev.repeat, tHandler: rel(now()), resumed: kind === 'resumed' })
      if (onKey && !ev.repeat) onKey(ev)
    },
    keyup(ev) {
      tracker.keyup(ev)
      if (log) log.keyup({ key: ev.key, code: ev.code, t: rel(ev.timeStamp), tHandler: rel(now()) })
      if (onRelease) onRelease()
    },
    blur(ev) { focused = false; letGo(ev.timeStamp); if (focus) focus.push({ type: 'blur', t: rel(now()) }) },
    focus() { focused = true; if (focus) focus.push({ type: 'focus', t: rel(now()) }) },
    visibilitychange() {
      const hidden = doc().visibilityState === 'hidden'
      if (hidden) letGo(now())
      if (focus) focus.push({ type: hidden ? 'hidden' : 'visible', t: rel(now()) })
    },
  }
  const onFullscreen = type => { if (focus) focus.push({ type, t: rel(now()) }); if (type === 'fullscreen_exit' && onGateExit) onGateExit() }

  // Shows an element in a frame and resolves with the first accepted key press after it.
  const ask = (el, accept) => new Promise(resolve => {
    raf(ts => {
      el.style.visibility = 'visible'
      let early = 0
      onKey = ev => {
        const value = accept(ev)
        if (value === undefined) return
        if (ev.timeStamp < ts) { early += 1; return }
        onKey = null
        el.style.visibility = 'hidden'
        resolve({ value, key: ev.key, onset: ts, rtMs: ev.timeStamp - ts, early })
      }
    })
  })

  async function present({ phase, arm, spec, reminder = false, questionAfterChangeMs = null, confidence = false }) {
    const { circle, question } = els()
    if (isCancelled()) return { cancelled: true }
    if (mustWaitForRelease(arm, tracker.held(), cfg.keys)) {
      showCue({ kind: 'release', arm })
      onUi({ what: 'gate', phase })
      await new Promise(resolve => {
        const done = () => { onRelease = null; onGateExit = null; resolve() }
        onRelease = () => { if (!mustWaitForRelease(arm, tracker.held(), cfg.keys)) done() }
        onGateExit = done
      })
      if (isCancelled()) return { cancelled: true }
    }
    if (o.fullscreen?.needsReturn?.()) { showCue(null); return { fullscreen_lost: true } }
    const movingCue = phase === 'practice' ? { kind: 'practice', arm } : null
    showCue(reminder ? { kind: 'compliance', arm } : movingCue)
    question.style.visibility = 'hidden'
    onScreen = true
    const maxScale = cfg.display.circle_max_size
    let ended = null, hiddenAtStart = false, unfocusedAtStart = false, moving = false, wallclockStart = null, fullscreenAtOnset = null
    const rec = await presentCircle({
      cfg, spec, framePeriodMs: o.framePeriodMs(), isCancelled, raf, now,
      render: (s, state) => {
        circle.style.transform = `scale(${(s / maxScale).toFixed(5)})`
        if (!moving && state && state.segment !== 'fixation') { moving = true; if (reminder) showCue(movingCue) }
      },
      onStart: ts => {
        t0 = ts; focus = []
        hiddenAtStart = doc().visibilityState === 'hidden'
        unfocusedAtStart = !focused
        wallclockStart = new Date(Number.isFinite(timeOrigin) ? timeOrigin + ts : Date.now()).toISOString()
        fullscreenAtOnset = o.fullscreen ? o.fullscreen.isActive() : null
        log = createKeyLog(cfg.keys)
        log.begin(0, tracker.held())
        onUi({ what: 'circle', phase, arm, t0, cell: spec.cell, durs: spec.pulse_durations_s })
      },
      onEnd: ts => { ended = log.end(ts - t0, tracker.held()); log = null },
    })
    const stop = r => { log = null; focus = null; onKey = null; onScreen = false; return r }
    if (rec.cancelled) return stop(rec)
    showCue(null)
    // the wait: the circle is still, and nothing on screen says how long it lasts
    const due = questionDueMs({ timeline: rec.timeline, changeIndex: spec.change_index, delayMs: questionAfterChangeMs })
    const half = (Number(o.framePeriodMs()) || 1000 / 60) / 2
    if (due > rec.t_end + half) {
      onUi({ what: 'wait', phase })
      await new Promise(resolve => { const f = ts => (isCancelled() || ts - t0 >= due - half * 3 ? resolve() : raf(f)); raf(f) })
      if (isCancelled()) return stop({ cancelled: true })
    }
    onUi({ what: 'question', phase, cell: spec.cell })
    const a = await ask(question, ev => answerOf[ev.key])
    if (isCancelled()) return stop({ cancelled: true })
    let c = null
    if (confidence) {
      onUi({ what: 'confidence', phase })
      c = await ask(els().confidence, ev => (confKeys.includes(ev.key) ? Number(ev.key) : undefined))
      if (isCancelled()) return stop({ cancelled: true })
    }
    const focusEvents = focus
    const questionOnsetMs = a.onset - t0
    const reasons = interruptionReasons(focusEvents, { startMs: 0, endMs: questionOnsetMs, hiddenAtStart, unfocusedAtStart })
    let summary = null
    try { summary = scoreHolds(parseKeyLog(ended.events, { endMs: rec.t_end }), halfPulses(rec.timeline)).summary } catch { /* nothing to score */ }
    onUi({ what: 'between', phase })
    return stop({
      pres: rec,
      answer: { response: a.value, key: a.key, rtMs: a.rtMs, questionOnsetMs, early: a.early },
      confidence: c ? { value: c.value, rtMs: c.rtMs, onsetMs: c.onset - t0 } : null,
      interrupted: reasons.length > 0, interruptionReasons: reasons, focusEvents, fullscreenAtOnset,
      keys: { events: ended.events, repeats: ended.repeats, blurs: ended.blurs, summary },
      tStartMs: rec.t0 - runStart, wallclockStart,
    })
  }

  return {
    present,
    attach() {
      const w = win(), d = doc()
      focused = typeof d.hasFocus === 'function' ? !!d.hasFocus() : true
      w.addEventListener('keydown', handlers.keydown, true)
      w.addEventListener('keyup', handlers.keyup, true)
      w.addEventListener('blur', handlers.blur)
      w.addEventListener('focus', handlers.focus)
      d.addEventListener('visibilitychange', handlers.visibilitychange)
      if (o.fullscreen && !unsubscribe) unsubscribe = o.fullscreen.subscribe(onFullscreen)
    },
    detach() {
      const w = win(), d = doc()
      w.removeEventListener('keydown', handlers.keydown, true)
      w.removeEventListener('keyup', handlers.keyup, true)
      w.removeEventListener('blur', handlers.blur)
      w.removeEventListener('focus', handlers.focus)
      d.removeEventListener('visibilitychange', handlers.visibilitychange)
      if (unsubscribe) { unsubscribe(); unsubscribe = null }
      onKey = null; onRelease = null; onGateExit = null; log = null; focus = null
    },
  }
}
