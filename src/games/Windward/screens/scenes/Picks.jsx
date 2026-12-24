import { useGame } from '../shell/useGame'
import Story from './Story.jsx'
import { picks } from './beats.js'

export default function Picks() {
  const game = useGame()
  return <Story beats={picks} sound={game.sound} still={game.still} game={game} onDone={(_, { calm = null, lively = null }) => game.answer('done', { calm, lively })} />
}
