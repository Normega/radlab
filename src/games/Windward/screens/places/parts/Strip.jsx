import { DayStrip } from '../../../look'
import { useGame } from '../../shell/useGame'
import { dayWords, flownDays } from './model'

// The last seven days. It says which were flown, and nothing about the ones that were not.
export default function Strip() {
  const { state, say } = useGame()
  const days = flownDays(state.strip)
  return (
    <section className="wwh-days">
      <p className="ww-body">{days ? say('home.strip', { days }) : say('home.stripNone')}</p>
      <DayStrip days={state.strip.map((d, i) => ({
        name: dayWords(d.date)[0], flown: d.flown, today: i === 6, label: d.flown ? `${dayWords(d.date)}, ${say('chart.flown')}` : dayWords(d.date),
      }))} />
    </section>
  )
}
