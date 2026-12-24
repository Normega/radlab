import { useGame } from '../../shell/useGame'
import { Choice } from './Place'

// The three sizes. sizes: [{ size, seconds, yours }]. cut: the one cut from the first round.
export default function SizeChoice({ sizes, cut }) {
  const { add, say } = useGame()
  const now = sizes.find((s) => s.yours)?.size
  return (
    <div>
      <Choice legend={say('size.label')} name="wwh-size" value={now} onChange={(size) => add('size', { size, from: 'list' })}
        options={sizes.map((s) => ({ value: s.size, label: say('size.option', s), note: s.size === cut ? say('size.yours') : null }))} />
      <p className="ww-small ww-quiet wwh-under">{say('size.any')}</p>
    </div>
  )
}
