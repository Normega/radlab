import { useState } from 'react'
import { useGame } from '../shell/useGame'
import Story from './Story.jsx'
import Rest from './Rest.jsx'
import { ending } from './beats.js'

// Dusk on the ridge. Plays once, ever.
export default function Ending() {
  const game = useGame()
  const [resting, setResting] = useState(null)
  if (resting) return <Rest beat={resting} />
  return (
    <Story skip beats={() => ending(game.state)} sound={game.sound} still={game.still} onDone={(button) => {
      if (button.to === 'end') setResting(ending(game.state).at(-1))
      else game.answer('done')
    }} />
  )
}
