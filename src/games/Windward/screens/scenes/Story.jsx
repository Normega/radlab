import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { InkButton, Paper, Card, tokens } from '../../look'
import { say } from '../../words'
import { layoutFor } from '../../look/scenes/layout.js'
import Stage, { HOURS } from './Stage.jsx'
import { spotFor, talkFor } from './spots.js'
import { EXTRAS } from './extras.jsx'
import Unwell from '../shell/Unwell.jsx'
import KeepCard from '../places/parts/KeepCard.jsx'
import './scenes.css'

const WIDE = '(min-aspect-ratio: 21/20)'          // the scenery's own rule for a wide picture
const watchWide = (fn) => { const q = window.matchMedia(WIDE); q.addEventListener('change', fn); return () => q.removeEventListener('change', fn) }
// Where the scenery leaves room for the card on a wide screen.
export function talkVars(place) {
  const { x, w, y } = talkFor(layoutFor(place, 1280, 800))
  return { '--talk-x': `${x * 100}vw`, '--talk-w': `${w * 100}vw`, '--talk-y': `${y * 100}svh` }
}
export const useWide = () => useSyncExternalStore(watchWide, () => window.matchMedia(WIDE).matches)

const HOLD_MS = 320          // a second tap, or a key still down, does not press the next beat's button
const BELL_GAP = 700
const clock = () => performance.now()

// Plays a list of beats at the reader's pace: one press a beat, and nothing moves on alone.
//   beats    from beats.js. Held as they were when the scene began.
//   onDone   (button, picked) when a button with a `choice` is pressed
//   sound    the game's sound, or nothing
//   settled  what is on screen was there already: nothing lands again
//   skip     offer "skip", straight to the last beat
export default function Story({ beats: given, onDone, sound, still = false, skip = false, settled = false, game }) {
  const [beats] = useState(given)
  const [at, setAt] = useState(0)
  const [picked, setPicked] = useState({})
  const wide = useWide()
  const [roomy] = useState(() => beats.some((b) => b.things.some((t) => t.spot === 'beside')))
  const beat = beats[at]
  const words = useId()
  const first = useRef(null)
  const title = useRef(null)
  const since = useRef(0)
  const heard = useRef(-1)

  const play = useCallback((name, opts) => { sound?.play?.(name, opts) }, [sound])
  useEffect(() => {
    since.current = performance.now()
    ;(title.current ?? first.current)?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
    if (heard.current === at) return
    heard.current = at
    const now = performance.now()
    beat.sound?.forEach((name, i) => play(name, { ...(name.startsWith('bell.') && { at: now + 120 + i * BELL_GAP }), far: beat.far }))
  }, [at, beat, play])
  useEffect(() => { sound?.bed?.(beat.place); sound?.radio?.(beat.place === 'relay') }, [sound, beat.place])

  const ready = () => clock() - since.current > HOLD_MS
  const move = (to) => { if (ready()) { since.current = clock(); setAt(Math.max(0, Math.min(beats.length - 1, to))) } }
  const press = (button) => {
    if (!ready()) return
    if (!button.choice) { move(at + 1); return }
    since.current = Infinity
    onDone(button, picked)
  }
  const pick = (more) => { if (ready()) { setPicked((p) => ({ ...p, ...more })); move(at + 1) } }
  const canSkip = skip && at < beats.length - 2
  const jump = () => move(beats.length - 1)
  const onKey = (e) => { if (e.key === 'Escape' && canSkip) { e.preventDefault(); jump() } }

  const Extra = EXTRAS[beat.extra]
  const hour = beat.hour ?? HOURS[beat.place]
  const label = beat.aria ?? beat.lines[0] ?? beat.title
  const buttons = (
    <div className="sc-buttons">
      {beat.buttons.map((b, i) => (
        <InkButton key={b.label} quiet={b.quiet} data-choice={b.choice ?? 'next'} data-main={i === 0 || undefined} aria-describedby={i === 0 ? words : undefined} onClick={() => press(b)}>{b.label}</InkButton>
      ))}
      {canSkip && <InkButton quiet data-choice="skip" onClick={jump}>{say('app.skip')}</InkButton>}
    </div>
  )
  // InkButton takes no ref, so the first one is found by its mark.
  const box = useCallback((el) => { first.current = el ? { focus: (o) => (el.querySelector('[data-main]') ?? el).focus(o) } : null }, [])

  return (
    <Paper as="main" hour={hour} className={`sc ${wide ? 'sc--wide' : 'sc--tall'} ${beat.bare ? 'sc--bare' : ''} ${still ? 'sc--still' : ''} ${settled ? 'sc--settled' : ''}`}
      style={{ '--ww-page': tokens.stocks[hour].land[3], ...(wide && talkVars(beat.place)) }} onKeyDown={onKey} data-scene-beat={at}>
      <Unwell />
      <Stage beat={beat} roomy={roomy} still={still} onSound={play} />
      <div className="sc-front" ref={box} tabIndex={-1}>
        {beat.keep ? <KeepCard onDone={() => move(at + 1)} titleRef={title} /> : beat.bare ? (<><p className="ww-sr" id={words} aria-live="polite">{beat.aria}</p>{buttons}</>) : (
          <Card className={`sc-card ${beat.who ? 'sc-card--said' : ''}`} lift seed="scene" as="section" aria-label={label}>
            {beat.who && <span className="sc-tail" aria-hidden="true" style={{ '--tail': tailAt(beat, wide, roomy) }}><svg viewBox="0 0 30 18"><path d="M1 18 L13 1 L29 18 Z" fill={tokens.cream} /></svg></span>}
            <div id={words} aria-live="polite" aria-atomic="true">
              {beat.who && <p className="ww-label ww-label--plum">{say(`name.who.${beat.who}`)}</p>}
              {beat.title && <h1 className="ww-name">{beat.title}</h1>}
              {beat.lines.map((l) => <p key={l} className={beat.plain ? 'sc-long' : 'ww-say sc-say'}>{l}</p>)}
              {beat.small.map((l) => <p key={l} className="ww-body sc-small">{l}</p>)}
            </div>
            {Extra && <Extra key={at} beat={beat} picked={picked} pick={pick} game={game} />}
            {beat.note && <p className="ww-small ww-quiet sc-small">{beat.note}</p>}
            {(beat.buttons.length > 0 || canSkip) && buttons}
          </Card>
        )}
      </div>
    </Paper>
  )
}

// Where along the card's top edge the tail goes: over at the teacher.
function tailAt(beat, wide, roomy) {
  const item = beat.cast.find((c) => c.who === beat.who)
  if (!item || wide) return '50%'
  return `${Math.round(spotFor(item, layoutFor(beat.place, 390, 844), { roomy }).x / 3.9)}%`
}
