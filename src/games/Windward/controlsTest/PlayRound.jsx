import { useCallback, useEffect, useRef, useState } from 'react'
import { createRound, guideAt, guideSchedule, planOf } from '../core'
import { createPads, timeOf } from './pads'
import { ExitPanel, Exits } from './Exits'
import KiteShape from './KiteShape'
import { CONTROL, PLAY, roundCard } from './copy'

const now = () => performance.now()
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const LINGER_MS = 3000   // pads stay up after the sixth kite: what a one-button split leaves behind comes just after it
const steps = (parts) => Object.fromEntries(Object.entries(parts).map(([p, ms]) => [p, Math.floor(ms / 500) * 500]))

// One round on screen. `load` is the page's allowance; the parent has checked it.
// What a press means is settled in pads.js and core/. Nothing here turns one away.
export default function PlayRound({ control, spec, size, load, onProgress, onDone, onDizzy }) {
  const heart = spec.kind === 'heart'
  const [round] = useState(() => createRound({ control, spec, size, load }))
  const [view, setView] = useState(() => round.view(0))
  const [held, setHeld] = useState({})
  const [pads] = useState(() => {
    const made = createPads(round, (pad, on) => setHeld((h) => ({ ...h, [pad]: on })))
    made.setLive(!heart)
    return made
  })
  const [still] = useState(calm)                       // the bead steps from part to part, and says the seconds
  const [panel, setPanel] = useState(null)             // null | 'stop' | 'dizzy'
  const plan = spec.kind === 'plan' || heart ? planOf(spec.row, size) : null
  const [watch, setWatch] = useState({ state: heart ? 'before' : 'done', from: null, bead: null })
  const root = useRef(null)
  const title = useRef(null)

  const record = useCallback(() => {
    const { log, endedBy, patternedMs } = round.result()
    return { control: round.control, spec: round.spec, size, endedBy, log, patternedMs, by: pads.by() }
  }, [round, pads, size])
  const refresh = useCallback(() => setView(round.view(now())), [round])

  // ── what the person does ──
  const begin = useCallback((e) => {
    if (watch.state === 'before') setWatch({ state: 'running', from: now(), bead: null })
    else pads.begin(timeOf(e))
    refresh()
  }, [pads, refresh, watch.state])
  const press = useCallback((pad, source, kind, e) => { pads.press(pad, source, kind, timeOf(e)); refresh() }, [pads, refresh])
  const release = useCallback((source, e, how) => { pads.release(source, timeOf(e), how); refresh() }, [pads, refresh])
  // The kite goes first, so a breath cut short by the game is never read as finished.
  const interrupt = useCallback((why) => {
    round.letGo(why, now())
    pads.releaseAll(now())
    setWatch((w) => (w.state === 'running' ? { state: 'before', from: null, bead: null } : w))
    setPanel((p) => p ?? 'stop')
    refresh()
    onProgress(record())
  }, [round, pads, refresh, onProgress, record])
  const dizzy = () => {
    round.end('dizzy', now())
    pads.releaseAll(now())
    onDizzy()
    setPanel('dizzy')
    refresh()
    onProgress(record())
  }
  const carryOn = () => { setPanel(null); title.current?.focus({ preventScroll: true }) }
  const finish = () => { round.end('stop', now()); onDone(record(), 'stop') }

  // ── time passes only while something is moving ──
  const moving = view.state === 'kite' || watch.state === 'running'
  useEffect(() => {
    if (!moving) return undefined
    let raf = 0
    const schedule = heart ? guideSchedule(spec.row, size) : null
    const frame = () => {
      const t = now()
      round.advance(t)
      setView(round.view(t))
      setWatch((w) => {
        if (w.state !== 'running') return w
        const bead = guideAt(schedule, t - w.from)
        return bead ? { ...w, bead } : { state: 'done', from: null, bead: null }
      })
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [moving, round, heart, spec.row, size])
  useEffect(() => { pads.setLive(watch.state === 'done') }, [pads, watch.state])

  // Keep each kite as it lands, and move on once the round is over.
  useEffect(() => { if (view.used > 0) onProgress(record()) }, [view.used, onProgress, record])
  const anyHeld = Object.values(held).some(Boolean)
  const over = view.state === 'over' && panel === null
  useEffect(() => {
    if (!over || anyHeld) return undefined
    const id = setTimeout(() => onDone(record(), 'over'), LINGER_MS)
    return () => clearTimeout(id)
  }, [over, anyHeld, onDone, record])

  // ── keys ──
  useEffect(() => {
    const padFor = (e) => {
      if (control === 'one') return e.code === 'Space' ? 'one' : null
      if (e.code === 'ArrowUp') return 'in'
      if (e.code === 'ArrowDown') return 'out'
      return e.code === 'Space' ? e.target.closest?.('[data-pad]')?.dataset.pad ?? null : null
    }
    const own = (e) => e.target.closest?.('[data-exit]')   // stop and dizzy keep their own keys
    const down = (e) => {
      if (panel) return
      if (e.code === 'Escape') { e.preventDefault(); interrupt('stop'); return }
      if (own(e) || e.ctrlKey || e.metaKey || e.altKey) return
      const pad = padFor(e)
      if (!pad && e.code !== 'Enter') return
      e.preventDefault()
      if (e.repeat) return
      if (pad) press(pad, `key:${e.code}`, 'keys', e)
      else begin(e)
    }
    const up = (e) => {
      release(`key:${e.code}`, e)
      if (!panel && !own(e) && padFor(e)) e.preventDefault()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [control, panel, begin, press, release, interrupt])

  // ── the phone's own habits: hidden pages, menus, zoom, scroll, a screen that sleeps ──
  useEffect(() => {
    let lock = null
    let gone = false
    const wake = () => navigator.wakeLock?.request('screen')
      .then((l) => { if (gone) l.release(); else lock = l }).catch(() => {})
    const seen = () => { if (document.hidden) interrupt('hidden'); else wake() }
    const blur = () => { if (pads.heldByKey()) interrupt('hidden') }   // its key-up will never arrive
    wake()
    document.addEventListener('visibilitychange', seen)
    window.addEventListener('blur', blur)
    return () => {
      gone = true
      lock?.release().catch(() => {})
      document.removeEventListener('visibilitychange', seen)
      window.removeEventListener('blur', blur)
    }
  }, [interrupt, pads])
  useEffect(() => {
    const el = root.current
    const no = (e) => e.preventDefault()
    const noTouch = (e) => { if (!e.target.closest('dialog')) e.preventDefault() }
    const events = [['contextmenu', no], ['selectstart', no], ['gesturestart', no], ['dblclick', no], ['touchstart', noTouch], ['touchmove', noTouch]]
    events.forEach(([type, fn]) => el.addEventListener(type, fn, { passive: false }))
    document.documentElement.classList.add('wct-playing')
    title.current?.focus({ preventScroll: true })
    return () => {
      events.forEach(([type, fn]) => el.removeEventListener(type, fn))
      document.documentElement.classList.remove('wct-playing')
    }
  }, [])

  const watching = watch.state === 'running'
  const padProps = (pad) => ({
    type: 'button',
    'data-pad': pad,
    className: `wct-pad${held[pad] ? ' is-held' : ''}`,
    'aria-pressed': !!held[pad],
    'aria-disabled': watch.state !== 'done',
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* the press still counts */ }
      press(pad, e.pointerId, e.pointerType, e)
    },
    // The pointer stays with the pad it landed on, so ask what is under it now.
    onPointerMove: (e) => {
      const under = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-pad]')?.dataset.pad
      if (under && pads.slide(e.pointerId, under, timeOf(e))) refresh()
    },
    onPointerUp: (e) => release(e.pointerId, e),
    onPointerCancel: (e) => release(e.pointerId, e, 'cancelled'),
    onLostPointerCapture: (e) => release(e.pointerId, e, 'cancelled'),
  })

  const waiting = view.state === 'wait' || view.phase === 'done'
  const mayBegin = watch.state === 'done' ? view.beginIs !== null && !anyHeld : !watching
  const card = roundCard(spec, size)
  const hint = view.state === 'over' ? PLAY.hint[view.endedBy] ?? ''
    : watch.state !== 'done' ? PLAY.hint.watchBefore
      : waiting ? (heart && view.used === 0 && !view.phase ? PLAY.hint.watchDone : PLAY.hint.wait)
        : PLAY.hint[view.phase][control] ?? PLAY.hint[view.phase]
  const last = view.last?.ended === 'flown' ? view.last : null
  const parts = still && view.parts ? steps(view.parts) : view.parts ?? last
  const moved = watching ? watch.bead : view.bead
  const bead = still && moved ? { ...moved, through: 1 } : moved
  const phaseWord = view.state === 'over' ? PLAY.ended : watching ? PLAY.bead(bead?.part ?? 'rest') : view.phase ? PLAY.phase[view.phase] : PLAY.wait
  // The button says when to press it: a kite starts where an out-breath ends.
  const beginWhen = watch.state !== 'done' || !mayBegin ? null : view.beginIs === 'over' ? PLAY.overWhen : PLAY.beginWhen
  const beginWord = watching ? PLAY.watching : watch.state === 'before' ? PLAY.watch : view.beginIs === 'over' ? PLAY.over : PLAY.begin

  return (
    <main className="wct-play" ref={root}>
      <Exits onStop={() => interrupt('stop')} onDizzy={dizzy} />
      <h1 className="wct-round" ref={title} tabIndex={-1}>
        {card.name} · {CONTROL[control]}
        <span>{PLAY.kite(Math.min(6, view.used + (view.state === 'over' ? 0 : 1)))}</span>
      </h1>
      <KiteShape
        parts={watching ? null : parts}
        whole={!view.parts || view.phase === 'done'}
        plan={spec.kind === 'plan' || watch.state !== 'done' ? plan : null}
        bead={bead}
        parked={(spec.kind === 'plan' && view.state === 'wait') || watch.state === 'before'}
        label={phaseWord}
      />
      <p className="wct-phase">{phaseWord}{still && bead ? ` · ${PLAY.beadLeft(bead.part, bead.left)}` : ''}</p>
      <p className="wct-hint">{hint}</p>
      <p className="wct-cue" role="status">{watch.state === 'done' && view.cue ? PLAY.cue[view.cue] : ''}</p>
      <button
        type="button" data-begin aria-disabled={!mayBegin}
        className={`wct-begin${mayBegin && (waiting || watch.state === 'before') ? ' is-next' : ''}`}
        onPointerDown={(e) => { if (e.pointerType !== 'mouse' || e.button === 0) begin(e) }}
        onClick={(e) => { if (e.detail === 0) begin(e) }}
      >
        {beginWord}{beginWhen && <span> {beginWhen}</span>}
      </button>
      <div className="wct-pads">
        {control === 'one'
          ? <button {...padProps('one')}>{PLAY.one}</button>
          : (
            <>
              <button {...padProps('in')}><span aria-hidden="true">↑</span>{PLAY.in}</button>
              <button {...padProps('out')}><span aria-hidden="true">↓</span>{PLAY.out}</button>
            </>
          )}
      </div>
      <ExitPanel open={panel} onDizzy={dizzy} onCarryOn={carryOn} onFinish={finish} onResults={() => onDone(record(), 'dizzy')} />
    </main>
  )
}
