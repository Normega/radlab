import { useState } from 'react'
import { useGame } from '../shell/useGame'
import Story from './Story.jsx'
import Rest from './Rest.jsx'
import { closing } from './beats.js'

// F8. Today's kites on the line, and a figure up at the fence.
export default function Closing() {
  const game = useGame()
  const [resting, setResting] = useState(null)
  if (resting) return <Rest beat={resting} />
  return (
    <Story beats={() => closing(game.state, game.step)} sound={game.sound} still={game.still} onDone={(button) => {
      if (button.to === 'end') setResting(closing(game.state, game.step).at(-1))
      else game.answer('done')
    }} />
  )
}
