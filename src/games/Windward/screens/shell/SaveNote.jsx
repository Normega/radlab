import { useState } from 'react'
import { InkButton } from '../../look'
import { useGame } from './useGame'

// Kites that could not be saved are said once, out of the way, and never during a kite.
const whyOf = (s) => s.why ?? (s.refused ? 'bad' : s.conflicts ? 'conflict' : s.damaged ? 'damaged' : s.newer ? 'newer' : 'missing')

export default function SaveNote() {
  const { saveProblem, say, store } = useGame()
  const [closed, setClosed] = useState(null)
  const why = saveProblem && whyOf(saveProblem)
  if (!why || closed === why) return null
  return (
    <div className="ww wwg-note" role="status">
      <p className="ww-small">{say(`save.${why}`)}</p>
      <InkButton quiet onClick={() => { if (!store.retry()) setClosed(why) }}>{say('app.close')}</InkButton>
    </div>
  )
}
