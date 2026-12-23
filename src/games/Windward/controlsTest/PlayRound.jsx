import { useCallback, useEffect, useRef, useState } from 'react'
import Button from '../../../components/ui/Button'
import { createRound, guideAt, guideSchedule, planOf } from '../core'
import { createPads, timeOf } from './pads'
import KiteShape from './KiteShape'
import { CONTROL, DIZZY, PLAY, SAFETY, STOP, roundCard } from './copy'

const now = () => performance.now()
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const LINGER_MS = 3000   // pads stay up after the sixth kite: a split breath shows itself just after it

const steps = (parts) => Object.fromEntries(Object.entries(parts).map(([p, ms]) => [p, Math.floor(ms / 500) * 500]))

// A button that answers the touch itself. Phones make no click for a second finger
// while the first is down, so with a thumb on a pad, stop would do nothing.
// Keys and screen readers still arrive as clicks, with no detail.
const onTouch = (act) => ({
  onPointerDown: (e) => { if (e.pointerType !== 'mouse' || e.button === 0) act(e) },
  onClick: (e) => { if (e.detail === 0) act(e) },
})

// One round on screen. `load` is the page's allowance; the parent has checked it.
export default function PlayRound({ control, spec, size, load, onProgress, onDone }) {
  const [round] = useState(() => createRound({ control, spec, size, load }))
  const [view, setView] = useState(() => round.view(0))
  const [held, setHeld] = useState({})
  const [pads] = useState(() => createPads(round, (pad, on) => setHeld((h) => ({ ...h, [pad]: on }))))
  const [still] = useState(calm)                       // the bead steps from part to part, and says the seconds
  const [panel, setPanel] = useState(null)             // null | 'stop' | 'dizzy'
  const heart = spec.kind === 'heart'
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
  const begin = useCallback((e) => { round.begin(timeOf(e)); refresh() }, [round, refresh])
  const press = useCallback((pad, source, kind, e) => { pads.press(pad, source, kind, timeOf(e)); refresh() }, [pads, refresh])
  const release = useCallback((pad, source, e, how) => { pads.release(pad, source, timeOf(e), how); refresh() }, [pads, refresh])
  const startWatch = useCallback(() => setWatch({ state: 'running', from: now(), bead: null }), [])
  // The kite goes first, so a breath cut short by the game is never read as finished.
  const interrupt = useCallback((why) => {
    round.letGo(why, now())
    pads.releaseAll(now())
    setWatch((w) => (w.state === 'running' ? { state: 'before', from: null, bead: null } : w))
    setPanel((p) => p ?? 'stop')
    refresh()
    onProgress(record())
  }, [round, pads, refresh, onProgress, record])
  const dizzy = useCallback(() => {
    round.end('dizzy', now())
    pads.releaseAll(now())
    setPanel('dizzy')
    refresh()
    onProgress(record())
  }, [round, pads, refresh, onProgress, record])
  const carryOn = () => { setPanel(null); title.current?.focus({ preventScroll: true }) }
  const finish = () => { round.end('stop', now()); onDone(record(), 'finish') }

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
      else if (watch.state === 'before') startWatch()
      else if (watch.state === 'done' && !anyHeld) begin(e)
    }
    const up = (e) => {
      for (const pad of ['in', 'out', 'one']) release(pad, `key:${e.code}`, e)
      if (!panel && !own(e) && padFor(e)) e.preventDefault()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [control, panel, watch.state, anyHeld, begin, press, release, interrupt, startWatch])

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

  const padProps = (pad) => ({
    'data-pad': pad,
    className: `wct-pad${held[pad] ? ' is-held' : ''}`,
    'aria-pressed': !!held[pad],
    disabled: watch.state !== 'done',
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* the press still counts */ }
      press(pad, e.pointerId, e.pointerType, e)
    },
    onPointerUp: (e) => release(pad, e.pointerId, e),
    onPointerCancel: (e) => release(pad, e.pointerId, e, { cancelled: true }),
    onLostPointerCapture: (e) => release(pad, e.pointerId, e, { cancelled: true }),
  })

  const waiting = view.state === 'wait'
  const mayBegin = watch.state === 'done' && !anyHeld && (waiting || view.phase === 'rest' || view.phase === 'pause')
  const watching = watch.state === 'running'
  const card = roundCard(spec, size)
  const hint = view.state === 'over' ? PLAY.hint[view.endedBy] ?? ''
    : watch.state !== 'done' ? PLAY.hint.watchBefore
      : view.cue ? PLAY.cue[view.cue]
        : waiting ? (heart && view.used === 0 ? PLAY.hint.watchDone : PLAY.hint.wait)
          : PLAY.hint[view.phase][control] ?? PLAY.hint[view.phase]
  const last = view.last?.ended === 'flown' ? view.last : null
  const parts = still && view.parts ? steps(view.parts) : view.parts ?? last
  const moved = watching ? watch.bead : view.bead
  const bead = still && moved ? { ...moved, through: 1 } : moved
  const phaseWord = view.state === 'over' ? PLAY.ended : watching ? PLAY.bead(bead?.part ?? 'rest') : view.phase ? PLAY.phase[view.phase] : PLAY.wait

  return (
    <main className="wct-play" ref={root}>
      <div className="wct-exits">
        <Button variant="secondary" data-exit className="wct-exit" {...onTouch(() => interrupt('stop'))}>{PLAY.stop}</Button>
        <Button variant="danger" data-exit className="wct-exit" aria-label={PLAY.dizzyLabel} {...onTouch(dizzy)}>{PLAY.dizzy}</Button>
      </div>
      <h1 className="wct-round" ref={title} tabIndex={-1}>
        {card.name} · {CONTROL[control]}
        <span>{PLAY.kite(Math.min(6, view.used + (view.state === 'over' ? 0 : 1)))}</span>
      </h1>
      <KiteShape
        parts={watching ? null : parts}
        whole={!view.parts || view.phase === 'done'}
        plan={spec.kind === 'plan' || watch.state !== 'done' ? plan : null}
        bead={bead}
        parked={(spec.kind === 'plan' && waiting) || watch.state === 'before'}
        label={phaseWord}
      />
      <p className="wct-phase">{phaseWord}{still && bead ? ` · ${PLAY.beadLeft(bead.part, bead.left)}` : ''}</p>
      <p className="wct-hint" role="status">{hint}</p>
      {watch.state === 'done' ? (
        <button
          type="button" data-begin className={`wct-begin${waiting ? ' is-next' : ''}`} aria-disabled={!mayBegin}
          {...onTouch((e) => { if (mayBegin) begin(e) })}
        >
          {view.state === 'kite' ? PLAY.over : PLAY.begin}
        </button>
      ) : (
        <button
          type="button" data-begin className={`wct-begin${watching ? '' : ' is-next'}`} aria-disabled={watching}
          {...onTouch(() => { if (!watching) startWatch() })}
        >
          {watching ? PLAY.watching : PLAY.watch}
        </button>
      )}
      <div className="wct-pads">
        {control === 'one'
          ? <button type="button" {...padProps('one')}>{PLAY.one}</button>
          : (
            <>
              <button type="button" {...padProps('in')}><span aria-hidden="true">↑</span>{PLAY.in}</button>
              <button type="button" {...padProps('out')}><span aria-hidden="true">↓</span>{PLAY.out}</button>
            </>
          )}
      </div>
      {panel && (
        <Panel key={panel} title={panel === 'stop' ? STOP.title : DIZZY.title} onClose={panel === 'stop' ? carryOn : () => onDone(record(), 'dizzy')}>
          {(panel === 'stop' ? [STOP.line, ...SAFETY] : DIZZY.lines).map((l) => <p key={l}>{l}</p>)}
          <div className="wct-actions">
            {panel === 'stop' ? (
              <>
                <Button variant="danger" onClick={dizzy}>{PLAY.dizzy}</Button>
                <Button onClick={carryOn}>{STOP.carryOn}</Button>
                <Button variant="secondary" onClick={finish}>{STOP.finish}</Button>
              </>
            ) : <Button onClick={() => onDone(record(), 'dizzy')}>{DIZZY.next}</Button>}
          </div>
        </Panel>
      )}
    </main>
  )
}

// A browser may close a dialog on a second Esc whatever the page says.
function Panel({ title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => { ref.current.showModal() }, [])
  return (
    <dialog ref={ref} className="ui-modal wct-panel" aria-labelledby="wct-panel-title" onCancel={(e) => e.preventDefault()} onClose={onClose}>
      <h2 id="wct-panel-title">{title}</h2>
      {children}
    </dialog>
  )
}
