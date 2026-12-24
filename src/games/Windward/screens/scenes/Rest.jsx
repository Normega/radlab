import { useEffect, useRef } from 'react'
import { factsFor } from '../shell/flow'
import { useGame } from '../shell/useGame'
import { say } from '../../words'
import Story from './Story.jsx'

// "done for today": the card goes and the picture stays. Leaving the page here loses nothing.
export default function Rest({ beat }) {
  const { step, add, next, sound, still } = useGame()
  const told = useRef(false)
  useEffect(() => {
    if (told.current) return
    told.current = true
    factsFor(step, 'done').forEach((f) => add(f))
  }, [step, add])
  return <Story beats={[{ ...beat, bare: true, sound: null, lines: [], small: [], buttons: [{ label: say('app.home'), choice: 'home', quiet: true }] }]} sound={sound} still={still} settled onDone={() => next()} />
}
