// /dev/windward-kites: three answers to "what does a kite do once it is made", on the
// same six-kite round, by real presses or played by the synthetic breather. Nothing is
// stored or sent. The lines here are placeholders for the writer (todo.play.*).

import { lazy, useCallback, useMemo, useState } from 'react'
import Stage from './Stage.jsx'
import RoundPlay from './RoundPlay.jsx'
import { KiteAfter, RoundEnd, HomeSky } from './Sky.jsx'
import { SHAPES, shapeOf, pastRounds, flyOnce } from './player.js'
import { createLetGo } from './scenes/letgo.js'
import { createTrainScene } from './scenes/train.js'
import { createRidge } from './scenes/ridge.js'
import { createSky, createTrainHome, createRidgeHome } from './scenes/sky.js'
import './play.css'

const PROTOS = [
  {
    id: 'letgo', name: 'a · let go',
    what: 'each kite is let go and flies as it was made: a long out-breath gives a long slow tail, a wide pause hangs. nothing is asked until the six are up; then a finger may lean them.',
    round: createLetGo, home: createSky,
    over: 'six kites up. drag across the sky to lean them, or leave them to the wind.',
  },
  {
    id: 'train', name: 'b · train',
    what: 'the kites join one line. between breaths, and after the round, a finger may lead it; left alone it follows the wind.',
    round: createTrainScene, home: createTrainHome,
    over: 'lead the train with a finger, or leave it to the wind.',
  },
  {
    id: 'ridge', name: 'c · ridge',
    what: 'each breath is torn into a stretch of ridge line. six make the nearest hill at home. nothing flies and nothing is steered.',
    round: createRidge, home: createRidgeHome,
    over: 'today\'s ridge is the nearest hill.',
  },
  {
    id: 'pick', name: 'to use',
    what: 'the recommendation, as the three parts the screens will use: after a kite, after a round, and the home sky.',
  },
]
const WINDS = [
  { id: 'light', label: 'a light wind', dir: 1, strength: 0.4, gust: 0.15, phase: 0.6 },
  { id: 'steady', label: 'a steady wind', dir: 1, strength: 0.75, gust: 0.3, phase: 2.1 },
  { id: 'gusty', label: 'a gusty wind', dir: 1, strength: 0.95, gust: 1, phase: 4 },
  { id: 'west', label: 'wind from the other side', dir: -1, strength: 0.65, gust: 0.5, phase: 1.2 },
]
const HOURS = ['morning', 'noon', 'overcast', 'dusk', 'night']
const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function Home({ proto, wind, still, count, hour }) {
  const [scene] = useState(() => proto.home({ wind, still, hour, rounds: pastRounds(count) }))
  const draw = useCallback((ctx, box, ms) => scene.draw(ctx, box, ms / 1000), [scene])
  return (
    <section className="wwp-play">
      <Stage draw={draw} still={still} scene={scene} label={`${proto.name}. home after ${count} rounds.`} />
      <p className="wwp-line">home after {count} {count === 1 ? 'round' : 'rounds'}.</p>
    </section>
  )
}

// The packaged parts, as the screens would use them.
function Pick({ wind, still, hour }) {
  const [six] = useState(() => flyOnce(shapeOf('mixed'), 3).kites)
  const [rounds] = useState(() => pastRounds(12))
  const [n, setN] = useState(0)
  const kites = useMemo(() => six.slice(0, n), [six, n])
  return (
    <div className="wwp-pick">
      <figure>
        <div className="wwp-box"><KiteAfter kites={kites} wind={wind} still={still} hour={hour} backdrop /></div>
        <figcaption>
          <code>{'<KiteAfter kites wind making />'}</code>
          <button type="button" className="wwp-btn" onClick={() => setN((v) => (v >= 6 ? 0 : v + 1))}>{n >= 6 ? 'clear the sky' : 'finish a kite'}</button>
        </figcaption>
      </figure>
      <figure>
        <div className="wwp-box"><RoundEnd kites={six} wind={wind} still={still} hour={hour} backdrop /></div>
        <figcaption><code>{'<RoundEnd kites wind />'}</code> drag to lean the six</figcaption>
      </figure>
      <figure>
        <div className="wwp-box"><HomeSky rounds={rounds} wind={wind} still={still} hour={hour} backdrop /></div>
        <figcaption><code>{'<HomeSky rounds wind />'}</code> twelve rounds</figcaption>
      </figure>
    </div>
  )
}

const read = () => {
  const q = new URLSearchParams(window.location.search)
  return {
    proto: PROTOS.some((p) => p.id === q.get('proto')) ? q.get('proto') : 'letgo',
    view: q.get('view') === 'home' ? 'home' : 'round',
    shape: shapeOf(q.get('shape')).id,
    wind: WINDS.some((w) => w.id === q.get('wind')) ? q.get('wind') : 'steady',
    hour: HOURS.includes(q.get('hour')) ? q.get('hour') : 'morning',
    auto: q.get('auto') === '1',
    speed: Number(q.get('speed')) || 1,
    count: Number(q.get('rounds')) || 8,
    still: q.get('still') === '1' || prefersStill(),
    go: 0,
  }
}

// Until the bench has a route of its own, ?bench=1 shows it here.
const Bench = lazy(() => import('./bench/Bench.jsx'))

export default function Kites() {
  return new URLSearchParams(window.location.search).get('bench') === '1' ? <Bench /> : <KitesPage />
}

function KitesPage() {
  const [s, setS] = useState(read)
  const set = (patch) => setS((old) => ({ ...old, ...patch, go: old.go + 1 }))
  const proto = PROTOS.find((p) => p.id === s.proto)
  const wind = WINDS.find((w) => w.id === s.wind)
  const shape = shapeOf(s.shape)
  const toggle = (on, text, patch) => <button type="button" className="wwp-btn" aria-pressed={on} onClick={() => set(patch)}>{text}</button>
  return (
    <main className="ww wwp" data-screen="kites">
      <header>
        <h1>what a kite does once it is made</h1>
        <p className="wwp-note">a prototype page. nothing is stored or sent.</p>
      </header>
      <div className="wwp-row" role="group" aria-label="which answer">
        {PROTOS.map((p) => <span key={p.id}>{toggle(p.id === s.proto, p.name, { proto: p.id })}</span>)}
      </div>
      <p className="wwp-what">{proto.what}</p>
      {proto.id === 'pick' ? <Pick key={s.go} wind={wind} still={s.still} hour={s.hour} />
        : s.view === 'home' ? <Home key={s.go} proto={proto} wind={wind} still={s.still} count={s.count} hour={s.hour} />
          : <RoundPlay key={s.go} proto={proto} shape={shape} auto={s.auto} speed={s.speed} wind={wind} still={s.still} hour={s.hour} />}
      <div className="wwp-row wwp-opts">
        {proto.id !== 'pick' && (
          <span role="group" aria-label="what to show">
            {toggle(s.view === 'round', 'a round', { view: 'round' })}
            {toggle(s.view === 'home', 'home', { view: 'home' })}
          </span>
        )}
        {proto.id !== 'pick' && s.view === 'round' && (
          <>
            <label>round <select value={s.shape} onChange={(e) => set({ shape: e.target.value })}>{SHAPES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
            {toggle(s.auto, 'play it for me', { auto: !s.auto })}
            {s.auto && toggle(s.speed > 1, 'three times as fast', { speed: s.speed > 1 ? 1 : 3 })}
          </>
        )}
        {proto.id !== 'pick' && s.view === 'home' && (
          <label>after <select value={s.count} onChange={(e) => set({ count: Number(e.target.value) })}>{[1, 3, 8, 30].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'round' : 'rounds'}</option>)}</select></label>
        )}
        <label>wind <select value={s.wind} onChange={(e) => set({ wind: e.target.value })}>{WINDS.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}</select></label>
        <label>hour <select value={s.hour} onChange={(e) => set({ hour: e.target.value })}>{HOURS.map((h) => <option key={h} value={h}>{h}</option>)}</select></label>
        {toggle(s.still, 'still version', { still: !s.still })}
        {proto.id !== 'pick' && s.view === 'round' && <button type="button" className="wwp-btn" onClick={() => set({})}>start again</button>}
      </div>
    </main>
  )
}
