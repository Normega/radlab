import { useEffect, useRef, useState } from 'react'
import { useFingers, useQuietGlass } from './glass'
import { BELLY, bellyAccess, learn, openBelly, project, readMotion } from './belly'
import { timeOf } from './fingers'
import { WORDS } from './words'
import './controls.css'

// What the phone was taught, kept for this page load only.
let taught = null
let opened = false

export default function BellyPads({ round, live, now, onChange, words }) {
  const w = { ...WORDS, ...words }
  const glass = useQuietGlass()
  const [state, setState] = useState(() => (bellyAccess() === 'none' ? 'none' : !opened ? 'ask' : taught ? 'ready' : 'teach'))
  const [count, setCount] = useState(0)
  const [why, setWhy] = useState(null)
  const lesson = useRef({ samples: [], holds: [], from: null })

  const [to] = useState(() => ({
    press: (_, t) => { lesson.current.from = t },
    release: (_, t, opt) => {
      const l = lesson.current
      if (l.from !== null && !opt && t - l.from >= BELLY.minHold) l.holds.push({ from: l.from, to: t })
      l.from = null
      setCount(l.holds.length)
    },
  }))
  const teaching = state === 'teach'
  const { held, padProps } = useFingers({ to, round, live, now, onChange, keys: teaching ? TEACH_KEYS : NO_KEYS })

  useEffect(() => {
    if (state !== 'teach' && state !== 'ready') return undefined
    const on = (e) => {
      const a = readMotion(e)
      if (!a) return
      const t = timeOf(e)
      const l = lesson.current
      if (state === 'ready') { if (live) round.belly.feel(t, project(taught, a)); return }
      l.samples.push({ t, a })
      const last = l.holds[BELLY.teach - 1]
      if (!last || t < last.to + 250) return           // the end of the last breath needs its neighbours
      const got = learn(l.samples, l.holds)
      lesson.current = { samples: [], holds: [], from: null }
      setCount(0)
      if (got.axis) { taught = got; setWhy(null); setState('ready') } else setWhy(got.why)
    }
    window.addEventListener('devicemotion', on)
    return () => window.removeEventListener('devicemotion', on)
  }, [state, live, round])

  const ask = async () => {
    setState('wait')
    const got = await openBelly()
    opened = got === 'ok'
    setState(got === 'ok' ? 'teach' : got)
  }
  const again = () => { taught = null; round.letGo('taught', now()); setState('teach') }

  return (
    <div className="wwc wwc-belly" ref={glass}>
      {state === 'ask' && <><p>{w.sensorWhat}</p><button type="button" className="wwc-begin is-due" onClick={ask} onTouchEnd={(e) => { e.preventDefault(); ask() }}>{w.sensorAsk}</button></>}
      {state === 'wait' && <p role="status">{w.sensorWait}</p>}
      {state === 'none' && <p role="alert">{w.sensorNone}</p>}
      {state === 'refused' && <p role="alert">{w.sensorRefused}</p>}
      {teaching && (
        <>
          <p role="status">{why ? w.teachWhy[why] ?? '' : ''} {w.teachWhat(count, BELLY.teach)}</p>
          <div className="wwc-pads"><button {...padProps('teach')} className={`wwc-pad is-due${held.teach ? ' is-held' : ''}`}>{w.teach}</button></div>
        </>
      )}
      {state === 'ready' && <><p role="status">{w.ready}</p><button type="button" className="wwc-begin" onPointerUp={again} onClick={(e) => { if (e.detail === 0) again() }}>{w.teachAgain}</button></>}
    </div>
  )
}
const TEACH_KEYS = { Space: 'teach' }
const NO_KEYS = {}
