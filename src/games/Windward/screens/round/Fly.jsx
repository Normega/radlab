import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PARTS, KINDS, planFor } from '../../core'
import { flightWord, traitsOf } from '../../play'
import { CONTROLS } from '../../controls'
import { Dialog, InkButton, KiteStage, KiteStill } from '../../look'
import { has, howSteps, padWords } from '../../words'
import Backdrop from '../shell/Backdrop'
import { useGame } from '../shell/useGame'
import { HOLD_MS, useHold } from '../shell/useHold'
import { Exits, NowButton, SixMarks, StopPanel, Whole } from './parts'
import { canShrink, stitchesOf } from './session'
import { colourAt, cueKind, cueNow, noteNow, placeOf, sceneOf, sideOf, HOURS } from './model'
import Leaving from './Leaving'
import Ask from './Ask'

const LINGER_MS = 2900                                 // the sixth kite is up before the page moves on

// Away too long, or into another day, and a round has closed (R11). One with all its kites
// flown waits for its last call or its questions as long as the day lasts (X1).
function waitsFor(state, id) {
  if (state.open?.id === id) return true
  const mine = state.rounds.find((r) => r.id === id)
  return !!mine?.completed && mine.day === state.day.number && !state.day.dizzy
}

// A round in the air. The kite is drawn straight from the round on every frame; React draws
// again only when something it says has changed.
//   resumed   gone on with after the page was closed: opens on the stop panel
//   onOver    the round is done, and seen
export default function Fly({ session, step, title, novice, resumed = false, onOver, onDizzy }) {
  const game = useGame()
  const { say, clock, sound, controlId, still, settings, set, dev, look: career } = game
  const { spec, round } = session
  const way = CONTROLS[controlId]
  const t = clock.frame
  const [look, setLook] = useState(() => session.look(t()))
  const [panel, setPanel] = useState(() => (resumed ? { away: ['gone', 'hidden'].includes(session.kites().at(-1)?.ended) } : null))
  const [late, setLate] = useState(false)
  const [asking, setAsking] = useState(false)
  const [calm, setCalm] = useState(false)              // all weather was turned off here
  const root = useRef(null)
  const head = useRef(null)
  const mid = useRef(null)
  const paused = !!panel || late
  const words = useMemo(() => padWords(controlId), [controlId])

  const seen = useRef('')
  const refresh = useCallback(() => {
    const next = session.look(t())
    const key = JSON.stringify([next.state, next.phase === 'done' ? 'rest' : next.phase, next.joining, next.cue, next.size, next.slot, next.used, next.slots, next.onShow, next.hidden, next.talking, next.caption, next.plan, next.heldSlot, next.endedBy, next.lastSlot, next.aloft, next.howTo, next.aways, next.tip,
      still && next.watchLeft !== null ? Math.ceil(next.watchLeft / 1000) : 0])
    if (key !== seen.current) { seen.current = key; setLook(next) }
    return next
  }, [session, t, still])

  const stop = useCallback((why, how = false) => {
    if (session.look(t()).state === 'over') return
    const { kiteLost, lost } = session.stop(why, t())
    sound.breeze(null)
    setPanel((p) => p ?? { away: why === 'hidden' && kiteLost, lost, how })
    refresh()
  }, [session, t, sound, refresh])
  const dizzy = () => { session.dizzy(t()); sound.breeze(null); setPanel(null); onDizzy() }

  // ── every frame ──
  useEffect(() => {
    if (paused) return undefined
    let raf = 0, phase = null
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const at = t()
      session.frame(at)
      const l = refresh()
      if (l.state === 'watch') session.watchFrom(at)
      if (l.paused) { stop('stop', true); return }     // six goes with no kite (F5)
      const now = l.state === 'kite' && (l.phase === 'in' || l.phase === 'out') ? l.phase : null
      if (now !== phase) { phase = now; sound.breeze(now) }
      // A call or a pulled headphone takes the sound away: the same as leaving (L31).
      if (l.talking && !sound.state().running) stop('hidden')
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); sound.breeze(null) }
  }, [paused, session, t, refresh, sound, stop])

  const over = look.state === 'over' && !paused && !asking
  useEffect(() => {
    if (!over) return undefined
    const wait = setTimeout(onOver, look.endedBy === 'flown' ? LINGER_MS : 300)
    return () => clearTimeout(wait)
  }, [over, onOver, look.endedBy])

  // ── the paper noises of a kite: up it goes, or the sheet is lifted ──
  const { lastSlot, aloft } = look
  const lifted = useRef(lastSlot)
  useEffect(() => {
    if (lastSlot > lifted.current && KINDS[spec.kind].hidden) sound.play('traceUp')
    lifted.current = lastSlot
  }, [lastSlot, sound, spec])
  const flying = useRef(aloft)
  useEffect(() => {
    const kite = aloft > flying.current ? session.kites()[aloft - 1] : null
    flying.current = aloft
    if (kite?.ended === 'flown') sound.play('flight', { parts: kite })
  }, [aloft, session, sound])

  // ── the page holds still, stays awake, and stops when it is put away ──
  useEffect(() => {
    const el = root.current
    const no = (e) => { if (e.cancelable && !e.target.closest('dialog, .wwr-ask')) e.preventDefault() }
    const habits = ['contextmenu', 'touchmove', 'gesturestart', 'dblclick', 'selectstart']
    habits.forEach((type) => el.addEventListener(type, no, { passive: false }))
    document.documentElement.classList.add('wwr-flying')
    head.current?.focus({ preventScroll: true })
    let lock = null, gone = false
    const wake = () => navigator.wakeLock?.request('screen').then((l) => { if (gone) l.release(); else lock = l }).catch(() => {})
    const turn = () => {
      if (document.hidden) { stop('hidden'); return }
      wake()
      if (!session.single && session.begun && !session.ended && !waitsFor(career(), session.id)) setLate(true)
    }
    const key = (e) => { if (e.code === 'Escape' && !e.target.closest?.('dialog')) { e.preventDefault(); stop('stop') } }
    wake()
    document.addEventListener('visibilitychange', turn)
    window.addEventListener('pagehide', turn)
    window.addEventListener('keydown', key)
    return () => {
      gone = true
      lock?.release().catch(() => {})
      habits.forEach((type) => el.removeEventListener(type, no))
      document.documentElement.classList.remove('wwr-flying')
      document.removeEventListener('visibilitychange', turn)
      window.removeEventListener('pagehide', turn)
      window.removeEventListener('keydown', key)
    }
  }, [session, stop, career])

  const calling = look.state === 'call' && !paused
  // The six buttons go away with the answer: back to the round's title, not to nowhere (X10).
  const called = useRef(false)
  useEffect(() => {
    if (called.current && !calling && !paused) head.current?.focus({ preventScroll: true })
    called.current = calling
  }, [calling, paused])
  const call = useCallback((value) => { if (session.call(value, t())) { refresh(); return true } return false }, [session, t, refresh])
  // With a begin button, Enter works because the button has the focus.
  useEffect(() => { if (!paused && !calling && way.usesBegin) root.current.querySelector('[data-begin]')?.focus({ preventScroll: true }) }, [paused, calling, way])

  useEffect(() => {
    if (!dev) return undefined
    dev.show({ round, spec, usesBegin: way.usesBegin, call, paused: () => paused || ['watch', 'watching', 'ending', 'ask'].includes(session.look(t()).state) })
    return () => dev.show(null)
  }, [dev, round, spec, way, call, paused, session, t])

  // ── leaving the panels ──
  const goOn = () => { if (!panel) return; setPanel(null); head.current?.focus({ preventScroll: true }) }
  const smaller = () => { session.smaller(t()); goOn() }
  const end = () => {
    if (!panel) return
    setPanel(null)
    setAsking(false)
    session.end(t())
    if (!session.begun) { onOver(); return }
    refresh()
  }
  const draw = useCallback((raf) => {
    const at = clock.at(raf)
    const d = session.draw(at)
    return still && d.bead ? { ...d, bead: { ...d.bead, through: 1 } } : d
  }, [clock, session, still])

  const scene = useMemo(() => ({ ...sceneOf(game.state, step, look.used), focus: 'kite' }), [game.state, step, look.used])
  // A new list only when a kite lifts off, as the sky asks.
  const up = useMemo(() => session.kites().slice(0, look.aloft), [session, look.aloft])
  // The last kite is seen for a second before anything is asked (L36).
  const [first] = useState(look.size)
  const due = look.state === 'ask'
  useEffect(() => {
    if (!due || asking) return undefined
    const wait = setTimeout(() => setAsking(true), 1000)
    return () => clearTimeout(wait)
  }, [due, asking])
  // It stays until what was said has been read, though the round is over by then.
  if (asking && !panel && !late) return <Ask session={session} onStop={() => stop('stop')} onDizzy={dizzy} onDone={onOver} place={placeOf(step)} />

  const kites = session.kites()
  const last = look.lastSlot >= 0 ? kites[look.lastSlot] : null
  const cue = cueNow(look, { way: controlId, novice: novice || look.howTo, has })
  const note = noteNow(look, { way: controlId, spec, first: step.script === 'F2' })
  const watching = look.state === 'watching' || look.state === 'watch'
  const line = watching ? say(look.used || look.size !== first ? 'watch.resize' : 'watch.title')
    : look.state === 'ending' ? say('relay.stillTalking')
      : look.state === 'call' ? say('call.ask')
        : cue && look.state === 'wait' && look.watch && !look.used && !look.joining && !look.cue && !look.tip ? say(`press.${controlId}.watch.done`)
          : cue ? say(...cue) : ''
  // What is said aloud by a screen reader. Where a voice or its words are given, only safety.
  const aloud = [[cue, line], [note, note && say(...note)]].filter(([c, text]) => {
    const kind = cueKind(c)
    return !!text && (session.passages ? !watching && kind === 'safety' : kind !== 'phase')
  }).map(([, text]) => text).join(' ')
  const n = (look.slot % 6) + 1
  const quiet = look.state === 'kite'
  const facts = last && factOf(step, last, look.lastSlot, kites, say)
  // With nothing on the sheet yet, the way in is written on the sheet itself.
  const bare = look.state === 'wait' && !look.onShow && !look.plan
  // Where every kite has its own plan, the one after this is shown while this one is flown.
  const ahead = spec.plans && !watching && look.slot + 1 < session.slotCount ? planFor(spec, look.size, look.slot + 1) : null
  // Where words are printed the strip keeps its place, so that the kite never moves for it.
  const printed = !!session.passages && (settings.captions !== 'off' || settings.sound !== true || look.caption !== null)
  const how = look.howTo && look.state === 'wait' && !look.joining
  const dial = settings.dial === 'all' && session.passages && !calm

  return (
    <Backdrop as="main" place={placeOf(step)} scene={scene} className={`wwr-fly ${still ? 'is-still' : ''}`} data-state={look.state} data-way={controlId} data-joining={look.joining || undefined} data-novice={novice || undefined}>
      <div className="wwr-board" ref={root}>
        <Exits onStop={() => stop('stop')} onDizzy={dizzy} />
        <header className="wwr-head">
          <h1 className="ww-name" ref={head} tabIndex={-1}>{title}</h1>
          <span className="wwr-count">
            {session.slotCount > 1 && <SixMarks slots={look.slots} spec={spec} animate />}
            <span className="ww-sr">{say('play.kite', { n })}</span>
          </span>
          {session.passages && <Lamp lit={look.talking} />}
        </header>
        <div className="wwr-mid" ref={mid}>
          <div className="wwr-stage">
            <KiteStage key={look.aways} live={draw} plan={look.plan} colour={colourAt(look.onShow ? look.lastSlot : look.slot)} label={last ? say('play.stage.aria', { n: (look.lastSlot % 6) + 1, kite: last }) : say('play.kite', { n })} />
            <div className="wwr-fact" aria-live={session.passages ? undefined : 'polite'}>
              {last && facts && !bare && !how && <><KiteStill parts={last} stitched={stitchesOf(spec, last)} colour={colourAt(look.lastSlot)} size={36} /><p className="ww-small">{facts}</p></>}
            </div>
            {ahead && <span className="wwr-next"><span className="ww-small">{say('list.next')}</span><KiteStill plan={ahead} size={40} label={say(`name.row.${spec.plans[look.slot + 1]}`)} /></span>}
            {how ? <How way={controlId} /> : bare && <Join joining={look.joining} way={controlId} line={line} />}
          </div>
          <Leaving host={mid} kites={up} side={sideOf(placeOf(step))} hour={HOURS[placeOf(step)]} making={quiet} plan={look.plan} />
        </div>
        {printed && <p className={`wwr-strip ${look.caption === null ? 'is-blank' : ''}`} aria-hidden={look.given === 'both' || undefined}>{look.caption}</p>}
        <p className={`wwr-line ${(bare || !line) && !note ? 'is-blank' : ''}`} data-due={look.state === 'wait' || undefined} data-way={controlId}>
          <span>{!bare && <Whole>{line}</Whole>}{note && <small className="wwr-note" data-note><Whole>{say(...note)}</Whole></small>}</span>{still && watching && look.watchLeft !== null && ` ${Math.ceil(look.watchLeft / 1000)}`}
        </p>
        <p className="ww-sr" role="status">{aloud}</p>
        {look.whole && <p className="ww-sr" aria-live="polite">{look.whole}</p>}
        <div className="wwr-hands">
          <div className={calling || watching ? 'wwr-away' : ''} inert={calling || watching}>
            <way.Pads round={round} live={!paused && ['wait', 'kite'].includes(look.state)} now={t} onChange={refresh} words={words} />
          </div>
          {watching && <div className="wwr-watching"><p className="ww-body">{say('watch.1')}</p><p className="ww-body">{say('watch.2')}</p></div>}
          {calling && <Call onCall={call} />}
        </div>
      </div>
      {panel && !late && (
        <StopPanel open words={panel.lost} away={panel.away} spec={spec} canShrink={kites.length < session.slotCount && canShrink(spec, look.size)}
          onGoOn={goOn} onSmaller={smaller} onEnd={end} onDizzy={dizzy}>
          {panel.how && <ol className="wwr-how">{Array.from({ length: howSteps(controlId) }, (_, k) => <li key={k} className="ww-body">{say(`press.${controlId}.how.${k + 1}`)}</li>)}</ol>}
        {dial && <button type="button" className="ww-btn ww-btn--quiet" onClick={() => { set('dial', 'fair'); session.calmWeather(t()); setCalm(true) }}>{say('relay.dial.off')}</button>}
          {calm && <p className="ww-small">{say('relay.dial.off.done')}</p>}
        </StopPanel>
      )}
      {late && <Late n={kites.filter((k) => k.ended === 'flown').length} first={step.script === 'F2'} onDone={onOver} onDizzy={dizzy} />}
    </Backdrop>
  )
}

// What was flown, as numbers in one form whatever they are (R71).
function factOf(step, kite, slot, kites, say) {
  const { spec } = step
  if (kite.ended !== 'flown') return null
  if (spec.kind === 'own') return say(`play.flight.${flightWord(traitsOf(kite))}`, { seed: slot })
  if (spec.kind === 'rule') return say('l1.fact', { row: spec.row, kite, size: kite.size, before: kites.slice(0, slot).findLast((k) => k.ended === 'flown') ?? null })
  const n = PARTS.filter((p) => !kite.failed.includes(p)).length
  if (kite.call) return say('call.reveal', { r: kite.call, n })
  return say('fit.sides', { n })
}

// The way in to a round. It is the one thing to do, so it is the one thing on the sheet.
function Join({ joining, line, way }) {
  return (
    <div className="wwr-join" data-way={way} data-joining={joining || undefined}>
      <p className="ww-say"><Whole>{line}</Whole></p>
      <svg viewBox="0 0 40 56" width="40" height="56" aria-hidden="true"><path d="M20 3 V44 M6 32 L20 50 L34 32" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </div>
  )
}

// Two goes in a row came to no kite: how to press, in full (F5).
function How({ way }) {
  const { say } = useGame()
  return (
    <div className="wwr-join wwr-again" data-how>
      <ol>{Array.from({ length: howSteps(way) }, (_, n) => <li key={n} className="ww-body">{say(`press.${way}.how.${n + 1}`)}</li>)}</ol>
    </div>
  )
}

function Lamp({ lit }) {
  const { say } = useGame()
  return (
    <span className="wwr-lamp" data-lit={lit || undefined} role="img" aria-label={lit ? say('relay.lamp.aria') : undefined} aria-hidden={!lit}>
      <svg viewBox="0 0 28 28" width="28" height="28"><circle cx="14" cy="14" r="8" /><path d="M14 1 V4 M14 24 V27 M1 14 H4 M24 14 H27 M5 5 L7 7 M21 21 L23 23 M5 23 L7 21 M21 7 L23 5" /></svg>
    </span>
  )
}

// One to six, where the pads were. Keys 1 to 6 do the same.
function Call({ onCall }) {
  const { say } = useGame()
  const since = useRef(0)
  const first = useRef(null)
  const hold = useHold('call')
  useEffect(() => { since.current = performance.now(); first.current?.focus({ preventScroll: true }) }, [])
  const give = useCallback((n) => { if (performance.now() - since.current > HOLD_MS) onCall(n) }, [onCall])
  useEffect(() => {
    const key = (e) => { if (/^[1-6]$/.test(e.key) && !e.repeat && !e.target.closest?.('dialog')) give(Number(e.key)) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [give])
  return (
    <div className="wwr-call" role="group" aria-label={say('call.ask')} ref={first} tabIndex={-1} {...hold}>
      <div className="wwr-call-row">
        {[1, 2, 3, 4, 5, 6].map((n) => <button key={n} type="button" className="ww-btn" data-call={n} aria-label={say('call.n.aria', { n })} onClick={() => give(n)}>{say('call.n', { n })}</button>)}
      </div>
      <div className="ww-pick-ends"><span>{say('call.low')}</span><span>{say('call.high')}</span></div>
      <p className="ww-small wwr-six-means">{say('call.six')}</p>
    </div>
  )
}

// The round closed while the player was away. "dizzy or short of air" is on it, because it lies
// over the one on the screen (X11).
function Late({ n, first, onDone, onDizzy }) {
  const { say } = useGame()
  const line = n === 0 ? say('away.lateNone') : say(first ? 'away.script' : 'away.late', { n })
  return (
    <Dialog open dismissable={false} title={line}
      actions={(
        <>
          <InkButton wide data-main data-late onClick={onDone}>{say('app.next')}</InkButton>
          <NowButton wide quiet data-exit="dizzy" onNow={onDizzy}>{say('play.dizzy')}</NowButton>
        </>
      )} />
  )
}
