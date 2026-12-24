import { useEffect, useState } from 'react'
import { Dialog, InkButton } from '../../../look'
import { createRadio } from '../../../listen/radio.js'
import { useGame } from '../../shell/useGame'
import { Choice } from './Place'

// The operator's set, for a card and for the settings: the voice, the words, the dial.
// One radio for a screen, on the game's own sound card.
export function useRadio() {
  const { sound } = useGame()
  const [radio] = useState(() => createRadio({ context: sound.context, out: sound.voiceOut }))
  useEffect(() => () => radio.close(), [radio])
  return radio
}

// Each voice is one button: it speaks a line and is the one in use from then on.
export function VoiceChoice() {
  const { settings, set, say, sound } = useGame()
  const radio = useRadio()
  const pick = (v) => { if (v !== settings.voice) set('voice', v); if (settings.sound) { sound.unlock(); radio.sample(v) } }
  return (
    <div className="wwh-stack" role="group" aria-labelledby="wwh-voices">
      <p className="wwh-legend" id="wwh-voices">{say('relay.voice.choose')}</p>
      <div className="wwh-row">
        {[['a', 'one'], ['b', 'two']].map(([v, id]) => <InkButton key={v} aria-pressed={(settings.voice ?? 'a') === v} onClick={() => pick(v)}>{say(`relay.voice.${id}`)}</InkButton>)}
      </div>
    </div>
  )
}

// With the sound off the words are always shown, so there is nothing to choose until it is on.
export function WordsChoice() {
  const { settings, set, say, sound } = useGame()
  if (!settings.sound) {
    return (
      <div className="wwh-stack">
        <p className="ww-body">{say('relay.soundOff')}</p>
        <div className="wwh-row"><InkButton quiet onClick={() => { set('sound', true); sound.set({ on: true }); sound.unlock() }}>{say('safe.goSound')}</InkButton></div>
      </div>
    )
  }
  return (
    <Choice legend={say('relay.words.label')} name="wwh-words" value={settings.captions} onChange={(v) => set('captions', v)}
      options={[['off', 'off'], ['with', 'with'], ['instead', 'instead']].map(([value, id]) => ({ value, label: say(`relay.words.${id}`) }))} />
  )
}

// All weather is asked about once more before it goes on, and goes off with one press (L9).
export function DialChoice() {
  const { settings, set, say } = useGame()
  const [asking, setAsking] = useState(false)
  return (
    <div className="wwh-stack">
      <Choice legend={say('relay.dial.label')} name="wwh-dial" value={settings.dial} onChange={(v) => (v === 'all' ? setAsking(true) : set('dial', 'fair'))}
        options={[{ value: 'fair', label: say('relay.dial.fair') }, { value: 'all', label: say('relay.dial.all') }]} />
      <p className="ww-small ww-quiet">{say(settings.dial === 'all' ? 'relay.dial.on.next' : 'relay.dial.fairNote')}</p>
      <Dialog open={asking} onClose={() => setAsking(false)} title={say('relay.dial.on.ask')}
        actions={<><InkButton wide onClick={() => setAsking(false)}>{say('relay.dial.on.no')}</InkButton><InkButton wide quiet onClick={() => { set('dial', 'all'); setAsking(false) }}>{say('relay.dial.on.yes')}</InkButton></>}>
        <div className="wwh-lines">{[1, 2, 3].map((n) => <p key={n} className="ww-body">{say(`relay.dial.on.${n}`)}</p>)}</div>
      </Dialog>
    </div>
  )
}
