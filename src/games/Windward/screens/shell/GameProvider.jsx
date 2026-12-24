import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { createStamp, derive, fact, factsFromAir, finishStep } from '../../career'
import { openStore, newId } from '../../store'
import { createSound } from '../../sound'
import { CONTROLS, RECOMMENDED } from '../../controls'
import { say } from '../../words'
import { phoneStill, watchPhone } from '../../look'
import { GameContext } from './useGame'
import { createClock } from './clock'
import { createCorrections, createNotes } from './guard'
import { advance, begin, factsFor, settingsOf } from './flow'
import { ALWAYS, isView } from './registry'

const BASE = '/windward'
const RUN_KEY = 'windward/run'
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
const kept = () => { try { return JSON.parse(sessionStorage.getItem(RUN_KEY)) } catch { return null } }
const keep = ({ mode, from }) => { try { sessionStorage.setItem(RUN_KEY, JSON.stringify({ mode, from })) } catch { /* only for a reload */ } }

// One sound for the page. React may mount this twice in a row while developing.
let speaker = null
let leaving = 0
function takeSound() { clearTimeout(leaving); return (speaker ??= createSound()) }
function leaveSound() { speaker?.stop(); leaving = setTimeout(() => { speaker?.close(); speaker = null }, 1000) }

// dev: null, or { store, clock, config } from the developer drawer.
export default function GameProvider({ dev = null, children }) {
  const store = dev?.store ?? openStore()
  const [clock] = useState(() => dev?.clock ?? createClock())
  const facts = useSyncExternalStore(store.subscribe, store.facts)
  const status = useSyncExternalStore(store.subscribe, store.status)
  const config = dev?.config

  // guarded: a dizzy press would outlive a reload. If not, no planned round may begin.
  const look = useCallback(() => derive(store.facts(), {
    now: dev ? clock.wall() : store.now(), tz: zone(), config, unread: store.unread(), guarded: !store.status().unguarded,
  }), [store, clock, dev, config])
  const [tick, setTick] = useState(0)
  const state = useMemo(() => { void facts; void status; void tick; return look() }, [look, facts, status, tick])
  const settings = useMemo(() => settingsOf(state), [state])

  // ── writing ──
  // The newest fact a sound clock wrote, so that a clock set back cannot put a new one before it.
  const [newest] = useState(() => ({ at: 0 }))
  useEffect(() => { newest.at = state.latest }, [newest, state.latest])
  const [stamp] = useState(() => createStamp({ now: () => (dev ? clock.wall() : store.now()), tz: zone, newId, latest: () => newest.at }))
  const [guard] = useState(() => ({ clock: createCorrections(), air: createNotes(), mine: 0 }))
  const add = useCallback((what, data) => {
    const f = typeof what === 'string' ? fact[what](stamp(), data) : { ...stamp(), ...what }
    store.add(f)
    guard.mine++
    return f
  }, [store, stamp, guard])
  // A clock that was wrong is put on record once, before anything else (F2).
  // Never in a circle, whatever the career goes on to say.
  useEffect(() => { if (guard.clock.due(state.clock, store.facts().length - guard.mine)) add('clock', state.clock) }, [state.clock, add, guard, store])
  // A kite that was in the air when a page died. Only the tab that holds the sky may ask (F7).
  const settleAir = useCallback(() => {
    const note = store.air()
    if (guard.air.due(note)) factsFromAir(stamp, note, look()).forEach((f) => { store.add(f); guard.mine++ })
    store.setAir(null)
  }, [stamp, store, look, guard])
  const set = useCallback((name, value) => add('setting', { name, value }), [add])

  // ── where we are ──
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const asked = pathname.slice(BASE.length).split('/').filter(Boolean)[0] ?? ''
  const args = useMemo(() => Object.fromEntries([...new URLSearchParams(search)].filter(([k]) => k !== 'dev')), [search])
  const view = asked === 'play' ? 'play' : !state.met ? (ALWAYS.includes(asked) ? asked : 'play') : isView(asked) ? asked : 'home'
  const go = useCallback((to, more = {}, { replace = false } = {}) => {
    const q = new URLSearchParams(Object.entries(more).filter(([, v]) => v !== undefined && v !== null))
    if (dev) q.set('dev', '')
    const path = to === 'home' ? BASE : `${BASE}/${to}`
    navigate(q.size ? `${path}?${q}` : path, { replace })
  }, [navigate, dev])
  // The address says "play" while playing, so that meeting the kite-maker does not send you home.
  useEffect(() => { if (view === 'play' && asked !== 'play') go('play', {}, { replace: true }) }, [view, asked, go])

  // ── playing ──
  const fresh = useCallback((run) => ({ from: null, n: 0, ...run, ...advance(look(), run) }), [look])
  const [run, setRun] = useState(() => {
    const was = kept()
    return fresh(state.met && was ? was : { mode: 'today' })
  })
  useEffect(() => keep(run), [run])
  const { step } = run
  const leave = useCallback((from) => {
    setRun((r) => ({ ...r, step: null, pending: null }))
    go(from?.view ?? 'home', from?.args, { replace: true })
  }, [go])
  const next = useCallback(() => {
    // The closing scenes end a sitting: home opens (R18).
    const to = ['closing', 'ending', 'relayed'].includes(run.step?.type) ? { step: null } : advance(look(), run)
    if (to.step) setRun({ ...run, ...to, carded: run.carded && !!run.pending, n: run.n + 1 })
    else leave(run.from)
  }, [look, run, leave])
  const answer = useCallback((choice, more) => { factsFor(run.step, choice, more).forEach((f) => add(f)); next() }, [run, add, next])
  const start = useCallback((picked, { carded = false } = {}) => {
    const from = view === 'play' ? run.from : { view, args }
    setRun({ mode: 'one', from, carded, n: run.n + 1, ...begin(look(), picked) })
    if (view !== 'play') go('play')
  }, [view, args, run, look, go])
  const fly = useCallback(() => { add('fly'); setRun({ ...fresh({ mode: 'today' }), n: run.n + 1 }); go('play') }, [add, fresh, run, go])
  const back = useCallback(() => leave(run.from), [leave, run])
  const finish = useCallback(() => {
    const to = finishStep(look())
    if (to.type === 'home') leave(null)
    else setRun({ ...run, mode: 'one', from: null, step: to, pending: null, n: run.n + 1 })
  }, [look, leave, run])
  // After "dizzy or short of air": home, or in the first session the page to rest on. Nothing
  // that was going on carries on.
  const rest = useCallback(() => {
    if (look().met) { leave(null); return }
    setRun((r) => ({ ...fresh({ mode: 'today' }), n: r.n + 1 }))
    go('play', {}, { replace: true })
  }, [look, leave, fresh, go])
  // Everything was cleared, here or in another tab: the game starts over at its landing.
  const restart = useCallback(() => {
    try { sessionStorage.removeItem(RUN_KEY) } catch { /* nothing was kept */ }
    setRun((r) => ({ ...fresh({ mode: 'today' }), n: r.n + 1 }))
    go('play', {}, { replace: true })
  }, [fresh, go])
  const emptied = facts.length === 0 && !!step && step.type !== 'welcome'
  useEffect(() => { if (emptied) restart() }, [emptied, restart])
  // A round left by "back" in the browser is put away: "forward" goes on with it, and never
  // opens its card again (X3).
  useEffect(() => { if (view !== 'play' && step && look().open) setRun((r) => ({ ...r, step: null, pending: null })) }, [view, step, look])
  // "forward", into a run that has ended or a round that was put away.
  useEffect(() => {
    if (view !== 'play' || step) return undefined
    const { open } = look()
    const again = (r) => (r.step ? r : { ...r, ...fresh({ mode: 'today' }), ...(open && { mode: r.mode, from: r.from, carded: false }), n: r.n + 1 })
    const wait = setTimeout(() => setRun(again), open ? 0 : 400)
    return () => clearTimeout(wait)
  }, [view, step, fresh, look])

  // ── the time of day: look again when the page comes back, and now and then ──
  useEffect(() => {
    const again = () => { if (!document.hidden) setTick((n) => n + 1) }
    const every = setInterval(again, 30000)
    document.addEventListener('visibilitychange', again)
    return () => { clearInterval(every); document.removeEventListener('visibilitychange', again) }
  }, [])

  // ── sound ──
  const [sound] = useState(takeSound)
  useEffect(() => { takeSound(); return leaveSound }, [])
  const soundOn = settings.sound === true
  useEffect(() => { sound.set({ on: soundOn, bells: settings.bells, bed: settings.breeze }) }, [sound, soundOn, settings.bells, settings.breeze])
  useEffect(() => {
    // Only a press may start the sound.
    const press = () => { if (soundOn && !sound.state().started) sound.unlock() }
    const kinds = ['pointerup', 'keydown', 'click']
    kinds.forEach((k) => window.addEventListener(k, press))
    return () => kinds.forEach((k) => window.removeEventListener(k, press))
  }, [sound, soundOn])

  // Less motion: the player's setting or the phone's. One mark on the page, which every
  // animation in shell.css and look/ obeys, and `still` for what is drawn by script (X8).
  const wish = useSyncExternalStore(watchPhone, phoneStill)
  const still = settings.motion || wish
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-still', still)
    return () => document.documentElement.removeAttribute('data-still')
  }, [still])

  const game = useMemo(() => ({
    state, look, now: () => (dev ? clock.wall() : store.now()), clock,
    view, args, go, step, run: run.n, picked: run.mode === 'one', carded: !!run.carded,
    add, set, settleAir, answer, next, start, fly, back, finish, rest, restart,
    say, sound, settings,
    controlId: CONTROLS[settings.control] ? settings.control : RECOMMENDED,
    still,
    saveProblem: status.safe ? null : status, store, dev,
  }), [state, look, clock, store, view, args, go, step, run.n, run.mode, run.carded, add, set, settleAir, answer, next, start, fly, back, finish, rest, restart, sound, still, settings, status, dev])
  return <GameContext.Provider value={game}>{children}</GameContext.Provider>
}
