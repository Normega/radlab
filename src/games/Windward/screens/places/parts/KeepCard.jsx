import { Card, InkButton } from '../../../look'
import { useGame } from '../../shell/useGame'
import Records from './Records'
import './places.css'

// "keep your kites?" Accounts are not live, and this says so. It asks for nothing: no email,
// no password. What a player can do today is take their kites along as text.
// Used by the first closing as well as the profile. onDone: its one button. It writes no facts.
export default function KeepCard({ onDone, doneWord = 'keep.no', titleRef, heading: H = 'h1' }) {
  const { say } = useGame()
  return (
    <Card pin className="wwh-sheet wwh-plaque" seed="keep">
      <H className="ww-title" ref={titleRef} tabIndex={-1}>{say('keep.ask')}</H>
      <div className="wwh-lines">
        {['keep.notOpenYet', 'keep.guest', 'keep.textInstead'].map((id) => <p key={id} className="ww-body">{say(id)}</p>)}
      </div>
      <div className="wwh-go">
        <Records restore={false} />
        <InkButton quiet wide data-main onClick={onDone}>{say(doneWord)}</InkButton>
      </div>
    </Card>
  )
}
