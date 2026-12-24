import { useGame } from '../shell/useGame'
import Story from './Story.jsx'
import { offer } from './beats.js'

export default function Offer() {
  const game = useGame()
  return <Story beats={() => offer(game.state, game.step)} sound={game.sound} still={game.still} onDone={(b) => game.answer(b.choice)} />
}
