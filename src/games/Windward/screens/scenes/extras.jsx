import { useEffect, useMemo, useRef, useState } from 'react'
import { ChartCell, InkButton, KiteStill } from '../../look'
import { say } from '../../words'
import { chartView, cellOf } from '../../career'
import { COLOURS } from './facts.js'

// Things drawn inside a scene's card.

function Kites({ beat }) {
  return <div className="sc-kites" aria-hidden="true">{beat.kites.map((k, i) => <KiteStill key={i} parts={k} colour={COLOURS[i % COLOURS.length]} size={46} />)}</div>
}

// The first evening in the relay hut. A press on a voice plays a few words of it and
// chooses it; or have the words instead.
function Voices({ game }) {
  const { settings, set, hearVoice } = game
  const [trouble, setTrouble] = useState(false)
  const words = settings.captions === 'instead'
  const voice = settings.voice ?? 'a'
  const choose = async (v) => {
    set('voice', v)
    if (words) set('captions', 'off')
    setTrouble(!(await hearVoice(v)))
  }
  return (
    <div className="sc-voices">
      <div className="sc-voice">
        {[['a', 'one'], ['b', 'two']].map(([v, name]) => <InkButton key={v} aria-pressed={!words && voice === v} onClick={() => choose(v)}>{say(`relay.voice.${name}`)}</InkButton>)}
      </div>
      <InkButton quiet wide aria-pressed={words} onClick={() => set('captions', words ? 'off' : 'instead')}>{say('relay.words.instead')}</InkButton>
      <p className={`ww-small ww-quiet ${trouble ? '' : 'sc-spare'}`} aria-live="polite">{say(trouble ? 'relay.noSound' : words ? 'relay.words.note' : 'relay.voice.note')}</p>
    </div>
  )
}

const LINE = { calm: ['calm', 'rate.tense', 'rate.relaxed'], lively: ['energy', 'rate.drowsy', 'rate.alert'] }
const SHORT = '(max-height: 760px) and (max-width: 520px)'     // nine cells and their words do not fit

// Which of the nine: all at once, or on a short phone the shape first and then its pace.
function Picks({ beat, picked, pick, game }) {
  const chart = useMemo(() => chartView(game.state), [game.state])
  const [short] = useState(() => window.matchMedia(SHORT).matches)
  const [shape, setShape] = useState(null)
  const grid = useRef(null)
  // The pressed cell is gone, so the keyboard goes on from the first of the new ones.
  useEffect(() => { if (shape) grid.current?.querySelector('button')?.focus({ preventScroll: true }) }, [shape])
  const [line, low, high] = LINE[beat.which]
  const cells = chart.cells.filter((c) => c.state === 'flown' || c.state === 'earned')
  const pairs = (c) => c.marks.flatMap((m) => m.pairs.filter((p) => p.line === line).map((p) => [p.before, p.after]))
  const shapes = [...new Set(cells.map((c) => c.shape))]
  const cell = (c) => (
    <ChartCell key={c.cell} name={say(`name.row.${c.shape}`)} kite={<KiteStill plan={c.plan} size={34} />} state={c.state} stateLabel={say(`name.pace.${c.pace}`)}
      lines={[{ name: '', pairs: pairs(c) }]}
      aria-label={say('nine.cell', { shape: c.shape, pace: c.pace })} aria-pressed={picked[beat.which] === c.cell} onPress={() => pick({ [beat.which]: c.cell })} />
  )
  const family = (s) => {
    const mine = cells.filter((c) => c.shape === s)
    return (
      <ChartCell key={s} name={say(`name.row.${s}`)} kite={<KiteStill plan={mine[0].plan} size={34} />} state="flown" stateLabel=""
        lines={mine.map((c) => ({ name: say(`name.pace.${c.pace}`), pairs: pairs(c) }))} aria-label={say(`name.row.${s}`)} onPress={() => setShape(s)} />
    )
  }
  return (
    <div className="sc-picks">
      {short && <h2 className="ww-body sc-step" aria-live="polite">{shape ? say('pick.pace', { shape }) : say('pick.shape')}</h2>}
      <p className="ww-small ww-quiet sc-ends"><span>{say(low)}</span><span>{say(high)}</span></p>
      <div className={`sc-cells ${short && !shape ? 'sc-paces' : ''}`} ref={grid}>
        {!short ? cells.map(cell) : shape ? cells.filter((c) => c.shape === shape).map(cell) : shapes.map(family)}
      </div>
      <div className="sc-pick-ways">
        {shape && <InkButton quiet onClick={() => setShape(null)}>{say('app.back')}</InkButton>}
        <InkButton quiet data-choice="none" onClick={() => pick({ [beat.which]: null })}>{say('pick.none')}</InkButton>
      </div>
    </div>
  )
}

function Tied({ picked }) {
  const kept = ['calm', 'lively'].filter((w) => picked[w])
  if (!kept.length) return null
  return <ul className="sc-tied">{kept.map((which) => <li key={which} className="ww-body">{say('pick.kept', { ...cellOf(picked[which]), which })}</li>)}</ul>
}

export const EXTRAS = { kites: Kites, voices: Voices, picks: Picks, tied: Tied }
