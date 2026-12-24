import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createStore, deviceAdapter, newId } from '../../../store'
import GameProvider from '../GameProvider'
import Screen from '../Screen'
import SaveNote from '../SaveNote'
import { createClock } from '../clock'
import { useGame } from '../useGame'
import { STATES, reach } from './states'
import { createPilot } from './pilot'
import './dev.css'

// The developer drawer: ?dev in the address. Its kites live in a store of their own, under
// another name, so a real player's are never touched. The words here are for the people
// making the game.
const OFFSET = 'windward/devclock'
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
const SHORT = { BREAK_S: 2 }

function memory() {
  const m = new Map()
  return { get length() { return m.size }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}

export default function DevGame() {
  const [clock] = useState(() => { const c = createClock(); c.shift(Number(localStorage.getItem(OFFSET)) || 0); return c })
  const [store] = useState(() => createStore({ adapter: deviceAdapter({ newId, scope: 'dev' }), clock: clock.wall }))
  const [quick, setQuick] = useState(false)
  const [visit, setVisit] = useState(0)                // a jump starts the game over
  const live = useRef(null)                            // the round on screen
  const [pilot, setPilot] = useState({ on: false, speed: 1, skill: 0.85, buttons: false })
  const show = useCallback((round) => { live.current = round }, [])
  const dev = useMemo(() => ({ store, clock, show, config: quick ? SHORT : undefined }), [store, clock, show, quick])

  const shiftTo = useCallback((now) => {
    const ms = Math.round(now - Date.now())
    clock.shift(ms)
    localStorage.setItem(OFFSET, String(ms))
  }, [clock])
  const navigate = useNavigate()
  const jump = useCallback((id) => {
    const day = new Date(2027, 0, 4)
    const { facts, now } = reach(id, { start: day.getTime(), tz: zone() })
    const book = createStore({ adapter: deviceAdapter({ storage: memory(), win: null, newId, scope: 'dev' }) })
    facts.forEach((f) => book.add(f))
    shiftTo(now)
    try { sessionStorage.removeItem('windward/run') } catch { /* nothing kept */ }
    store.clear()
    store.importAll(book.exportAll())
    navigate(STATES.find((s) => s.id === id).home ? '/windward?dev' : '/windward/play?dev', { replace: true })
    setVisit((n) => n + 1)
  }, [store, shiftTo, navigate])
  const wait = useCallback((ms) => { shiftTo(clock.wall() + ms); setVisit((n) => n + 1) }, [clock, shiftTo])

  return (
    <GameProvider key={visit} dev={dev}>
      <SaveNote /><Screen />
      <Drawer {...{ jump, wait, quick, setQuick, auto: pilot, setAuto: setPilot, live, clock }} />
    </GameProvider>
  )
}

function Drawer({ jump, wait, quick, setQuick, auto, setAuto, live, clock }) {
  const game = useGame()
  const [open, setOpen] = useState(false)
  const change = useCallback((more) => setAuto((a) => ({ ...a, ...more })), [setAuto])

  useEffect(() => {
    if (!auto.on) { clock.reset(); return undefined }
    const me = createPilot({ clock, skill: auto.skill })
    if (clock.speed !== auto.speed) clock.setSpeed(auto.speed)
    let raf = 0, pressed = 0
    const frame = (now) => {
      raf = requestAnimationFrame(frame)
      me.tick(live.current)
      if (auto.buttons && now - pressed > 700) {
        const main = document.querySelector('[data-decline][aria-pressed="false"], [data-answer="0"]')
          ?? [...document.querySelectorAll('[data-main]:not(:disabled):not([aria-disabled="true"])')].at(-1)
          ?? document.querySelector('.sc .ww-cell--press')          // the picks: any one will do
        if (main) { pressed = now; main.click() }
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [auto, clock, live])

  // For scripts: window.__ww.jump('level2'), .auto({ on: true, speed: 8 }), .game.state
  useEffect(() => {
    window.__ww = { game, jump, wait, auto: change, quick: setQuick, live }
  }, [game, jump, wait, change, setQuick, live])

  const { state, step, view } = game
  return (
    <div className="wwd" data-open={open || undefined}>
      <button type="button" className="wwd-tab" aria-expanded={open} onClick={() => setOpen(!open)}>dev</button>
      {open && (
        <div className="wwd-sheet">
          <p>{view}{view === 'play' && step ? ` · ${step.type} ${step.key ?? step.level ?? ''}` : ''} · {state.career} · six used {state.day.sixUsed} · {new Date(game.now()).toLocaleString()}</p>
          <label>jump to <select value="" onChange={(e) => jump(e.target.value)}><option value="" disabled>a state</option>{STATES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
          <div>
            <button type="button" onClick={() => jump('new')}>clear everything</button>
            <button type="button" onClick={() => wait(24 * 3600000)}>a day later</button>
            <button type="button" onClick={() => wait(11 * 60000)}>11 min later</button>
          </div>
          <label><input type="checkbox" checked={quick} onChange={(e) => setQuick(e.target.checked)} /> 2 s breaks</label>
          <label><input type="checkbox" checked={auto.on} onChange={(e) => change({ on: e.target.checked })} /> the breather plays</label>
          <label><input type="checkbox" checked={auto.buttons} onChange={(e) => change({ buttons: e.target.checked })} /> and presses the main button</label>
          <label>speed <select value={auto.speed} onChange={(e) => change({ speed: Number(e.target.value) })}>{[1, 2, 4, 8, 16].map((n) => <option key={n} value={n}>{n}×</option>)}</select></label>
          <label>kites that fit <select value={auto.skill} onChange={(e) => change({ skill: Number(e.target.value) })}>{[1, 0.85, 0.5, 0].map((n) => <option key={n} value={n}>{n * 100}%</option>)}</select></label>
        </div>
      )}
    </div>
  )
}
