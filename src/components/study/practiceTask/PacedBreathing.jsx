import { useEffect, useRef, useState } from 'react'
import useBreathVoice from '../useBreathVoice'
import { createAwayTracker } from './awayTracker'
import { BREATH_DEFAULTS, breathAt } from './breathTiming'
import { holdSummary } from './breathHold'
import { holdPracticeConfig, holdPracticeOutcome, holdPracticePlan } from './holdPractice'
import { useScrollToTopOn } from '../../../lib/scrollToTop'

// The breathing arm of PracticeTaskStep: Sandy's paced slow breathing, about
// 4 minutes at 6 breaths a minute (4 s in, 6 s out), following a circle that
// grows and shrinks. Wording and timing are her prototype's
// (relaxation_step_prototype.html, Study 4 Design folder); the circle moves in
// the natural breath shape unless the step's config sets shape 'symmetric'
// (breathTiming.js).
//
// Time counts only while the page is visible, so a participant who switches away
// comes back to the practice where they left it, and the time away is recorded.
//
// Voice cue. Sandy's flow allows sound and wants the practice to work without
// it. No recording exists yet. A step can name a `voice_base` folder of clips in
// the format useBreathVoice reads (manifest.json + one mp3 per key, rendered by
// scripts/tts/). The keys are `settle`, `cue_in` and `cue_out`, and each clip
// plays only if its recorded text matches the caption on screen, so the
// existing Breath Sensation clips ("Breathe in" / "and out") stay silent here.
// Without clips the practice is visual only; the prototype's placeholder note
// is shown in demos, never to participants.
//
// Adherence check (config `hold_to_inhale`, off unless a step sets it). The
// participant holds something while breathing in, and lets go while breathing
// out. What they hold depends on the device, decided once when the step opens
// and recorded as `hold.mode` (Norm, 2026-11-12):
//   'key'    a computer: hold the spacebar (Sandy, 2026-11-11). The box under
//            the circle only shows whether the key is held.
//   'touch'  a phone or tablet (primary input a finger, no hover): touch and
//            hold the box, which is a button. The spacebar also works, for a
//            tablet with a keyboard; `hold.input` records what was used.
// The step's config `hold_input` ('key' or 'touch') overrides the detection;
// the preview page uses it to show either version. Presses are timed on the
// pacer's visible clock, so they line up with the phase on screen, and are
// scored by breathHold.js. Leaving the page or the window lets go of the press.
// During the practice nothing tells the participant whether they are in time.
//
// Practice breaths (config `hold_practice_breaths`, holdPractice.js): before the
// 4 minutes, a try of two breaths with feedback, up to three times. Every try is
// saved under `hold_practice`, and `flagged` marks someone who never passed.

// A phone or tablet: the primary pointer is a finger and nothing can hover.
// A touchscreen laptop reports its trackpad or mouse, so it counts as a computer.
function detectHoldMode() {
  try {
    return window.matchMedia?.('(pointer: coarse) and (hover: none)')?.matches ? 'touch' : 'key'
  } catch {
    return 'key'
  }
}

// Both labels share one grid cell and the hidden one keeps its space, so the
// box is always the size of the longer label and never jumps while held.
function HoldLabel({ held, idle }) {
  return (
    <span className="pt-hold-labels">
      <span aria-hidden={held} className={held ? 'off' : ''}>{idle}</span>
      <span aria-hidden={!held} className={held ? '' : 'off'}>Breathing in</span>
    </span>
  )
}

const PRACTICE_FEEDBACK = {
  good:        ['That was in time.', () => 'Next is the full practice. It works the same way, and lasts about 4 minutes.'],
  none:        ['Nothing was held that time.', t => t
    ? 'Touch and hold the button as soon as the circle starts to grow. Let go when it starts to shrink.'
    : 'Press and hold the spacebar as soon as the circle starts to grow. Let go when it starts to shrink.'],
  through:     ['You held on while breathing out.', t => `Let go of the ${t ? 'button' : 'spacebar'} as soon as the circle starts to shrink.`],
  little:      ['You let go before the breath in was finished.', t => `Keep holding the ${t ? 'button' : 'spacebar'} the whole time the circle is growing.`],
  out_of_step: ['That was out of step with the circle.', t => `Hold the ${t ? 'button' : 'spacebar'} while the circle grows. Let go while it shrinks.`],
}

const CUES = {
  settle: 'Get comfortable',
  in:     'In through your nose',
  out:    'Out through your mouth',
}

export default function PacedBreathing({ config, demoMode = false, onDone }) {
  const cfg = { ...BREATH_DEFAULTS, ...config }
  // the prototype's wording; under a minute only ever happens in a short preview
  const length = cfg.breathing_seconds < 60
    ? `${cfg.breathing_seconds} seconds`
    : `${Math.round(cfg.breathing_seconds / 60 * 10) / 10} minutes`
  const plan = holdPracticePlan(cfg)

  // intro → (warmup → feedback, up to plan.tries) → practice → finished
  const [stage, setStage]   = useState('intro')
  const [tries, setTries]   = useState([])        // the practice breaths so far
  const [shownAt]           = useState(() => performance.now())
  const [cue, setCue]       = useState(CUES.settle)
  const [voiceOff, setVoiceOff] = useState(false)
  const [held, setHeld]     = useState(false)
  const pacerRef  = useRef(null)
  const progRef   = useRef(null)
  const resultRef = useRef(null)
  const togglesRef = useRef(0)
  const timesRef = useRef({})
  const clk  = useRef({ visible: 0, last: 0 })                  // the pacer's visible clock
  const hold = useRef({ down: null, list: [], input: new Set() })
  const holdOn = cfg.hold_to_inhale === true
  const [holdMode] = useState(() => ['key', 'touch'].includes(cfg.hold_input)
    ? { mode: cfg.hold_input, from: 'step' }
    : { mode: detectHoldMode(), from: 'detected' })
  const touch = holdMode.mode === 'touch'
  useScrollToTopOn(stage)

  const voice = useBreathVoice(cfg.voice_base ?? null)
  const voiceRef = useRef(voice)
  useEffect(() => { voiceRef.current = voice })

  // visible time now, between the pacer's 50 ms ticks
  const visibleNow = () => clk.current.visible + Math.min(250, performance.now() - clk.current.last)

  function press(input) {
    const h = hold.current
    if (h.down !== null || document.hidden) return
    h.down = visibleNow()
    h.input.add(input)
    setHeld(true)
  }

  function letGo(at = visibleNow()) {
    const h = hold.current
    if (h.down === null) return
    if (h.list.length < 1000) h.list.push({ down: Math.round(h.down), up: Math.round(at) })
    h.down = null
    setHeld(false)
  }

  function start() {
    voice.unlock()   // inside the tap: the only way a phone will start audio
    timesRef.current = { started: performance.now(), startedAt: new Date().toISOString() }
    setStage(plan ? 'warmup' : 'practice')
  }

  useEffect(() => {
    if (stage !== 'practice' && stage !== 'warmup') return
    const warmup = stage === 'warmup'
    const run    = warmup ? holdPracticeConfig(cfg, plan) : cfg
    hold.current = { down: null, list: [], input: new Set() }
    const away = createAwayTracker()
    const t0 = performance.now()
    const c = clk.current
    c.visible = 0; c.last = t0
    let voiceOffMs = 0, phase = '', cycles = 0, finished = false

    const say = (key, text) => voiceRef.current.play(key, text)
    say('settle', CUES.settle)

    const timer = setInterval(() => {
      // capped, so a frozen tab or a sleeping laptop can't jump the practice ahead
      const now = performance.now(), dt = Math.min(250, now - c.last)
      c.last = now
      if (document.hidden) return
      c.visible += dt
      if (voiceRef.current.offRef.current) voiceOffMs += dt

      const b = breathAt(c.visible, run)
      if (pacerRef.current) pacerRef.current.style.transform = `scale(${b.scale.toFixed(3)})`
      if (progRef.current)  progRef.current.style.width = `${(b.progress * 100).toFixed(2)}%`
      if (b.phase !== phase) {
        phase = b.phase
        if (b.phase === 'in') { cycles++; setCue(CUES.in); say('cue_in', CUES.in) }
        if (b.phase === 'out') { setCue(CUES.out); say('cue_out', CUES.out) }
      }

      if (b.done && !finished) {
        finished = true
        clearInterval(timer)
        const { hidden_ms, left_page_count } = away.stop()
        letGo(c.visible)
        // a try ends exactly on a breath, and the last tick lands a few ms after it:
        // scored to there, or the overshoot would count as the start of another breath
        const scoredTo = warmup ? run.breathing_seconds * 1000 : c.visible
        const summary = holdOn ? holdSummary(hold.current.list, cfg, scoredTo) : null
        if (warmup) {
          const outcome = holdPracticeOutcome(summary, plan)
          setTries([...tries, {
            try: tries.length + 1, outcome, passed: outcome === 'good',
            hidden_ms, left_page_count,
            input: [...hold.current.input].sort(), ...summary, events: hold.current.list,
          }])
          setCue(CUES.settle)
          setStage('feedback')
          return
        }
        const times = timesRef.current
        times.finished = performance.now()
        resultRef.current = {
          // the waits on either side of the task, for screening long gaps
          started_at:           times.startedAt,
          wait_before_start_ms: Math.round(times.started - shownAt),
          finished_at:          new Date().toISOString(),
          planned_seconds: cfg.breathing_seconds,
          inhale_ms:       cfg.inhale_ms,
          exhale_ms:       cfg.exhale_ms,
          settle_ms:       cfg.settle_ms,
          shape:           cfg.shape,
          cycles,
          duration_ms:     Math.round(performance.now() - t0),
          visible_ms:      Math.round(c.visible),
          hidden_ms,
          left_page_count,
          voice_available: !!voiceRef.current.available,
          voice_off_ms:    Math.round(voiceOffMs),
          voice_toggles:   togglesRef.current,
          hold: holdOn ? {
            mode:      holdMode.mode,
            mode_from: holdMode.from,
            input:  [...hold.current.input].sort(),
            ...summary,
            events: hold.current.list,
          } : null,
          hold_practice: plan ? {
            ...plan,
            tries_used: tries.length,
            passed:     tries.some(t => t.passed),
            flagged:    !tries.some(t => t.passed),
            attempts:   tries,
          } : null,
        }
        setStage('finished')
      }
    }, 50)

    return () => { clearInterval(timer); away.stop() }
  }, [stage]) // eslint-disable-line react-hooks/exhaustive-deps

  // The spacebar, and letting go when the page or the window loses focus
  useEffect(() => {
    if ((stage !== 'practice' && stage !== 'warmup') || !holdOn) return
    const isSpace = e => e.code === 'Space' || e.key === ' '
    const down = e => { if (!isSpace(e)) return; e.preventDefault(); if (!e.repeat) press('key') }
    const up   = e => { if (!isSpace(e)) return; e.preventDefault(); letGo() }
    const away = () => letGo()
    const vis  = () => { if (document.hidden) letGo() }
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up, true)
    window.addEventListener('blur', away)
    document.addEventListener('visibilitychange', vis)
    return () => {
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up, true)
      window.removeEventListener('blur', away)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [stage]) // eslint-disable-line react-hooks/exhaustive-deps

  function toggleVoice() {
    voice.toggle()
    togglesRef.current++
    setVoiceOff(v => !v)
  }

  if (stage === 'intro') {
    return (
      <div className="pt-card">
        <h2>Next: a breathing practice</h2>
        <p>It takes about {plan && cfg.breathing_seconds >= 60 ? `${Math.round(cfg.breathing_seconds / 60) + 1} minutes` : length}. You will breathe slowly along with a circle that grows and shrinks. Please sit comfortably. Please stay on this page during the task, and do not switch tabs. Press Start to begin the task.</p>
        {holdOn && (touch
          ? <p>While you breathe in, touch and hold the button under the circle. Let go as you breathe out.</p>
          : <p>While you breathe in, press and hold the spacebar on your keyboard. Let go as you breathe out.</p>)}
        {plan && <p>You will try it with {plan.breaths} breaths first.</p>}
        <div className="pt-actions"><button type="button" className="pt-btn" onClick={start}>Start</button></div>
      </div>
    )
  }

  if (stage === 'feedback') {
    const last = tries[tries.length - 1]
    const more = !last.passed && tries.length < plan.tries
    const [heading, advice] = PRACTICE_FEEDBACK[last.outcome]
    return (
      <div className="pt-card" aria-live="polite">
        <h3>{heading}</h3>
        <p>{advice(touch)}</p>
        {!last.passed && !more && <p>Next is the full practice, which lasts about 4 minutes. Follow the circle as well as you can.</p>}
        <div className="pt-actions">
          <button type="button" className="pt-btn" onClick={() => setStage(more ? 'warmup' : 'practice')}>
            {more ? 'Try again' : 'Start the practice'}
          </button>
        </div>
      </div>
    )
  }

  if (stage === 'finished') {
    return (
      <div className="pt-card">
        <p>The breathing practice is finished.</p>
        <div className="pt-actions">
          <button type="button" className="pt-btn" onClick={() => onDone({
            ...resultRef.current,
            wait_after_finish_ms: Math.round(performance.now() - timesRef.current.finished),
          })}>Continue</button>
        </div>
      </div>
    )
  }

  return (
    <div className="pt-card">
      {stage === 'warmup' && <p className="pt-muted">Trying it out: {plan.breaths} breaths</p>}
      <div className="pt-stage">
        <div className="pt-pacer" ref={pacerRef} />
        <div className="pt-cue" aria-live="polite">{cue}</div>
        <div className="pt-progress"><div ref={progRef} /></div>
      </div>
      {holdOn && (
        <div className="pt-hold-wrap">
          {touch ? (
            <button
              type="button"
              tabIndex={-1}
              className={`pt-hold pt-hold-touch${held ? ' on' : ''}`}
              aria-pressed={held}
              onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); press(e.pointerType || 'pointer') }}
              onPointerUp={() => letGo()}
              onPointerCancel={() => letGo()}
              onLostPointerCapture={() => letGo()}
              onContextMenu={e => e.preventDefault()}
            >
              <HoldLabel held={held} idle="Touch and hold while you breathe in" />
            </button>
          ) : (
            <div className={`pt-hold${held ? ' on' : ''}`}>
              <HoldLabel held={held} idle="Hold the spacebar while you breathe in" />
            </div>
          )}
        </div>
      )}
      <div className="pt-bar">
        <span className="pt-muted">In through your nose as the circle grows, out through your mouth as it shrinks.</span>
        <span className="pt-grow" />
        {voice.available
          ? <button type="button" className="pt-btn-quiet" onClick={toggleVoice}>Sound: {voiceOff ? 'off' : 'on'}</button>
          : demoMode && <span className="pt-muted">[Placeholder: a recorded voice cue will go here]</span>}
      </div>
    </div>
  )
}
