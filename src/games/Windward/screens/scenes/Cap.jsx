import { useGame } from '../shell/useGame'
import { roundFor } from '../../career'
import { factsFor } from '../shell/flow'
import Story from './Story.jsx'
import { cap } from './beats.js'

// The sixth round has closed: Norm's line, once a day.
export default function Cap() {
  const game = useGame()
  return (
    <Story beats={cap} sound={game.sound} still={game.still} onDone={(b) => {
      if (b.to !== 'own') { game.answer('done'); return }
      factsFor(game.step, 'done').forEach((f) => game.add(f))
      game.start(roundFor(game.state, '1.own'))
    }} />
  )
}
