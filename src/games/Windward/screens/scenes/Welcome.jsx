import { useEffect, useRef, useState } from 'react'
import { Card, InkButton, Paper, paper, tokens } from '../../look'
import { say } from '../../words'
import { useGame } from '../shell/useGame'
import Unwell from '../shell/Unwell.jsx'
import Baked from './Baked.jsx'
import Stage from './Stage.jsx'
import { talkVars, useWide } from './Story.jsx'
import './scenes.css'

// F1. One line and one button; then the notice on the shed door, in two sheets: who should
// not play and where not to, by themselves, then what to do when dizzy, and the sound.
const KITE = [{ key: 'one', parts: { rest: 700, in: 3600, pause: 900, out: 4600 }, colour: 'rose' }]
const HILL = { place: 'home', scene: { total: 0, calm: null, lively: null, board: 'cloth', chart: 0 }, cast: [], things: [{ name: 'sky', kites: KITE, spot: 'all', low: 0.34 }] }

export default function Welcome() {
  const { answer, set, sound, still } = useGame()
  const [sheet, setSheet] = useState(0)
  if (sheet === 0) return <Landing onGo={() => { sound?.play?.('slide'); setSheet(1) }} still={still} />
  if (sheet === 1) return <Who key="who" still={still} onGo={() => setSheet(2)} />
  const go = (on) => {
    set('sound', on)
    sound?.set?.({ on })
    if (on) { sound?.unlock?.(); sound?.play?.('pin') }
    answer('go')
  }
  return <Notice key="notice" still={still} onGo={go} />
}

function Landing({ onGo, still }) {
  const wide = useWide()
  return (
    <Paper as="main" hour="morning" className={`sc sc-landing ${wide ? 'sc--wide' : 'sc--tall'} ${still ? 'sc--still' : ''}`} style={{ '--ww-page': tokens.stocks.morning.land[3], ...(wide && talkVars('shed')) }}>
      <Unwell />
      <Stage beat={HILL} still={still} />
      <div className="sc-front">
        <Card className="sc-card" lift seed="landing" as="section">
          <h1 className="sc-title">{say('app.title')}</h1>
          <p className="ww-body">{say('land.lead')}</p>
          <div className="sc-buttons"><InkButton big wide data-main data-choice="fly" onClick={onGo}>{say('land.go')}</InkButton></div>
          <p className="ww-small ww-quiet sc-small">{say('land.note')}</p>
        </Card>
      </div>
    </Paper>
  )
}

// A sheet pinned to the shed door. Focus goes to its title; a second tap from the page
// before does not reach its buttons. go: [[label, choice], ...], all alike.
function Sheet({ title, lines, go, onGo, still, children }) {
  const head = useRef(null)
  const since = useRef(0)
  useEffect(() => { since.current = performance.now(); head.current?.focus({ preventScroll: true }) }, [])
  return (
    <Paper as="main" hour="morning" className={`sc ${still ? 'sc--still' : ''}`} style={{ '--ww-page': tokens.stocks.morning.wood }}>
      <Unwell />
      <div className="sc-door" aria-hidden="true"><Baked paint={door} /></div>
      <div className="sc-notice">
        <Card pin lift seed={title} as="section">
          <h1 className="ww-name" ref={head} tabIndex={-1} style={{ outline: 'none' }}>{title}</h1>
          <ul className="sc-rules ww-body">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
          {children}
          <div className="sc-go">
            {go.map(([label, choice], i) => <InkButton key={label} wide data-main={i === go.length - 1 || undefined} onClick={() => { if (performance.now() - since.current > 320) onGo(choice) }}>{label}</InkButton>)}
          </div>
        </Card>
      </div>
    </Paper>
  )
}

const Who = ({ onGo, still }) => (
  <Sheet title={say('safe.title')} lines={[say('safe.who'), say('safe.where'), say('safe.seat')]} go={[[say('safe.read')]]} onGo={onGo} still={still} />
)

// One press starts the game, with sound or without. Neither is suggested.
const Notice = ({ onGo, still }) => (
  <Sheet title={say('safe.title')} lines={['safe.1', 'safe.2', 'safe.3', 'safe.exits'].map((id) => say(id))} go={[[say('safe.goSound'), true], [say('safe.goQuiet'), false]]} onGo={onGo} still={still}>
    <hr className="ww-rule" />
    <p className="ww-body">{say('safe.sound')}</p>
  </Sheet>
)

// The shed door, close to: planks and their nails.
function door(ctx, w, h, grain) {
  const { wood } = tokens.stocks.morning
  const n = Math.max(4, Math.round(w / 92)), step = w / n
  const tones = [wood, '#c39163', '#b07c50', '#bd8a5d']
  for (let i = 0; i < n; i++) paper.drawSheet(ctx, paper.sheet(step + 3, h + 20, { x: i * step - 1, y: -10, edge: 'cut', seed: `plank${i}` }), { fill: tones[(i * 3 + 1) % 4], grain, shadow: tokens.shadows.flat, seed: `plank${i}` })
  for (const y of [h * 0.09, h * 0.91]) {
    paper.drawSheet(ctx, paper.sheet(w + 20, 44, { x: -10, y: y - 22, edge: 'cut', seed: `rail${y}` }), { fill: '#a8764b', grain, seed: 'rail' })
    ctx.fillStyle = tokens.ink
    for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc((i + 0.5) * step, y, 2.6, 0, Math.PI * 2); ctx.fill() }
  }
}
