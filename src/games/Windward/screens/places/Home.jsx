import { useMemo } from 'react'
import { Card, InkButton, Paper } from '../../look'
import { Scene } from '../../look/scenes'
import { HomeSky, dayWind } from '../../play'
import { flightFor, homeView, roundFor } from '../../career'
import { useGame } from '../shell/useGame'
import Unwell from '../shell/Unwell'
import { useBed, useHeading } from './parts/Place'
import { closedToday, firstUp, lastRound, sceneOf, whyNot, whyNotOwn } from './parts/model'
import './parts/places.css'

// The hill seen whole (R54). At most three things start a round: the shed door, whose button
// is the big one, and the two kites tied at the gate. Everything else on the hill is a place
// to visit. A place is named once there is something there to see, so the first day names two.
export default function Home() {
  const { state, go, fly, start, say, still } = useGame()
  const home = homeView(state)
  const title = useHeading('home')
  useBed('home')

  const shut = closedToday(state)
  const flyOwn = () => start(roundFor(state, '1.own'))
  const up = firstUp(state).map((id) => say(id))
  // After a dizzy press the day is done (S3). For ten minutes nothing here starts a breath;
  // after that the player's own kite may, from a small button.
  const { dizzy } = state.day
  const wait = whyNotOwn(state)
  const flights = dizzy ? [] : home.buttons.filter((b) => b.id !== 'fly')
  const stopped = !shut && flights.find((b) => b.blocked)
  const visit = (to, label) => ({ label, onPress: () => go(to) })
  const spots = {
    list: visit('list', say('home.list')),
    ...(home.hill.count > 0 && { line: visit('line', <>{say('home.line')}<small>{say('list.count', { count: home.hill.count })}</small></>) }),
    ...(home.board.open && { board: visit('board', say('home.board')) }),
    ...(home.chart.open && { wall: visit('chart', say('home.wall')) }),
    ...(state.hut.heard.some((h) => h.passages[0]?.kind === 'piece') && { mast: visit('log', say('relay.log.open')) }),
    ...Object.fromEntries(flights.map((b) => [b.id, b.blocked
      ? { label: say(`home.${b.id}`), state: 'locked', note: say(...whyNot(state, b.blocked)), onPress: () => {} }
      : { label: <>{say(`home.${b.id}`)}<small>{say('home.picked')}</small></>, onPress: () => start(flightFor(state, b.id)) }])),
  }

  return (
    <Paper as="main" hour="morning" className="wwh-home" data-screen="home">
      <div className="wwh-home-over">
        <header className="wwh-home-top">
          <h1 className="ww-title" ref={title} tabIndex={-1}>{say('app.title')}</h1>
          <Unwell inline />
          <InkButton onClick={() => go('profile')}>{say('list.profile')}</InkButton>
        </header>
        <Card as="section" className={`wwh-door ${flights.length ? 'has-tied' : ''}`} seed="door" aria-label={say('home.door')}>
          {dizzy ? (
            <div className="wwh-done">
              <h2 className="ww-name">{say('dizzy.done')}</h2>
              <p className="ww-body">{say(...(wait ?? [shut]))}</p>
              {!wait && <InkButton quiet onClick={flyOwn}>{say('cap.own')}</InkButton>}
            </div>
          ) : <>
          <p className="wwh-km"><q>{say('home.km', { seed: state.day.number })}</q> <span className="ww-label ww-label--plum">{say('name.who.kitemaker')}</span></p>
          {shut ? <InkButton wide data-main className="wwh-fly" onClick={flyOwn}>{say('cap.own')}</InkButton>
            : <InkButton wide data-main className="wwh-fly" onClick={fly}>{say('home.fly')}</InkButton>}
          {(shut || up.length > 0) && <p className="ww-body wwh-first-up">{shut ? say(shut) : say('home.next', { steps: up })}</p>}
          {stopped && <p className="ww-small wwh-first-up">{say(...whyNot(state, stopped.blocked))}</p>}
          </>}
        </Card>
      </div>
      <Scene place="home" className="wwh-home-scene" {...sceneOf(state)} spots={spots}>
        {(l) => (
          <>
            <LastRound shed={l.things.shed} still={still} />
            {!dizzy && <span aria-hidden="true" className="wwh-hit" style={{ left: l.spots.door.box.x, top: l.spots.door.box.y, width: l.spots.door.box.w, height: l.spots.door.box.h }} onClick={shut ? flyOwn : fly} />}
          </>
        )}
      </Scene>
      {home.mast && <span className="ww-sr" role="img" aria-label={say('end.mast.aria')} />}
    </Paper>
  )
}

// The kites of the round flown last, up on their strings from the shed. Everything is measured
// in the shed's own units, so they keep to the sky over it on any screen.
const TIE = { x: -6, y: -150 }
const AIR = { left: 46, up: 142, w: 200, h: 152 }
function LastRound({ shed, still }) {
  const { state } = useGame()
  const { id, day } = lastRound(state) ?? {}
  const rounds = useMemo(() => { const r = lastRound(state); return r ? [r] : [] }, [id]) // eslint-disable-line react-hooks/exhaustive-deps -- a round's kites never change
  const wind = useMemo(() => dayWind(day ?? 0), [day])
  if (!rounds.length) return null
  const box = { left: shed.x + (TIE.x - AIR.left) * shed.s, top: shed.y + (TIE.y - AIR.up) * shed.s, width: AIR.w * shed.s, height: AIR.h * shed.s }
  return (
    <span aria-hidden="true" className="wwh-air" style={box}>
      <HomeSky rounds={rounds} wind={wind} still={still} steer={false} hour="morning" peg={{ x: AIR.left / AIR.w, y: AIR.up / AIR.h, side: 1, room: 0.5 }} />
    </span>
  )
}
