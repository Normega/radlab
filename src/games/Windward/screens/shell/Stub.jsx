import { Card, InkButton } from '../../look'
import { useGame, useArrive } from './useGame'
import Backdrop from './Backdrop'

// Stands in for a screen nobody has built yet: says which one, and has a button for each
// way out, so the game can be walked from end to end.
const CHOICES = {
  offer: ['open', 'stay'],
  nineOffer: ['nine', 'level3'],
}
export default function Stub() {
  const { view, step, state, answer, go, fly, say, args } = useGame()
  const title = useArrive()
  const playing = view === 'play'
  return (
    <Backdrop place="shed">
      <Card>
        <h1 className="ww-name" ref={title} tabIndex={-1}>{say(`todo.${playing ? step?.type : view}`)}</h1>
        <pre className="ww-small" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 240, overflow: 'auto' }}>
          {JSON.stringify(playing ? step : args, null, 1)}
        </pre>
        <div className="wwg-stack">
          {playing && (CHOICES[step?.type] ?? ['done']).map((c) => <InkButton key={c} wide data-choice={c} onClick={() => answer(c)}>{c}</InkButton>)}
          {!playing && state.met && view === 'home' && <InkButton wide data-choice="fly" onClick={fly}>{say('home.fly')}</InkButton>}
          {!playing && view !== 'home' && <InkButton wide onClick={() => go('home')}>{say('app.home')}</InkButton>}
        </div>
      </Card>
    </Backdrop>
  )
}
