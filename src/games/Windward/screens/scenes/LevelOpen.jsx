import { useEffect, useRef } from 'react'
import { createRadio } from '../../listen/radio'
import { useGame } from '../shell/useGame'
import Story from './Story.jsx'
import { opening } from './beats.js'
import { isQuiet } from './facts.js'

// A new place and who works there. In the relay hut, also the choice of voice.
export default function LevelOpen() {
  const game = useGame()
  const { step, state, sound, set, settings } = game
  const radio = useRef(null)
  useEffect(() => () => radio.current?.close(), [])
  // To press a voice is to wish for sound, whatever was chosen on the shed door.
  const hearVoice = async (voice) => {
    if (settings.sound !== true) set('sound', true)
    sound?.set?.({ on: true })
    if (!sound?.unlock?.()) return false
    radio.current ??= createRadio({ context: sound.context, out: sound.voiceOut })
    // The first press wakes the card, which takes a moment.
    for (let n = 0; n < 16 && !sound.state().running; n++) await new Promise((ok) => setTimeout(ok, 50))
    return radio.current.sample(voice)
  }
  return <Story skip beats={() => opening(state, step.level, isQuiet(settings))} sound={sound} still={game.still} game={{ ...game, hearVoice }} onDone={() => { radio.current?.fade(); game.answer('done') }} />
}
