import { useState } from 'react'
import { InkButton, Label } from '../../look'
import { flightFor } from '../../career'
import { cardFor } from '../places/parts/card'
import { useGame } from '../shell/useGame'
import { useHold } from '../shell/useHold'
import { useBreak } from './parts'
import { Line } from './Rate'
import { breakLine, isCell, isFlight, teacherOf } from './model'

// What can be pressed on the round's card: the break counting down, the way in, and the
// ways past it. onFly(step, given): given holds a flight's first mark, if it was made.
export default function Foot({ step, onFly }) {
  const { state, say, answer, add, next, back, finish, picked } = useGame()
  const left = useBreak()
  const [rested] = useState(left > 0)                  // the break was still running when the card came
  const [given, setGiven] = useState({})
  const { why } = cardFor(state, step)
  const flight = isFlight(step)
  const two = flight && step.choices.includes(2) ? flightFor(state, step.which, { rounds: 2 }) : null
  const wait = left > 0
  const hold = useHold(step.key)
  // The first card of each later day says once more where not to do this (S1).
  const laterDay = state.day.begun === 0 && state.rounds.length > 0
  const seconds = Math.ceil(left / 1000)
  const name = step.script === 'F2' ? 'first.go' : flight && two ? 'flight.one' : step.type === 'lastKite' || step.key === 'guided' ? 'press.start' : 'card.fly'
  const line = flight && !why ? step.rate.before[0] : null
  return (
    <div className="wwr-foot" {...hold}>
      {laterDay && <p className="ww-body wwr-daily" data-line="safe.daily">{say('safe.daily')}</p>}
      {rested && (
        <div className="wwr-break" role="status">
          {wait ? (
            <>
              <span className="wwr-tick" aria-hidden="true">{say('break.count', { seconds })}</span>
              <p className="ww-body">{say(step.rate?.before.length ? 'break.first' : 'break.1')}</p>
            </>
          ) : <p className="ww-body">{say('break.ready')}</p>}
        </div>
      )}
      {line && <><Line line={line} optional value={given[line]} onChange={(v) => { if (!wait) setGiven({ [line]: v }) }} /><p className="ww-small ww-quiet">{say('flight.mark')}</p></>}
      {why ? <p className="ww-body wwr-why">{say(...why)}</p> : (
        <div className="wwr-go">
          <InkButton wide data-main data-fly disabled={wait} onClick={() => onFly(step, given)}>{say(name)}</InkButton>
          {two && <InkButton wide quiet disabled={wait} data-fly="two" onClick={() => onFly(two, given)}>{say('flight.two')}</InkButton>}
        </div>
      )}
      <div className="wwr-past">
        {step.type === 'lastKite' && <InkButton quiet onClick={() => answer('skip')}>{say('app.skip')}</InkButton>}
        {step.skip && <InkButton quiet data-choice="skip" onClick={() => answer('skip')}>{say('home.own.skip')}</InkButton>}
        {isCell(step) && <InkButton quiet data-choice="aside" onClick={() => { add('aside', { cell: step.spec.cell }); next() }}>{say('nine.aside')}</InkButton>}
        {picked && <InkButton quiet onClick={back}>{say('app.back')}</InkButton>}
        {!picked && state.met && <InkButton quiet data-choice="finish" onClick={finish}>{say('recap.finish')}</InkButton>}
      </div>
      {isCell(step) && <p className="ww-small ww-quiet">{say('nine.asideNote')}</p>}
      {wait && teacherOf(step) && <p className="wwr-hum"><q className="ww-body">{say(breakLine(step), { seed: state.rounds.length })}</q> <Label as="span" plum>{say(`name.who.${teacherOf(step)}`)}</Label></p>}
    </div>
  )
}
