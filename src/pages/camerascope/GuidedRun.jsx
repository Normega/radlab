import { useEffect, useRef, useState } from 'react'
import Button from '../../components/ui/Button'
import Chip from '../../components/ui/Chip'
import { STEPS, GET_READY_S, blockFor } from '../../games/shared/breath/cameraScopeSession.js'

// The timed part of Camera Scope: one step after another, with spoken prompts
// and tones so nobody has to watch the screen. Live traces are not shown here,
// because seeing your own breathing changes it.
//
//   onBlock(block)            a finished step
//   onStep(block | null)      the step that is running now (null while getting ready)
//   onEvent(kind, fields, t)  prompts, on the performance.now() clock
//   onDone(completed)         after the last step, or after Finish early

const MIN_KEEP_S = 20           // a step stopped sooner than this is dropped

export default function GuidedRun({ audio, voice, health, onBlock, onStep, onEvent, onDone, endRef }) {
  const [index, setIndex] = useState(0)
  const [view, setView] = useState({ stage: 'ready', left: GET_READY_S, prompt: null, size: 0, phase: null })
  const cb = useRef({ onBlock, onStep, onEvent, onDone })
  useEffect(() => { cb.current = { onBlock, onStep, onEvent, onDone } })
  const actRef = useRef({ skip: () => {}, finish: () => {} })
  const step = STEPS[index]

  useEffect(() => {
    const s = STEPS[index]
    const readyMs = (s.ready ?? GET_READY_S) * 1000
    const t0 = performance.now() + readyMs
    const t1 = t0 + s.seconds * 1000
    const block = blockFor(s, t0)
    const prompts = [
      ...(s.holds || []).flatMap(([a, b]) => [{ t: t0 + a * 1000, text: 'Hold your breath', kind: 'hold' }, { t: t0 + b * 1000, text: 'Breathe normally', kind: 'release' }]),
      ...(s.cues || []).map(([a, text]) => ({ t: t0 + a * 1000, text, kind: 'cue' })),
    ]
    let begun = false, over = false, next = 0, text = null, lastPhase = null
    speak(voice, index === 0 ? `First. ${s.say}` : s.say)
    cb.current.onStep(null)

    const end = (t, last) => {
      if (over) return
      over = true
      clearInterval(id)
      const seconds = (t - t0) / 1000
      if (begun && seconds >= MIN_KEEP_S) cb.current.onBlock(t >= t1 ? block : blockFor(s, t0, t))
      cb.current.onEvent('step_end', { step: s.id }, t)
      if (last || index === STEPS.length - 1) {
        for (let i = 0; i < 4; i++) setTimeout(() => tone(audio, 784, 0.5, 0.6), i * 900)     // heard from outside the room
        setTimeout(() => speak(voice, 'Finished. You can come back.'), 3800)
        cb.current.onDone(!last)
      } else setIndex(index + 1)
    }
    const tick = () => {
      if (over) return
      const now = performance.now()
      if (!begun && now >= t0) {
        begun = true
        tone(audio, 523)
        cb.current.onStep(block)
        cb.current.onEvent('step_start', { step: s.id }, t0)
      }
      while (next < prompts.length && now >= prompts[next].t) {
        const p = prompts[next++]
        text = p.text
        tone(audio, p.kind === 'release' ? 523 : 392); speak(voice, p.text)
        cb.current.onEvent(p.kind, { step: s.id, text: p.text }, p.t)
      }
      if (now >= t1) { end(t1, false); return }
      const v = { stage: begun ? 'go' : 'ready', left: Math.ceil(((begun ? t1 : t0) - now) / 1000), prompt: text, size: 0, phase: null }
      if (block.pacer && begun) {
        const i = Math.min(block.pacer.v.length - 1, Math.floor((now - t0) / 100))
        v.size = block.pacer.v[i]
        v.phase = (now - t0) % (60000 / s.bpm) < 0.4 * 60000 / s.bpm ? 'in' : 'out'
        if (v.phase !== lastPhase) { lastPhase = v.phase; tone(audio, v.phase === 'in' ? 523 : 392) }
      }
      setView(v)
    }
    const id = setInterval(tick, 50)
    actRef.current = {
      skip: () => end(performance.now(), false),
      finish: () => end(performance.now(), true),
    }
    endRef.current = actRef.current.finish
    return () => { over = true; clearInterval(id) }
  }, [index, audio, voice, endRef])

  const go = view.stage === 'go'
  return (
    <div style={S.overlay} role="dialog" aria-label="Guided self-test">
      <div style={S.top}>
        <span style={S.count}>Step {index + 1} of {STEPS.length}</span>
        <span style={S.chips}>
          <Chip tone={health.camera ? 'success' : 'error'}>{health.camera ? 'Camera on' : health.turned ? 'Turn the phone back' : 'Camera lost'}</Chip>
          {health.tag != null && <Chip tone={health.tag ? 'success' : 'warning'}>{health.tag ? 'Tag heard' : 'Tag quiet'}</Chip>}
        </span>
      </div>
      <div style={S.middle}>
        <div style={S.stage}>{go ? 'Now' : 'Next'}</div>
        <h2 style={S.title}>{step.title}</h2>
        {step.note && <p style={S.note}>{step.note}</p>}
        {step.text && <p style={S.reading}>{step.text}</p>}
        {step.bpm && (
          <div style={S.circleBox}>
            <div style={S.ring} />
            <div style={{ ...S.circle, transform: `scale(${0.3 + 0.7 * view.size})` }} />
            <span style={S.circleText}>{!go ? 'Get ready' : view.phase === 'in' ? 'Breathe in' : 'Breathe out'}</span>
          </div>
        )}
        <div style={S.prompt} aria-live="assertive">{go ? view.prompt : ''}</div>
        <div style={S.clock}>{go ? clock(view.left) : `Starts in ${Math.max(0, view.left)}`}</div>
      </div>
      <div style={S.actions}>
        <Button variant="secondary" onClick={() => actRef.current.skip()}>Skip step</Button>
        <Button variant="danger" onClick={() => { if (window.confirm('End the test now? Finished steps are kept.')) actRef.current.finish() }}>Finish early</Button>
      </div>
    </div>
  )
}

const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`

function tone(ctx, freq, gainTo = 0.25, seconds = 0.25) {
  if (!ctx) return
  try {
    if (ctx.state !== 'running') ctx.resume?.()              // a call or a notification can suspend it
    const osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(gainTo, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
    osc.connect(gain); gain.connect(ctx.destination)
    osc.start(); osc.stop(t + seconds + 0.01)
  } catch { /* no sound is fine */ }
}

let speakId = 0
function speak(on, text) {
  if (!on || typeof window === 'undefined' || !window.speechSynthesis) return
  try {
    const synth = window.speechSynthesis, u = new SpeechSynthesisUtterance(text)
    u.lang = navigator.language?.startsWith('en') ? navigator.language : 'en-US'      // Android can stay silent without one
    clearTimeout(speakId)
    // Chrome can drop a prompt that is queued in the same moment as a cancel.
    if (synth.speaking || synth.pending) { synth.cancel(); speakId = setTimeout(() => synth.speak(u), 120) } else synth.speak(u)
  } catch { /* the words are on screen too */ }
}

const SANS = '"DM Sans", system-ui, sans-serif', SERIF = '"DM Serif Display", Georgia, serif'
const S = {
  overlay: { position: 'fixed', inset: 0, zIndex: 30, background: 'var(--bg)', display: 'flex', flexDirection: 'column', padding: 16, gap: 16, fontFamily: SANS, overflowY: 'auto', overscrollBehavior: 'contain' },
  top: { display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start', minHeight: 120, paddingRight: 104 },
  count: { fontSize: 16, fontWeight: 600, color: 'var(--tx2)' },
  chips: { display: 'flex', gap: 8, flexWrap: 'wrap' },
  middle: { flex: '1 1 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, textAlign: 'center' },
  stage: { fontSize: 16, fontWeight: 600, color: 'var(--pkd)' },
  title: { fontFamily: SERIF, fontWeight: 400, fontSize: 36, lineHeight: 1.2, margin: 0, color: 'var(--tx)', maxWidth: 560 },
  note: { fontSize: 16, lineHeight: 1.5, color: 'var(--tx2)', margin: 0, maxWidth: 480 },
  reading: { fontSize: 20, lineHeight: 1.6, color: 'var(--tx)', margin: 0, maxWidth: 560, textAlign: 'left' },
  circleBox: { position: 'relative', width: 240, height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', inset: 0, borderRadius: '50%', border: '2px dashed var(--bds)' },
  circle: { position: 'absolute', inset: 0, borderRadius: '50%', background: 'var(--pkb)', border: '2px solid var(--pk)', boxSizing: 'border-box' },
  circleText: { position: 'relative', fontSize: 20, fontWeight: 600, color: 'var(--tx)' },
  prompt: { fontFamily: SERIF, fontSize: 36, lineHeight: 1.2, minHeight: 48, color: 'var(--pkd)' },
  clock: { fontSize: 20, fontWeight: 600, color: 'var(--tx2)', fontVariantNumeric: 'tabular-nums' },
  actions: { display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' },
}
