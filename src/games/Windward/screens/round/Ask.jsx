import { useEffect, useRef, useState } from 'react'
import { Card, InkButton } from '../../look'
import { NOT_CAUGHT } from '../../listen'
import Backdrop from '../shell/Backdrop'
import { useGame } from '../shell/useGame'
import { useHold } from '../shell/useHold'
import { Exits } from './parts'

// One question at a time, and then what was said, in the same words whichever was pressed (L22).
//   questions, onAnswer(q, choice), onDone
export function Questions({ questions, onAnswer, onDone }) {
  const { say } = useGame()
  const [all] = useState(questions)
  const [at, setAt] = useState(0)
  const [told, setTold] = useState(false)
  const q = all[at]
  const title = useRef(null)
  const box = useRef(null)
  const hold = useHold(`${at}${told}`)
  // To the question when it comes, and to "next" once it is answered (X10).
  useEffect(() => { (told ? box.current?.querySelector('[data-main]') : title.current)?.focus({ preventScroll: true }) }, [at, told])
  const none = !q
  useEffect(() => { if (none) onDone() }, [none, onDone])
  if (none) return null
  const pick = (choice) => { onAnswer(q, choice); setTold(true) }
  const on = () => { if (at + 1 < all.length) { setAt(at + 1); setTold(false) } else onDone() }
  return (
    <div ref={box} {...hold}>
      <Card className="wwr-question" lift>
        <p className="ww-label ww-label--plum">{q.slot === 'round' ? say('relay.ask.story') : say('relay.ask.scene', { n: at + 1, of: all.length })}</p>
        <h1 className="ww-name" ref={title} tabIndex={-1}>{q.ask.toLowerCase()}</h1>
        <div aria-live="polite">
          {told && <><p className="ww-small ww-quiet">{say('relay.ask.said')}</p><p className="ww-say wwr-said">{q.said.toLowerCase()}</p></>}
        </div>
        <div className="wwg-stack">
          {told ? <InkButton wide data-main onClick={on}>{say('app.next')}</InkButton> : (
            <>
              {q.answers.map(({ choice, text }) => <InkButton key={choice} wide data-answer={choice} onClick={() => pick(choice)}>{text.toLowerCase()}</InkButton>)}
              <InkButton wide quiet data-answer={NOT_CAUGHT} onClick={() => pick(NOT_CAUGHT)}>{say('relay.ask.notCaught')}</InkButton>
            </>
          )}
        </div>
        {!told && <p className="ww-small ww-quiet wwr-easy">{say('relay.ask.easy')}</p>}
      </Card>
    </div>
  )
}

export default function Ask({ session, place, onStop, onDizzy, onDone }) {
  const { clock } = useGame()
  const [questions] = useState(() => session.questions(clock.frame()))
  return (
    <Backdrop place={place} className="wwr-page wwr-ask" data-state="ask">
      <Exits onStop={onStop} onDizzy={onDizzy} />
      <Questions questions={questions} onAnswer={(q, choice) => session.answer(q, choice, clock.frame())} onDone={onDone} />
    </Backdrop>
  )
}
