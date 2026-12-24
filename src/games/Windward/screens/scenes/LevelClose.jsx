import { useGame } from '../shell/useGame'
import Story from './Story.jsx'
import { levelClosing } from './beats.js'
import { isQuiet } from './facts.js'

// A fact, something for the player's kit, and a look up the hill.
export default function LevelClose() {
  const game = useGame()
  return <Story skip beats={() => levelClosing(game.state, game.step.level, isQuiet(game.settings))} sound={game.sound} still={game.still} onDone={() => game.answer('done')} />
}
