import { useMemo, useState } from 'react'
import { questionsFor, isRight } from '../../listen'
import { Card, InkButton } from '../../look'
import Backdrop from '../shell/Backdrop'
import { useArrive, useGame } from '../shell/useGame'
import { useHold } from '../shell/useHold'
import { Questions } from './Ask'
import { DizzyPanel, Exits } from './parts'
import './round.css'

// Level 5: a question left over from a round that ended early (L26).
export default function Question() {
  const { step, state, say, add, next, back, rest, picked } = useGame()
  const [dizzy, setDizzy] = useState(false)
  const [open, setOpen] = useState(false)
  const title = useArrive()
  const hold = useHold('waiting')
  const [first] = useState(step)
  const questions = useMemo(() => questionsFor(first.passages, first).filter((q) => !first.answered.includes(String(q.slot))), [first])
  const onAnswer = (q, choice) => add('answer', { round: first.round, slot: q.slot, question: q.id, choice, right: isRight(choice) })
  return (
    <Backdrop place="relay" className="wwr-page wwr-ask" data-state="question">
      <Exits onDizzy={() => { add('dizzy', { round: null }); setDizzy(true) }} />
      {dizzy && <DizzyPanel onDone={rest} />}
      {open ? <Questions questions={questions} onAnswer={onAnswer} onDone={next} /> : (
        <Card className="wwr-sheet" lift {...hold}>
          <h1 className="ww-name" ref={title} tabIndex={-1}>{say('name.level.5')}</h1>
          <p className="ww-body">{say('relay.waiting')}</p>
          <div className="wwg-stack">
            <InkButton wide data-main onClick={() => (questions.length ? setOpen(true) : next())}>{say('relay.waiting.go')}</InkButton>
            {(picked || state.met) && <InkButton wide quiet onClick={back}>{say('app.notNow')}</InkButton>}
          </div>
        </Card>
      )}
    </Backdrop>
  )
}
