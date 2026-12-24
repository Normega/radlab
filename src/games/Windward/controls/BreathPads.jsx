import { useCallback } from 'react'
import { useFingers, useLook, useQuietGlass } from './glass'
import { timeOf } from './fingers'
import { WORDS } from './words'
import './controls.css'

const KEYS = { ArrowUp: 'in', ArrowDown: 'out' }

// Two pads, held while the breath moves. With usesBegin, a kite starts on a press of
// its own; without, letting go of an out-breath starts the next one (flow.js).
function TwoPads({ usesBegin, round, live, now, onChange, words }) {
  const w = { ...WORDS, ...words }
  const glass = useQuietGlass()
  const { held, padProps } = useFingers({ to: round, round, live, now, onChange, keys: KEYS })
  const look = useCallback(() => {
    const v = round.view(now())
    const due = { wait: usesBegin ? 'begin' : 'join', over: '' }[v.state] ?? { rest: 'in', in: 'in', pause: 'out', out: 'out', done: usesBegin ? 'begin' : 'in' }[v.phase] ?? ''
    return `${due} ${v.beginIs ?? ''}`
  }, [round, now, usesBegin])
  const [due, beginIs] = useLook(look).split(' ')
  const begin = (e) => { if (live) { round.begin(timeOf(e)); onChange() } }
  const mayBegin = live && !!beginIs
  const pad = (id, arrow) => (
    <button {...padProps(id)} className={`wwc-pad${held[id] ? ' is-held' : ''}${due === id || (id === 'out' && due === 'join') ? ' is-due' : ''}`} aria-disabled={!live}>
      <span aria-hidden="true">{arrow}</span>{w[id]}
      {!usesBegin && id === 'out' && <small>{due === 'join' ? w.join : ' '}</small>}
      {!usesBegin && id === 'in' && <small aria-hidden="true"> </small>}
    </button>
  )
  return (
    <div className="wwc" ref={glass}>
      {usesBegin && (
        <button
          type="button" data-begin aria-disabled={!mayBegin} className={`wwc-begin${mayBegin && due === 'begin' ? ' is-due' : ''}`}
          onPointerDown={(e) => { if (e.pointerType !== 'mouse' || e.button === 0) begin(e) }}
          onClick={(e) => { if (e.detail === 0) begin(e) }}
        >
          {beginIs === 'over' ? w.over : w.begin}
          <small>{!mayBegin ? ' ' : beginIs === 'over' ? w.overWhen : w.beginWhen}</small>
        </button>
      )}
      <div className="wwc-pads">{pad('in', '↑')}{pad('out', '↓')}</div>
    </div>
  )
}
export const BeginPads = (props) => <TwoPads usesBegin {...props} />
export const FlowPads = (props) => <TwoPads usesBegin={false} {...props} />
