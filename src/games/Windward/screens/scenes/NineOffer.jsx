import { useGame } from '../shell/useGame'
import Story from './Story.jsx'
import { nineOffer } from './beats.js'

// One of nine orders is drawn here for a player without an account, and kept (R34).
export default function NineOffer() {
  const game = useGame()
  return <Story beats={nineOffer} sound={game.sound} still={game.still} onDone={(b) => game.answer(b.choice, b.choice === 'nine' ? { list: Math.floor(Math.random() * 9) } : undefined)} />
}
