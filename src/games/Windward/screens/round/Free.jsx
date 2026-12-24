import { Card, InkButton } from '../../look'
import { mayBegin, nextDay, restLeft } from '../../career'
import { whyNot } from '../places/parts/model'
import Backdrop from '../shell/Backdrop'
import { useArrive, useGame } from '../shell/useGame'
import { SafeLines } from './parts'
import './round.css'

const WHY = { six: 'blocked.six', minutes: 'blocked.minutes', dizzy: 'blocked.dizzy', ended: 'blocked.ended', done: 'list.allEarned', unguarded: 'blocked.unguarded' }

// Nothing with a plan is left for now. Breathing as you like is, unless a dizzy press was
// a moment ago; and on a day with one, going is the main thing (S3).
export default function Free() {
  const { state } = useGame()
  return state.day.dizzy && restLeft(state) > 0 ? <Resting /> : <Left />
}

// The ten minutes after a dizzy press. A page to rest on, or to close.
function Resting() {
  const { state, say, go } = useGame()
  const title = useArrive()
  return (
    <Backdrop place="shed" className="wwr-page" data-state="resting">
      <Card className="wwr-sheet" lift>
        <h1 className="ww-name" ref={title} tabIndex={-1}>{say('dizzy.1')}</h1>
        {state.met ? <p className="ww-body">{say('dizzy.4')}</p> : <p className="ww-body">{say('first.dizzy')} {say('first.close')}</p>}
        <SafeLines />
        <p className="ww-small ww-quiet">{say(...whyNot(state, 'resting', '1.own'))}</p>
        {state.met && <InkButton wide data-main onClick={() => go('home')}>{say('dizzy.done')}</InkButton>}
      </Card>
    </Backdrop>
  )
}

function Left() {
  const { step, state, say, start, go } = useGame()
  const title = useArrive()
  const shut = mayBegin(state, step.step ?? { kind: 'own' })
  const ill = state.day.dizzy
  const own = <InkButton key="own" wide quiet={ill} data-main={ill ? undefined : true} data-own onClick={() => start(step.step, { carded: !step.step.script })}>{say('cap.own')}</InkButton>
  const home = state.met && <InkButton key="home" wide quiet={!ill} data-main={ill || undefined} onClick={() => go('home')}>{say(ill ? 'dizzy.done' : 'app.home')}</InkButton>
  return (
    <Backdrop place="shed" className="wwr-page" data-state="free">
      <Card className="wwr-sheet" lift>
        <h1 className="ww-name" ref={title} tabIndex={-1}>{say(ill ? 'dizzy.4' : 'name.row.own')}</h1>
        <p className="ww-body">{say(WHY[step.why])}</p>
        {step.why === 'unguarded' && <p className="ww-body">{say('blocked.unguarded.help')}</p>}
        {shut && shut !== step.why && <p className="ww-body wwr-why">{say(...whyNot(state, shut, '1.own'))}</p>}
        {!['done', 'unguarded'].includes(step.why) && <p className="ww-small ww-quiet">{say('blocked.tomorrow', { hour: nextDay(state).hour })}</p>}
        <div className="wwg-stack">{ill ? [home, !shut && own] : [!shut && own, home]}</div>
      </Card>
    </Backdrop>
  )
}
