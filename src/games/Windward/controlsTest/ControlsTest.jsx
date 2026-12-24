// M0, the controls test: two pads against one button, on phones. Nothing here
// touches the network or a database; the run is kept in this browser only.
//   ?order=ab two pads first · ?order=ba one button first · ?quick=1 the short one
//   ?reset clears this device, for our own testing: localhost only

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Button from '../../../components/ui/Button'
import { RULES, createLoad } from '../core'
import {
  clearRun, controlFor, dateOf, endRun, isDizzyDay, lastStep, loadRun, markDizzy, mayReset, newRun, patternedOf, resetAll,
  saveRun, stepsOf, withRound,
} from './run'
import { BLOCKED, BREAK, DIZZY_DAY, END, FIT, HOW, INTRO, PREFER, SAFETY, TITLE, roundCard } from './copy'
import { ExitPanel, Exits } from './Exits'
import PlayRound from './PlayRound'
import EndScreen from './EndScreen'
import './controlsTest.css'

const lines = (list) => list.map((l) => <p key={l}>{l}</p>)

export default function ControlsTest() {
  const [params] = useSearchParams()
  const [link] = useState(() => {
    if (params.has('reset') && mayReset(window.location.hostname)) resetAll()
    const order = params.get('order')
    return {
      order: order === 'ab' || order === 'ba' ? order : Math.random() < 0.5 ? 'ab' : 'ba',
      quick: params.get('quick') === '1',
      day: dateOf(new Date()),
    }
  })
  const [saved, setSaved] = useState(() => {
    const run = loadRun()
    return run && (run.step > 0 || run.rounds.length) ? run : null
  })
  const [run, setRun] = useState(() => newRun(link))
  // One allowance for the page load. Starting the test over does not refill it.
  const [load] = useState(() => createLoad({ patternedMs: saved ? patternedOf(saved) : 0, dizzy: isDizzyDay() }))
  const [dizzyDay, setDizzyDay] = useState(() => isDizzyDay())
  const [playing, setPlaying] = useState(false)
  const [cleared, setCleared] = useState(false)

  const { order, quick } = run
  const steps = useMemo(() => stepsOf({ order, quick }), [order, quick])
  const step = steps[run.step]
  const keep = (next) => { setPlaying(false); setRun(next); saveRun(next) }
  const next = (from = run) => keep({ ...from, step: run.step + 1 })
  const answer = (name, value) => next({ ...run, answers: { ...run.answers, [name]: value } })
  const finish = (how) => keep(endRun(run, how, step.type))

  const dizzy = useCallback(() => { load.endForDizzy(); markDizzy(); setDizzyDay(true) }, [load])
  const onProgress = useCallback((record) => setRun((r) => {
    const kept = withRound(r, { ...record, open: true })
    saveRun(kept)
    return kept
  }), [])
  const onDone = useCallback((record, how) => {
    setPlaying(false)
    setRun((r) => {
      const kept = withRound(r, record)
      const to = how === 'over' ? { ...kept, step: r.step + 1 } : endRun(kept, how, 'round')
      saveRun(to)
      return to
    })
  }, [])

  if (cleared) {
    return <Screen name="cleared" title={TITLE}><p>{END.cleared}</p>{dizzyDay && <p>{DIZZY_DAY.line}</p>}</Screen>
  }

  if (step.type === 'intro') {
    const start = () => { if (saved) clearRun(); setSaved(null); next() }
    const ended = saved && saved.step === lastStep(saved)
    const show = () => { setRun(dizzyDay && !ended ? endRun(saved, 'dizzy', stepsOf(saved)[saved.step].type) : saved); setSaved(null) }
    if (dizzyDay) {
      return (
        <Screen name="dizzy-day" title={TITLE}>
          <p>{DIZZY_DAY.line}</p>
          <div className="wct-card">{lines(SAFETY)}</div>
          {saved && <><p>{DIZZY_DAY.results}</p><div className="wct-actions"><Button onClick={show}>{INTRO.show}</Button></div></>}
        </Screen>
      )
    }
    return (
      <Screen name="intro" title={TITLE}>
        {lines([INTRO.what, INTRO.long(link.quick), INTRO.seat])}
        <div className="wct-card">{lines(SAFETY)}</div>
        <p>{INTRO.privacy}</p>
        {saved ? (
          <>
            <p>{ended ? INTRO.savedEnd : INTRO.saved}</p>
            <div className="wct-actions">
              <Button onClick={show}>{ended ? INTRO.show : INTRO.carryOn}</Button>
              <Button variant="secondary" onClick={start}>{INTRO.clear}</Button>
            </div>
          </>
        ) : <div className="wct-actions"><Button onClick={start}>{INTRO.start}</Button></div>}
      </Screen>
    )
  }

  if (step.type === 'end') {
    return (
      <Screen name="end" title={END.title}>
        <EndScreen run={run} dizzy={dizzyDay} onClear={() => { clearRun(); setCleared(true) }} />
      </Screen>
    )
  }

  const exits = { onDizzy: dizzy, onFinish: () => finish('stop'), onResults: () => finish('dizzy') }

  if (step.type === 'how') {
    return (
      <Screen name={`how-${step.control}`} title={HOW.title(step.control)} exits={exits}>
        <ol className="wct-steps">{HOW[step.control].map((l) => <li key={l}>{l}</li>)}</ol>
        {lines([HOW.turn, HOW.easy])}
        <p className="wct-note">{HOW.keys[step.control]}</p>
        <div className="wct-actions"><Button onClick={() => next()}>{HOW.next}</Button></div>
      </Screen>
    )
  }

  if (step.type === 'fit') {
    return (
      <Question key={step.control} title={FIT.title(step.control)} next={FIT.next} exits={exits}
        options={[...FIT.labels.map((l, i) => [i + 1, l]), ['skip', FIT.skip]]} onAnswer={(v) => answer(step.control, v)} />
    )
  }
  if (step.type === 'prefer') {
    return <Question key="prefer" title={PREFER.title} next={PREFER.next} exits={exits} options={PREFER.options} onAnswer={(v) => answer('prefer', v)} />
  }

  const control = controlFor(run, step)
  const size = run.size ?? 'full'
  if (playing) {
    return (
      <PlayRound key={run.step} control={control} spec={step.spec} size={size} load={load}
        onProgress={onProgress} onDone={onDone} onDizzy={dizzy} />
    )
  }
  // Dizzy with its panel still open is on this branch too: the card stays behind it.
  if (load.blocks(step.spec) === 'load') {
    return (
      <Screen name="blocked" title={BLOCKED.title}>
        <p>{BLOCKED.line}</p>
        <div className="wct-actions"><Button onClick={() => finish('limit')}>{BLOCKED.next}</Button></div>
      </Screen>
    )
  }
  return (
    <RoundCard key={run.step} {...roundCard(step.spec, size)} control={control} rest={run.rounds.length > 0} exits={exits}
      onStart={() => { if (load.dizzy || isDizzyDay()) finish('dizzy'); else setPlaying(true) }} />
  )
}

// exits: what stop and dizzy do here. Every screen between the first and the last has them.
function Screen({ name, title, exits, children }) {
  const heading = useRef(null)
  const [panel, setPanel] = useState(null)
  useEffect(() => { window.scrollTo(0, 0); heading.current?.focus({ preventScroll: true }) }, [name])
  const canStop = !!exits && panel === null
  useEffect(() => {
    if (!canStop) return undefined
    const esc = (e) => { if (e.code === 'Escape') { e.preventDefault(); setPanel('stop') } }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [canStop])
  const dizzy = () => { exits.onDizzy(); setPanel('dizzy') }
  return (
    <main className="wct-screen" data-screen={name}>
      {exits && <Exits onStop={() => setPanel('stop')} onDizzy={dizzy} />}
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      {children}
      {exits && (
        <ExitPanel open={panel} onDizzy={dizzy} onCarryOn={() => setPanel(null)} onFinish={exits.onFinish} onResults={exits.onResults} />
      )}
    </main>
  )
}

function RoundCard({ name, lines: text, control, rest, exits, onStart }) {
  const [ready, setReady] = useState(!rest)
  useEffect(() => {
    if (ready) return undefined
    const id = setTimeout(() => setReady(true), RULES.BREAK_S * 1000)
    return () => clearTimeout(id)
  }, [ready])
  return (
    <Screen name={`card-${name}`} title={name} exits={exits}>
      <p className="wct-note">{HOW.title(control)}</p>
      {lines(text)}
      {rest && <p>{BREAK.line}</p>}
      <div className="wct-actions">
        <Button variant={ready ? 'primary' : 'secondary'} onClick={onStart}>{ready ? BREAK.start : BREAK.skip}</Button>
      </div>
    </Screen>
  )
}

function Question({ title, options, next, exits, onAnswer }) {
  const [value, setValue] = useState(null)
  return (
    <Screen name="question" title={title} exits={exits}>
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
