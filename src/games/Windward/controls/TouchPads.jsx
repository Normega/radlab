import { useCallback, useState } from 'react'
import { useFingers, useLook, useQuietGlass } from './glass'
import { createTouches } from './marks'
import { WORDS } from './words'
import './controls.css'

const KEYS = { ArrowUp: 'top', ArrowDown: 'bottom' }

// A pad for each end of the breath: touched while the breath is still.
export default function TouchPads({ round, live, now, onChange, words }) {
  const w = { ...WORDS, ...words }
  const glass = useQuietGlass()
  const [to] = useState(() => {
    const touches = createTouches(round)
    return { press: touches.down, release: touches.up }
  })
  const { held, padProps } = useFingers({ to, round, live, now, onChange, keys: KEYS })
  const look = useCallback(() => {
    const v = round.view(now())
    return v.state === 'over' ? '' : v.state === 'wait' ? 'join' : { rest: 'bottom', in: 'top', pause: 'top', out: 'bottom', done: 'bottom' }[v.phase] ?? ''
  }, [round, now])
  const due = useLook(look)
  const pad = (id) => (
    <button {...padProps(id)} className={`wwc-pad${held[id] ? ' is-held' : ''}${due === id || (id === 'bottom' && due === 'join') ? ' is-due' : ''}`} aria-disabled={!live}>
      {w[id]}
      <small>{id === 'bottom' && due === 'join' ? w.joinTouch : ' '}</small>
    </button>
  )
  return <div className="wwc" ref={glass}><div className="wwc-pads is-stacked">{pad('top')}{pad('bottom')}</div></div>
}
