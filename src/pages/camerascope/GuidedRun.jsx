import { useEffect, useRef, useState } from 'react'
import Button from '../../components/ui/Button'
import Chip from '../../components/ui/Chip'
import PacerLine from './PacerLine'
import { GET_READY_S, blockFor, pacerAt } from '../../games/shared/breath/cameraScopeSession.js'
import { tone, speak } from './sounds.js'

// The timed part of Camera Scope: one step after another, with spoken prompts
// and tones so nobody has to watch the screen. Live traces are not shown here,
// because seeing your own breathing changes it.
//
//   onBlock(block)            a finished step
//   onStep(block | null)      the step that is running now (null while getting ready)
//   onEvent(kind, fields, t)  prompts, on the performance.now() clock
//   onDone(completed, ranOut) after the last step, or after Finish early; ranOut = nobody
//                             touched the screen, so they may be out of the room

const MIN_KEEP_S = 20           // a step stopped sooner than this is dropped

//   steps, seed               what to run; the seed makes the changing pace
//   video                     true while grey frames are being kept (local build only)
export default function GuidedRun({ steps, seed, video, audio, voice, health, onBlock, onStep, onEvent, onDone, endRef }) {
  const [index, setIndex] = useState(0)
  const [view, setView] = useState({ stage: 'ready', left: GET_READY_S, prompt: null, size: 0, phase: null })
  const cb = useRef({ onBlock, onStep, onEvent, onDone })
  useEffect(() => { cb.current = { onBlock, onStep, onEvent, onDone } })
  const actRef = useRef({ skip: () => {}, finish: () => {} })
  const step = steps[index]
  const [line, setLine] = useState(null)                   // { cues, startsAt } for a step with a line to follow

  useEffect(() => {
    const s = steps[index]
    const readyMs = (s.ready ?? GET_READY_S) * 1000
    const t0 = performance.now() + readyMs
    const t1 = t0 + s.seconds * 1000
    const block = blockFor(s, t0, t1, { seed })
    setLine(s.pace ? { cues: block.cues, startsAt: t0 } : null)
    const prompts = [
      ...(s.holds || []).flatMap(([a, b]) => [{ t: t0 + a * 1000, text: 'Hold your breath', kind: 'hold' }, { t: t0 + b * 1000, text: 'Breathe normally', kind: 'release' }]),
      ...(s.cues || []).map(([a, text]) => ({ t: t0 + a * 1000, text, kind: 'cue' })),
    ].sort((p, q) => p.t - q.t)
    let begun = false, over = false, next = 0, text = null, lastPhase = null
    speak(voice, index === 0 ? `First. ${s.say}` : s.say)
    cb.current.onStep(null)

    const end = (t, last, ranOut = false) => {
      if (over) return
      over = true
      clearInterval(id)
      const seconds = (t - t0) / 1000
      if (begun && seconds >= MIN_KEEP_S) cb.current.onBlock(t >= t1 ? block : blockFor(s, t0, t, { seed }))
      cb.current.onEvent('step_end', { step: s.id }, t)
      if (last || index === steps.length - 1) {
        cb.current.onDone(!last, ranOut)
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
      if (now >= t1) { end(t1, false, true); return }
      const v = { stage: begun ? 'go' : 'ready', left: Math.ceil(((begun ? t1 : t0) - now) / 1000), prompt: text, size: 0, phase: null }
      if (block.pacer && begun) {
        const p = pacerAt(block.cues, now), at = `${p.cue}${p.phase}`
        v.size = p.size; v.phase = p.phase
        if (at !== lastPhase) { lastPhase = at; if (!s.quiet && (p.phase === 'in' || p.phase === 'out')) tone(audio, p.phase === 'in' ? 523 : 392) }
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
  }, [index, steps, seed, audio, voice, endRef])

  const go = view.stage === 'go'
  return (
    <div style={S.overlay} role="dialog" aria-label="Guided self-test">
      <div style={S.top}>
        <span style={S.count}>Step {index + 1} of {steps.length}</span>
        <span style={S.chips}>
          {video && <Chip tone="error">Recording video</Chip>}
          <Chip tone={health.camera ? 'success' : 'error'}>{health.camera ? 'Camera on' : health.turned ? 'Turn the phone back' : 'Camera lost'}</Chip>
          {health.tag != null && <Chip tone={health.tag ? 'success' : 'warning'}>{health.tag ? 'Tag heard' : 'Tag quiet'}</Chip>}
        </span>
      </div>
      <div style={S.middle}>
        <div style={S.stage}>{go ? 'Now' : 'Next'}</div>
        <h2 style={S.title}>{step.title}</h2>
        {step.note && <p style={S.note}>{step.note}</p>}
        {step.text && <p style={S.reading}>{step.text}</p>}
        {step.pace && line && <PacerLine cues={line.cues} startsAt={line.startsAt} />}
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
