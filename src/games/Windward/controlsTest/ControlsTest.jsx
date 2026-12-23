// M0, the controls test: two pads against one button, on phones. Nothing here
// touches the network or a database; the run is kept in this browser only.
//   ?order=ab two pads first · ?order=ba one button first · ?quick=1 the short one

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Button from '../../../components/ui/Button'
import { RULES, createLoad } from '../core'
import { clearRun, controlFor, loadRun, newRun, patternedOf, saveRun, stepsOf, withRound } from './run'
import { BLOCKED, BREAK, END, FIT, HOW, INTRO, PREFER, SAFETY, TITLE, roundCard } from './copy'
import PlayRound from './PlayRound'
import EndScreen from './EndScreen'
import './controlsTest.css'

const today = () => {
  const d = new Date()
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}
const lines = (list) => list.map((l) => <p key={l}>{l}</p>)

export default function ControlsTest() {
  const [params] = useSearchParams()
  const [link] = useState(() => {
    const order = params.get('order')
    return {
      order: order === 'ab' || order === 'ba' ? order : Math.random() < 0.5 ? 'ab' : 'ba',
      quick: params.get('quick') === '1',
      day: today(),
    }
  })
  const [saved, setSaved] = useState(() => {
    const run = loadRun()
    return run && (run.step > 0 || run.rounds.length) ? run : null
  })
  const [run, setRun] = useState(() => newRun(link))
  // One allowance for the page load. Starting the test over does not refill it.
  const [load] = useState(() => createLoad({ patternedMs: saved ? patternedOf(saved) : 0 }))
  const [playing, setPlaying] = useState(false)
  const [cleared, setCleared] = useState(false)

  const keep = useCallback((next) => { setRun(next); saveRun(next) }, [])
  const { order, quick } = run
  const steps = useMemo(() => stepsOf({ order, quick }), [order, quick])
  const step = steps[run.step]
  const go = (to = run.step + 1, from = run) => { setPlaying(false); keep({ ...from, step: to }) }
  const answer = (name, value) => go(run.step + 1, { ...run, answers: { ...run.answers, [name]: value } })

  const onProgress = useCallback((record) => setRun((r) => {
    const next = withRound(r, { ...record, open: true })
    saveRun(next)
    return next
  }), [])
  const onDone = useCallback((record, how) => {
    setPlaying(false)
    setRun((r) => {
      const next = withRound(r, record)
      const to = how === 'over' ? r.step + 1 : stepsOf(r).length - 1
      saveRun({ ...next, step: to })
      return { ...next, step: to }
    })
  }, [])

  if (cleared) return <Screen name="cleared" title={TITLE}><p>{END.cleared}</p></Screen>

  if (step.type === 'intro') {
    const savedEnd = saved && stepsOf(saved)[saved.step].type === 'end'
    const start = () => { if (saved) clearRun(); setSaved(null); go() }
    return (
      <Screen name="intro" title={TITLE}>
        {lines([INTRO.what, INTRO.long(link.quick), INTRO.seat])}
        <div className="wct-card">{lines(SAFETY)}</div>
        <p>{INTRO.privacy}</p>
        {saved ? (
          <>
            <p>{savedEnd ? INTRO.savedEnd : INTRO.saved}</p>
            <div className="wct-actions">
              <Button onClick={() => { setRun(saved); setSaved(null) }}>{savedEnd ? INTRO.show : INTRO.carryOn}</Button>
              <Button variant="secondary" onClick={start}>{INTRO.clear}</Button>
            </div>
          </>
        ) : <div className="wct-actions"><Button onClick={start}>{INTRO.start}</Button></div>}
      </Screen>
    )
  }

  if (step.type === 'how') {
    return (
      <Screen name={`how-${step.control}`} title={HOW.title(step.control)}>
        <ol className="wct-steps">{HOW[step.control].map((l) => <li key={l}>{l}</li>)}</ol>
        {lines([HOW.turn, HOW.easy])}
        <p className="wct-note">{HOW.keys[step.control]}</p>
        <div className="wct-actions"><Button onClick={() => go()}>{HOW.next}</Button></div>
      </Screen>
    )
  }

  if (step.type === 'round') {
    const control = controlFor(run, step)
    const size = run.size ?? 'full'
    if (playing) {
      return <PlayRound key={run.step} control={control} spec={step.spec} size={size} load={load} onProgress={onProgress} onDone={onDone} />
    }
    const blocked = load.blocks(step.spec)
    if (blocked) {
      return (
        <Screen name="blocked" title={BLOCKED.title}>
          <p>{BLOCKED.line}</p>
          <div className="wct-actions"><Button onClick={() => go(steps.length - 1)}>{BLOCKED.next}</Button></div>
        </Screen>
      )
    }
    return (
      <RoundCard key={run.step} {...roundCard(step.spec, size)} control={control} rest={run.rounds.length > 0}
        onStart={() => setPlaying(true)} />
    )
  }

  if (step.type === 'fit') {
    return (
      <Question key={step.control} title={FIT.title(step.control)} next={FIT.next}
        options={[...FIT.labels.map((l, i) => [i + 1, l]), ['skip', FIT.skip]]} onAnswer={(v) => answer(step.control, v)} />
    )
  }
  if (step.type === 'prefer') {
    return <Question key="prefer" title={PREFER.title} next={PREFER.next} options={PREFER.options} onAnswer={(v) => answer('prefer', v)} />
  }

  const early = run.rounds.filter((r) => r.endedBy !== 'reload').length < steps.filter((s) => s.type === 'round').length
  return (
    <Screen name="end" title={END.title}>
      <EndScreen run={run} early={early} onClear={() => { clearRun(); setCleared(true) }} />
    </Screen>
  )
}

function Screen({ name, title, children }) {
  const heading = useRef(null)
  useEffect(() => { window.scrollTo(0, 0); heading.current?.focus({ preventScroll: true }) }, [name])
  return (
    <main className="wct-screen" data-screen={name}>
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      {children}
    </main>
  )
}

function RoundCard({ name, lines: text, control, rest, onStart }) {
  const [ready, setReady] = useState(!rest)
  useEffect(() => {
    if (ready) return undefined
    const id = setTimeout(() => setReady(true), RULES.BREAK_S * 1000)
    return () => clearTimeout(id)
  }, [ready])
  return (
    <Screen name={`card-${name}`} title={name}>
      <p className="wct-note">{HOW.title(control)}</p>
      {lines(text)}
      {rest && <p>{BREAK.line}</p>}
      <div className="wct-actions">
        <Button variant={ready ? 'primary' : 'secondary'} onClick={onStart}>{ready ? BREAK.start : BREAK.skip}</Button>
      </div>
    </Screen>
  )
}

function Question({ title, options, next, onAnswer }) {
  const [value, setValue] = useState(null)
  return (
    <Screen name="question" title={title}>
      <fieldset className="wct-options">
        <legend className="sr-only">{title}</legend>
        {options.map(([id, label]) => (
          <label key={id} className={id === 'skip' ? 'is-skip' : undefined}>
            <input type="radio" name="answer" checked={value === id} onChange={() => setValue(id)} />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="wct-actions"><Button disabled={value === null} onClick={() => onAnswer(value)}>{next}</Button></div>
    </Screen>
  )
}
