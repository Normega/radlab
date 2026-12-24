import { useCallback, useEffect, useRef, useState } from 'react'
import { createRound } from '../core'
import { CONTROLS } from '../controls'
import Kite from './Kite'
import { DizzyPanel, Exits, StopPanel } from './Exits'
import { PLAY, ROUND, STOP } from './copy'

const now = () => performance.now()
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const LINGER_MS = 1500
const BREATH_CUES = ['slowDown', 'air', 'airSmall', 'slower']

// One round, with whichever control. onBegun: its first press. onKite: one
// has closed. onDone(result, view). These three keep their identity between renders.
export default function Play({ id, spec, size, load, onBegun, onKite, onDone, onDizzy }) {
  const { Pads, wrap } = CONTROLS[id]
  const [round] = useState(() => wrap(createRound({ spec, size, control: 'two', load })))
  const [view, setView] = useState(() => round.view(0))
  const [panel, setPanel] = useState(null)             // null | 'stop' | 'noKites' | 'dizzy'
  const [still] = useState(calm)                       // the bead steps from part to part, and says the seconds
  const root = useRef(null)
  const title = useRef(null)
  const refresh = useCallback(() => setView(round.view(now())), [round])

  const stop = useCallback((why) => { round.letGo(why, now()); setPanel((p) => p ?? (why === 'noKites' ? why : 'stop')); refresh() }, [round, refresh])
  const dizzy = () => { round.end('dizzy', now()); onDizzy(); setPanel('dizzy'); refresh() }
  const done = useCallback(() => onDone(round.result(), round.view(now())), [onDone, round])

  useEffect(() => {
    if (panel) return undefined
    let raf = 0
    const frame = () => {
      const t = now()
      round.advance(t)
      const next = round.view(t)
      setView(next)
      if (next.paused) { stop('noKites'); return }     // six goes in a row with no kite
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [round, panel, stop])

  const { begun } = view
  useEffect(() => { if (begun) onBegun() }, [begun, onBegun])
  useEffect(() => { if (view.used) onKite() }, [view.used, onKite])
  const over = view.state === 'over' && !panel
  useEffect(() => {
    if (!over) return undefined
    const wait = setTimeout(done, LINGER_MS)
    return () => clearTimeout(wait)
  }, [over, done])

  // Hold the page still, keep the screen awake, and stop when the page is hidden.
  useEffect(() => {
    const el = root.current
    const no = (e) => { if (e.cancelable && !e.target.closest('dialog')) e.preventDefault() }
    const habits = ['contextmenu', 'touchmove', 'gesturestart', 'dblclick']
    habits.forEach((type) => el.addEventListener(type, no, { passive: false }))
    document.documentElement.classList.add('wwl-playing')
    title.current?.focus({ preventScroll: true })
    let lock = null
    let gone = false
    const wake = () => navigator.wakeLock?.request('screen')
      .then((l) => { if (gone) l.release(); else lock = l }).catch(() => {})
    const seen = () => { if (document.hidden) stop('hidden'); else wake() }
    const key = (e) => { if (e.code === 'Escape' && !e.target.closest?.('dialog')) { e.preventDefault(); stop('stop') } }
    wake()
    document.addEventListener('visibilitychange', seen)
    window.addEventListener('keydown', key)
    return () => {
      gone = true
      lock?.release().catch(() => {})
      habits.forEach((type) => el.removeEventListener(type, no))
      document.documentElement.classList.remove('wwl-playing')
      document.removeEventListener('visibilitychange', seen)
      window.removeEventListener('keydown', key)
    }
  }, [stop])

  const own = spec.kind === 'own'
  const { bead } = view
  const phase = view.state === 'over' ? PLAY.over : view.phase ? PLAY.phase[view.phase]
    : view.joining ? PLAY.joining : PLAY.wait[id] ?? PLAY.wait.other
  const parts = view.parts ?? (view.last?.ended === 'flown' ? view.last : null)
  const cue = view.cue === 'air' && view.size === 'small' ? 'airSmall' : view.cue
  const hint = BREATH_CUES.includes(cue) || cue === 'letGo' ? PLAY.cue[cue]
    : view.tip ? PLAY.tip(id, view.tip)
      : view.howTo ? PLAY.howTo[id]
        : cue ? PLAY.cue[cue] : view.state === 'wait' && !view.joining ? PLAY.hint[id] : ''
  const smaller = () => { round.setSize(view.size === 'full' ? 'medium' : 'small', now()); setPanel(null) }
  return (
    <main className="wwl-play" data-screen="play" ref={root}>
      <Exits onStop={() => stop('stop')} onDizzy={dizzy} />
      <h1 ref={title} tabIndex={-1}>
        {ROUND[own ? 'own' : 'even'].name}
        <span>{PLAY.kite(Math.min(6, view.used + (view.state === 'over' ? 0 : 1)))}</span>
      </h1>
      <Kite
        parts={parts} whole={!view.parts || view.phase === 'done'} plan={view.plan} active={view.phase}
        bead={still && bead ? { ...bead, through: 1 } : bead} parked={!own && view.state === 'wait'} label={phase}
      />
      <p className="wwl-phase">{phase}{bead && <span> · {PLAY.bead(bead.part, still ? bead.left : null)}</span>}</p>
      <p className="wwl-hint" role="status">{hint}</p>
      <Pads round={round} live={!panel && view.state !== 'over'} now={now} onChange={refresh} />
      {(panel === 'stop' || panel === 'noKites') && (
        <StopPanel
          note={panel === 'noKites' ? PLAY.howTo[id] : null}
          onDizzy={dizzy} onGoOn={() => setPanel(null)} endWord={STOP.end}
          onSmaller={!own && view.size !== 'small' && view.state !== 'over' ? smaller : null}
          onEnd={() => { round.end('stop', now()); done() }}
        />
      )}
      {panel === 'dizzy' && <DizzyPanel onClose={done} />}
    </main>
  )
}
