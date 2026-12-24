// One six-kite round on a scene: by real presses on the event's own time, or played
// back from the synthetic breather. The lines are placeholders for the writer.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Stage from './Stage.jsx'
import { planFor, createRun, pastRounds } from './player.js'
import { traitsOf, flightWord } from './flight.js'
import './play.css'

const FLIGHT = {
  tail: 'a long tail. it swings slowly.',
  hang: 'it hangs nearly still.',
  climb: 'it climbs high and nods.',
  drift: 'it wanders wide.',
  steady: 'it sits steady on its line. in and out were alike.',
  square: 'a square sail. all four sides were alike.',
  streamer: 'let go early. it goes up as a streamer.',
}
const PHASE = { rest: 'resting. breathe in when you are ready.', in: 'breathing in', pause: 'pausing', out: 'breathing out', done: '' }
const KEYS = { ArrowUp: 'in', i: 'in', ArrowDown: 'out', o: 'out' }
export default function RoundPlay({ proto, shape, auto, speed, wind, still, hour }) {
  const [run] = useState(() => createRun({ shape, auto, speed }))
  const [scene] = useState(() => proto.round({ wind, still, hour, earlier: pastRounds(4) }))
  const [view, setView] = useState(() => run.round.view(0))
  const [held, setHeld] = useState({})
  const [word, setWord] = useState(null)
  const seen = useRef({ used: 0, over: false, key: '' })
  const plan = useMemo(() => planFor(shape), [shape])
  const { round } = run

  const draw = useCallback((ctx, box, ms) => {
    const t = run.time(ms)
    run.pump(t)
    const v = round.view(t)
    const s = seen.current
    if (s.used < v.used) {
      const kites = round.result().kites
      for (; s.used < v.used; s.used++) {
        scene.kiteDone(kites[s.used], ms / 1000)
        setWord(flightWord(traitsOf(kites[s.used])))
      }
    }
    if (v.state === 'over' && !s.over) { s.over = true; scene.roundDone(ms / 1000) }
    scene.draw(ctx, box, ms / 1000, { open: v.state === 'kite', parts: v.parts, plan, bead: v.bead })
    const key = `${v.state}|${v.phase}|${v.used}|${v.beginIs}`
    if (key !== s.key) { s.key = key; setView(v) }
  }, [run, round, scene, plan])

  // Real presses, on the event's own time.
  const begin = useCallback((e) => { if (!auto) round.begin(e.timeStamp) }, [round, auto])
  const press = useCallback((pad, e) => { if (auto) return; round.press(pad, e.timeStamp); setHeld((h) => ({ ...h, [pad]: true })) }, [round, auto])
  const release = useCallback((pad, e) => { if (auto) return; round.release(pad, e.timeStamp); setHeld((h) => ({ ...h, [pad]: false })) }, [round, auto])
  useEffect(() => {
    if (auto) return undefined
    const down = (e) => {
      if (e.repeat || e.target.closest?.('select, input, canvas')) return
      if (KEYS[e.key]) { e.preventDefault(); press(KEYS[e.key], e) }
      else if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest?.('button')) { e.preventDefault(); begin(e) }
    }
    const up = (e) => { if (KEYS[e.key]) release(KEYS[e.key], e) }
    const hide = () => {
      if (!document.hidden) return
      const t = performance.now()
      round.letGo('hidden', t); round.release('in', t); round.release('out', t)
      setHeld({})
    }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up)
    document.addEventListener('visibilitychange', hide)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); document.removeEventListener('visibilitychange', hide) }
  }, [auto, begin, press, release, round])

  const over = view.state === 'over'
  const line = over ? proto.over
    : view.state === 'kite' ? PHASE[view.phase]
      : view.used === 0 ? (auto ? 'the breather is about to begin.' : 'press begin at the end of an out-breath.')
        : proto.id === 'ridge' ? 'a new stretch of the ridge.' : FLIGHT[word] ?? ''
  const down = (pad) => (auto ? view.phase === pad : !!held[pad])
  const pad = (id, text, hint) => (
    <button
      type="button" className="wwp-pad" data-pad={id} data-held={down(id) || undefined} disabled={auto || over} aria-pressed={down(id)}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); press(id, e) }}
      onPointerUp={(e) => release(id, e)} onPointerCancel={(e) => release(id, e)} onLostPointerCapture={(e) => release(id, e)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <b>{text}</b><small>{hint}</small>
    </button>
  )
  return (
    <section className="wwp-play" data-state={view.state} data-used={view.used}>
      <Stage draw={draw} still={still} scene={scene} label={`${proto.name}. kite ${Math.min(view.used + 1, 6)} of six.`} />
      <p className="wwp-line" aria-live="polite">{line}</p>
      <div className="wwp-pads">
        <button type="button" className="wwp-begin" data-begin disabled={auto || view.beginIs === null} onPointerDown={begin}>
          {view.beginIs === 'over' ? 'start this kite over' : 'begin'}<small>at the end of an out-breath · enter</small>
        </button>
        {pad('in', 'breathe in', 'hold · ↑ or i')}
        {pad('out', 'breathe out', 'hold · ↓ or o')}
      </div>
    </section>
  )
}
