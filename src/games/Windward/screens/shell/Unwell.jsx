import { useEffect, useState } from 'react'
import { InkButton } from '../../look'
import { useGame } from './useGame'
import { lastBreath, UNWELL_MS } from './breath'
import { DizzyPanel } from '../round/parts'
import '../round/round.css'

// "dizzy or short of air", for ten minutes after the last breath flown, on every screen that
// is not a round. It draws nothing at any other time, records the press as a round would,
// and takes the player to where they rest.
//   inline   in the flow of the page. Without it, in the top right corner by itself.
export default function Unwell({ inline = false }) {
  const { state, store, now, add, rest, say } = useGame()
  const [open, setOpen] = useState(null)
  const [, setPast] = useState(0)
  const breath = lastBreath(store.facts())
  const left = breath ? breath.at + UNWELL_MS - now() : 0
  useEffect(() => {
    if (left <= 0) return undefined
    const wait = setTimeout(() => setPast((n) => n + 1), left + 50)
    return () => clearTimeout(wait)
  }, [left])
  if (open) return <DizzyPanel first={open.first} quicker={open.quicker} onDone={() => { setOpen(null); rest() }} />
  // Pressed already since that breath: the day is closed, and saying so again changes nothing.
  if (left <= 0 || breath.pressed) return null
  const press = () => {
    const round = state.rounds.find((r) => r.id === breath.round)
    setOpen({ first: !state.met, quicker: !!round?.quicker })
    add('dizzy', { round: round?.id ?? null })
  }
  return (
    <div className={`wwg-unwell ${inline ? '' : 'is-corner'}`}>
      <InkButton data-exit="dizzy" aria-label={say('play.dizzy.aria')} onClick={press}>{say('play.dizzy')}</InkButton>
    </div>
  )
}
