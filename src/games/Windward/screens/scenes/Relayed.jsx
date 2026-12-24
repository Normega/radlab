import { useGame } from '../shell/useGame'
import Story from './Story.jsx'
import { relayed } from './beats.js'

export default function Relayed() {
  const game = useGame()
  return <Story skip beats={() => relayed(game.state)} sound={game.sound} still={game.still} onDone={() => game.answer('done')} />
}
