import { useEffect, useRef, useState } from 'react'
import { breakLeft, loadFor, mayBegin } from '../../career'
import { CONTROLS } from '../../controls'
import { createRadio } from '../../listen/radio.js'
import { newId } from '../../store'
import { Card, InkButton } from '../../look'
import { has, howSteps } from '../../words'
import Backdrop from '../shell/Backdrop'
import { useArrive, useGame } from '../shell/useGame'
import { DizzyPanel, Exits } from './parts'
import { createSession } from './session'
import { isFlight, isVoiced, placeOf, sceneOf } from './model'
import Fly from './Fly'
import Foot from './Foot'
import Rate from './Rate'
import Recap from './Recap'
import RoundCard from '../places/parts/RoundCard'
import { cardFor } from '../places/parts/card'
import './round.css'

const NEW_HANDS = 2                                    // rounds with one way of pressing before its hints get shorter

// A round from its card to its recap (R79):
//   card -> before -> load -> fly -> after -> recap -> the shell's next()
// Also the round gone on with after the page was closed, and the one kite of F7.
export default function Round() {
  const game = useGame()
  const { step: given, state, add, answer, next, back, rest, clock, sound, settings, controlId, look, now, carded, say, store, settleAir } = game
  const resume = given.type === 'resume'
  const [step, setStep] = useState(() => (resume ? given.step : given))
  const [id, setId] = useState(() => (resume ? given.round : newId()))
  const [radio] = useState(() => (isVoiced(step) ? createRadio({ context: sound.context, out: sound.voiceOut }) : null))
  const [session, setSession] = useState(null)
  const [stage, setStage] = useState(() => (resume ? 'back' : carded && !breakLeft(look(), now()) && !mayBegin(look(), step) ? 'go' : 'card'))
  const [dizzy, setDizzy] = useState(false)
  const single = given.type === 'lastKite'
  // One tab flies at a time (F12). The browser frees the sky if this tab dies.
  const [sky] = useState(() => ({ here: true, held: null, free: null }))
  useEffect(() => { sky.here = true; return () => { sky.here = false; sky.free?.(); sky.free = sky.held = null } }, [sky])
  const novice = state.rounds.filter((r) => r.begun.control === controlId && r.kites.length > 2 && r.id !== id).length < NEW_HANDS

  // A round that is left by the back button is put away as a hidden page is.
  useEffect(() => { if (!session) return undefined; return () => session.away(clock.frame()) }, [session, clock])
  useEffect(() => () => radio?.close(), [radio])

  const rate = (when, answers) => Object.entries(answers).forEach(([line, value]) => { if (value !== undefined) add('rating', { round: id, line, when, value }) })

  // Everything is made ready while the player's finger is still on the button, so that sound may start.
  async function launch(from) {
    sound.unlock()
    if (!(await holdSky(sky))) { setStage('elsewhere'); return }
    settleAir()
    const s = look()
    const mine = resume ? s.rounds.find((r) => r.id === id) : null
    if (resume && s.open?.id !== id) { if (mine?.completed) setStage('recap'); else next(); return }
    if (!resume && mayBegin(s, single ? from.spec : from)) { setStage('card'); return }
    const voice = radio && {
      radio, voice: settings.voice ?? 'a', captions: settings.captions, level: from.level,
      soundOn: () => settings.sound === true && sound.state().running && clock.speed === 1,
    }
    const made = createSession({
      step: from, id, voice, ...(resume && { kites: mine.kites, outsideMs: mine.outsideMs }), sound: clock.speed === 1 ? sound : null, pressing: controlId, wrap: CONTROLS[controlId].wrap,
      size: resume ? from.size : s.size, load: loadFor(s), single, write: add,
      air: (n) => { if (!single) store.setAir(n && { ...n, begin: undefined, at: Math.round(now() - (clock.frame() - n.begin)) }) },
      asked: s.hut.heard.flatMap((h) => h.asked),
    })
    if (voice && settings.sound === true && settings.captions !== 'instead') {
      setStage('load')
      const clips = made.clips()
      radio.preload(clips, voice.voice)
      await radio.waitFor(clips[0], voice.voice)
    }
    sound.play('slide')
    setSession(made)
    setStage('fly')
  }
  const fly = (from, first = {}) => {
    setStep(from)
    rate('before', first)
    if (from.rate?.before.length && !isFlight(from)) setStage('before')
    else launch(from)
  }
  const arrived = useRef(false)
  useEffect(() => {
    if (arrived.current || (stage !== 'back' && stage !== 'go')) return
    arrived.current = true
    if (stage === 'back') launch(step)
    else fly(step)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [])

  // The card again, with nothing breathed: a new round, so that a mark made on the way to the
  // last one is not taken for this one's (X7).
  const reopen = () => { setSession(null); setId(newId()); setStage('card') }

  const asksAfter = () => {
    if (single || !session?.begun) return []
    const { ratings, dizzy: ill } = look().rounds.find((r) => r.id === id) ?? { ratings: {} }
    return ill ? [] : (step.rate?.after ?? []).filter((line) => (resume || ratings[line]?.before) && !ratings[line]?.after)
  }
  const over = () => {
    if (single) { const kite = session.kites()[0]; answer('done', kite && { kite }); return }
    if (!session.begun) { if (carded) back(); else reopen(); return }
    if (!look().rounds.find((r) => r.id === id)?.kites.length) { next(); return }
    setStage(asksAfter().length ? 'after' : 'recap')
  }
  const feelDizzy = () => { if (stage !== 'fly') add('dizzy', { round: session?.begun ? id : null }); setDizzy(true) }
  const rested = () => { setDizzy(false); rest() }
  const panel = dizzy && <DizzyPanel first={!state.met} quicker={!!step.spec.cell?.endsWith('quicker')} onDone={rested} />

  if (stage === 'fly' && session && !dizzy) {
    return <Fly session={session} step={step} title={say(...cardFor(state, step).title)} novice={novice} resumed={resume} onOver={over} onDizzy={() => setDizzy(true)} />
  }
  if (stage === 'recap' && !dizzy) return <Recap id={id} step={step} onDizzy={feelDizzy} />
  return (
    <Backdrop place={placeOf(step)} scene={sceneOf(state, step)} className="wwr-page" data-state={stage}>
      <Exits onDizzy={feelDizzy} onStop={stage === 'before' ? reopen : undefined} />
      {stage === 'card' && (
        <RoundCard step={step} onStep={setStep} foot={<>{step.script === 'F2' && <HowTo />}<Foot step={step} onFly={fly} /></>} />
      )}
      {stage === 'before' && <Rate key="before" lines={step.rate.before} onDone={(a) => { rate('before', a); launch(step) }} />}
      {stage === 'after' && <Rate key="after" lines={asksAfter()} onDone={(a) => { rate('after', a); setStage('recap') }} />}
      {stage === 'load' && <Loading />}
      {stage === 'elsewhere' && <Elsewhere onAgain={() => (resume ? launch(step) : setStage('card'))} />}
      {panel}
    </Backdrop>
  )
}

// True once this tab has the sky to itself. A page that was reloaded may find its own old
// hold for a moment, so it asks twice.
function holdSky(sky) {
  if (!navigator.locks) return true                    // plain http, on a phone at a developer's desk
  const ask = () => new Promise((answer) => {
    navigator.locks.request('windward/flying', { ifAvailable: true }, (lock) => {
      if (!lock || !sky.here) { answer(false); return undefined }
      return new Promise((free) => { sky.free = free; answer(true) })
    }).catch(() => answer(true))
  })
  const twice = async () => (await ask()) || (await new Promise((r) => { setTimeout(r, 400) }), ask())
  sky.held ??= twice().then((ok) => { if (!ok) sky.held = null; return ok })
  return sky.held
}
function Elsewhere({ onAgain }) {
  const { say } = useGame()
  const ref = useArrive()
  return (
    <Card className="wwr-sheet" lift>
      <h1 className="ww-body" ref={ref} tabIndex={-1}>{say('away.elsewhere')}</h1>
      <div className="wwg-stack"><InkButton wide data-main onClick={onAgain}>{say('app.back')}</InkButton></div>
    </Card>
  )
}

function Loading() {
  const { say } = useGame()
  const ref = useArrive()
  return <Card className="wwr-sheet"><h1 className="ww-name" ref={ref} tabIndex={-1}>{say('app.wait')}</h1></Card>
}

// Before the first round: the way in, which is the one idea to get. The rest is said as it comes.
function HowTo() {
  const { say, controlId } = useGame()
  if (!howSteps(controlId)) return null
  return (
    <>
      <ol className="wwr-how">{['how.1', has(`press.${controlId}.card`) ? 'card' : 'how.2'].map((id) => <li key={id} className="ww-body">{say(`press.${controlId}.${id}`)}</li>)}<li className="ww-body">{say('card.shortRest')}</li></ol>
      <p className="ww-small ww-quiet wwr-keys">{say(`press.${controlId}.keys`)}</p>
    </>
  )
}
