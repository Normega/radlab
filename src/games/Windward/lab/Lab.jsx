// The controls lab: the same round, five ways of telling the game where a breath is.
// Unlisted. Nothing leaves the device: no network, no database.

import { useCallback, useEffect, useRef, useState } from 'react'
import Button from '../../../components/ui/Button'
import { PARTS, RULES, createDay, median, planOf, preselectSize } from '../core'
import { CONTROLS, CONTROL_IDS } from '../controls'
import { DizzyPanel, Exits, StopPanel } from './Exits'
import Play from './Play'
import { ROUNDS_A_DAY, openDay } from './day'
import { clearRun, loadRun, move, newRun, newTry, orderOf, recordOf, saveRun, textOf } from './run'
import { ASK, BLOCKED, CLOSED, END, HOW, INTRO, KEYS, MEASURED, PICK, RANK, ROUND, SAFETY, STOP, TITLE, WHO, secs } from './copy'
import './lab.css'

const EVEN = { kind: 'plan', row: 'even' }
const OWN = { kind: 'own' }
const NAMES = Object.fromEntries(CONTROL_IDS.map((id) => [id, CONTROLS[id].name]))
const lines = (list) => list.map((l) => <p key={l}>{l}</p>)
const device = () => `${window.matchMedia('(pointer: coarse)').matches ? 'phone or tablet' : 'computer'}, ${window.innerWidth} × ${window.innerHeight}`

export default function Lab() {
  const [day] = useState(() => openDay())
  const [load] = useState(() => createDay({ patternedMs: day.patternedMs, dizzy: day.dizzy }))
  const [run, setRun] = useState(loadRun)
  const [at, setAt] = useState(() => ({ screen: day.dizzy ? 'closed' : 'intro', id: null, spec: null }))
  const [panel, setPanel] = useState(null)             // null | 'stop' | 'dizzy'

  useEffect(() => { saveRun(run) }, [run])
  const go = (screen, more) => { setAt((a) => ({ ...a, screen, ...more })); window.scrollTo(0, 0) }
  const clear = () => { clearRun(); setRun(newRun()) }
  const onDizzy = useCallback(() => { day.markDizzy(); load.endForDizzy() }, [day, load])

  // A planned round counts from its first press. Every round is followed by a break.
  const planned = at.spec?.kind === 'plan'
  const counted = useRef(false)
  const onBegun = useCallback(() => {
    if (!planned || counted.current) return
    counted.current = true
    day.save({ rounds: day.rounds + 1 })
  }, [planned, day])
  const keepDay = useCallback(() => {
    day.save({ patternedMs: load.patternedMs, restUntil: Date.now() + RULES.BREAK_S * 1000 })
  }, [day, load])
  const onDone = useCallback((result, view) => {
    keepDay()
    const record = recordOf(result, view)
    setRun((r) => {
      const last = r.tries.at(-1)
      const picked = record.kind === 'own' ? preselectSize(result.kites) : null
      return {
        ...r,
        size: record.kind !== 'own' ? view.size : picked.c0 === null ? r.size : picked.size,
        tries: [...r.tries.slice(0, -1), { ...last, rounds: [...last.rounds, record] }],
      }
    })
    setAt((a) => ({ ...a, screen: result.endedBy === 'dizzy' ? 'end' : 'parts' }))
  }, [keepDay])

  const fly = (spec) => { counted.current = false; go('play', { spec }) }
  const startTry = () => {
    setRun((r) => ({ ...r, tries: [...r.tries.filter((t) => t.rounds.length), newTry(at.id)] }))
    fly(OWN)
  }
  const answered = (answers) => {
    setRun((r) => ({ ...r, tries: [...r.tries.slice(0, -1), { ...r.tries.at(-1), ...answers }] }))
    go('pick')
  }

  const size = run.size ?? 'medium'
  const current = run.tries.at(-1)
  const tried = orderOf(run)
  if (at.screen === 'play') {
    return (
      <Play
        key={`${run.tries.length}-${at.spec.kind}`} id={at.id} spec={at.spec} size={size} load={load}
        onBegun={onBegun} onKite={keepDay} onDone={onDone} onDizzy={onDizzy}
      />
    )
  }
  const closed = day.dizzy
  const blocked = load.blocks(EVEN) ?? (day.rounds >= ROUNDS_A_DAY ? 'rounds' : null)
  const lastRound = current?.rounds.at(-1)
  return (
    <main className="wwl" data-screen={at.screen}>
      {!closed && <Exits onStop={() => setPanel('stop')} onDizzy={() => { onDizzy(); setPanel('dizzy') }} />}

      {at.screen === 'intro' && (
        <Screen title={TITLE}>
          <p>{INTRO.what}</p>
          <p>{INTRO.how}</p>
          <div className="wwl-card">{lines([...SAFETY, ...WHO])}</div>
          <p>{INTRO.seat} {INTRO.privacy}</p>
          <div className="wwl-actions">
            <Button onClick={() => go('pick')}>{tried.length ? INTRO.carryOn : INTRO.start}</Button>
            {tried.length > 0 && <Button variant="secondary" onClick={clear}>{INTRO.clear}</Button>}
          </div>
        </Screen>
      )}

      {at.screen === 'pick' && (
        <Screen title={PICK.title}>
          <ul className="wwl-list">
            {CONTROL_IDS.map((id) => (
              <li key={id}>
                <button type="button" className="wwl-choice" data-control={id} onClick={() => go('how', { id })}>
                  <strong>{NAMES[id]}</strong>
                  <span>{[CONTROLS[id].experimental && PICK.experiment, tried.includes(id) && PICK.tried].filter(Boolean).join(' · ')}</span>
                </button>
              </li>
            ))}
          </ul>
          {tried.length > 0 && (
            <div className="wwl-actions">
              <Button onClick={() => go(tried.length > 1 ? 'rank' : 'end')}>{tried.length > 1 ? PICK.next : PICK.nextOne}</Button>
            </div>
          )}
        </Screen>
      )}

      {at.screen === 'how' && (
        <Screen title={NAMES[at.id]}>
          {lines(HOW[at.id])}
          {KEYS[at.id] && <p className="wwl-note">{KEYS[at.id]}</p>}
          <p>{ROUND.own.line}</p>
          <div className="wwl-actions">
            <Wait day={day} onGo={startTry}>{ROUND.own.go}</Wait>
            <Button variant="secondary" onClick={() => go('pick')}>{ROUND.back}</Button>
          </div>
        </Screen>
      )}

      {at.screen === 'parts' && (
        <Screen title={MEASURED.title}>
          <Measured round={lastRound} />
          {lastRound.kind === 'own' && <p>{blocked ? BLOCKED[blocked] : ROUND.even.line(planOf('even', size))}</p>}
          <div className="wwl-actions">
            {lastRound.kind === 'own' && !blocked && <Wait day={day} onGo={() => fly(EVEN)}>{ROUND.even.go}</Wait>}
            <Button variant={lastRound.kind === 'own' && !blocked ? 'secondary' : 'primary'} onClick={() => go('ask')}>{ROUND.skip}</Button>
          </div>
        </Screen>
      )}

      {at.screen === 'ask' && <Screen title={NAMES[current.id]}><Ask id={current.id} onNext={answered} /></Screen>}

      {at.screen === 'rank' && (
        <Screen title={RANK.title}>
          <p>{RANK.line}</p>
          <Rank first={tried} onNext={(order) => { setRun((r) => ({ ...r, order })); go('end') }} />
        </Screen>
      )}

      {(at.screen === 'end' || at.screen === 'closed') && (
        <Screen title={tried.length ? END.title : TITLE}>
          {closed && <p>{CLOSED}</p>}
          {tried.length > 0 && <Results text={textOf(run, { names: NAMES, day: day.date, device: device(), ask: ASK })} />}
          <div className="wwl-actions">
            {!closed && <Button variant="secondary" onClick={() => go('pick')}>{END.back}</Button>}
            {tried.length > 0 && <Button variant="secondary" onClick={clear}>{END.clear}</Button>}
          </div>
        </Screen>
      )}

      {panel === 'stop' && (
        <StopPanel
          onDizzy={() => { onDizzy(); setPanel('dizzy') }} onGoOn={() => setPanel(null)}
          endWord={STOP.finish} onEnd={() => { setPanel(null); go('end') }}
        />
      )}
      {panel === 'dizzy' && <DizzyPanel onClose={() => { setPanel(null); go('end') }} />}
    </main>
  )
}

function Screen({ title, children }) {
  const ref = useRef(null)
  useEffect(() => { ref.current.focus({ preventScroll: true }) }, [title])
  return <><h1 ref={ref} tabIndex={-1}>{title}</h1>{children}</>
}

// A start button that is not ready until the break after a planned round is over.
function Wait({ day, onGo, children }) {
  const [left, setLeft] = useState(() => day.restLeft(Date.now()))
  useEffect(() => {
    const id = setInterval(() => setLeft(day.restLeft(Date.now())), 250)
    return () => clearInterval(id)
  }, [day])
  return <Button disabled={left > 0} onClick={onGo}>{left > 0 ? ROUND.wait(Math.ceil(left / 1000)) : children}</Button>
}

function Measured({ round: { kites, plan } }) {
  if (!kites.length) return <p>{MEASURED.none}</p>
  const flown = kites.filter((k) => k.ended === 'flown')
  const cells = (of) => PARTS.map((p) => <td key={p}>{secs(of(p))}</td>)
  return (
    <table className="wwl-table">
      <caption>{MEASURED.caption}</caption>
      <thead><tr><th scope="col">{MEASURED.kite}</th>{PARTS.map((p) => <th key={p} scope="col">{MEASURED.parts[p]}</th>)}</tr></thead>
      <tbody>
        {plan && <tr className="is-sum"><th scope="row">{MEASURED.plan}</th>{cells((p) => plan[p])}</tr>}
        {kites.map((k, n) => (
          <tr key={n}><th scope="row">{n + 1}</th>{k.ended === 'flown' ? cells((p) => k[p]) : <td colSpan={4}>{MEASURED.gone}</td>}</tr>
        ))}
        {flown.length > 1 && <tr className="is-sum"><th scope="row">{MEASURED.middle}</th>{cells((p) => median(flown.map((k) => k[p])))}</tr>}
      </tbody>
    </table>
  )
}

function Ask({ id, onNext }) {
  const [answers, setAnswers] = useState({ fit: null, sure: null })
  const question = (key) => (
    <fieldset className="wwl-options">
      <legend>{key === 'sure' && id === 'belly' ? ASK.sure.hands : ASK[key].title}</legend>
      {[...ASK[key].labels.map((label, n) => [n + 1, label]), ['skip', ASK.skip]].map(([value, label]) => (
        <label key={value} className={value === 'skip' ? 'is-skip' : ''}>
          <input type="radio" name={key} checked={answers[key] === value} onChange={() => setAnswers((a) => ({ ...a, [key]: value }))} />{label}
        </label>
      ))}
    </fieldset>
  )
  return (
    <>
      {question('fit')}
      {question('sure')}
      <div className="wwl-actions"><Button disabled={answers.fit === null || answers.sure === null} onClick={() => onNext(answers)}>{ASK.next}</Button></div>
    </>
  )
}

function Rank({ first, onNext }) {
  const [order, setOrder] = useState(first)
  return (
    <>
      <ol className="wwl-rank">
        {order.map((id, n) => (
          <li key={id}>
            <span>{n + 1}. {NAMES[id]}</span>
            <button type="button" aria-label={RANK.up(NAMES[id])} disabled={n === 0} onClick={() => setOrder(move(order, n, -1))}>↑</button>
            <button type="button" aria-label={RANK.down(NAMES[id])} disabled={n === order.length - 1} onClick={() => setOrder(move(order, n, 1))}>↓</button>
          </li>
        ))}
      </ol>
      <div className="wwl-actions"><Button onClick={() => onNext(order)}>{RANK.next}</Button></div>
    </>
  )
}

function Results({ text }) {
  const [said, setSaid] = useState('')
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setSaid(END.copied) } catch { setSaid(END.byHand) }
  }
  return (
    <>
      <p>{END.privacy}</p>
      <div className="wwl-actions"><Button onClick={copy}>{END.copy}</Button><span role="status">{said}</span></div>
      <textarea className="wwl-text" readOnly aria-label={END.label} value={text} onFocus={(e) => e.target.select()} />
    </>
  )
}
