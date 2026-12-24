import { useGame } from '../shell/useGame'
import Story from './Story.jsx'
import { meeting } from './beats.js'

// F3. The kite-maker comes down the path, and cuts the kites to the player's size.
export default function Meeting() {
  const game = useGame()
  return <Story beats={() => meeting(game.state, game.step)} sound={game.sound} still={game.still} onDone={() => game.answer('begin')} />
}
