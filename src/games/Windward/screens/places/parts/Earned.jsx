import { Stamp } from '../../../look'
import { useGame } from '../../shell/useGame'
import { dateWords, todayOf } from './model'

// The stamp of a row's first earning, with its day and, where sizes apply, its size.
export default function Earned({ date, size }) {
  const { state, say } = useGame()
  const day = dateWords(date, todayOf(state))
  return <Stamp sub={size ? `${day} · ${say(`name.size.${size}`)}` : day}>{say('chart.earned')}</Stamp>
}
