import { useCallback, useEffect, useRef, useState } from 'react'
import { guideAt, guideSchedule, planOf } from '../core/index.js'
import { VOICES } from '../listen/index.js'
import { createRadio } from '../listen/radio.js'
import { Card, InkButton, Label } from '../look/index.js'
import { BED_NOTES, SOUNDS } from './names.js'
import { createSound } from './index.js'
import './soundSheet.css'

// Every sound in the game on one page, for listening to. Nothing plays until a button is
// pressed. The words are for the people making the game; none of them is in it.

const PART = { rest: 'rest', in: 'breathe in', pause: 'pause', out: 'breathe out' }
const SWITCHES = [['on', 'sound'], ['bells', 'bells'], ['bed', 'background']]
const PLAN = 'even', SIZE = 'medium'
const CLIP = { clip: 'T5.n.long', voice: Object.keys(VOICES)[0] }
const HAND = 140            // the pretend player is this late at every turn, as a person is

export default function SoundSheet() {
  const [set, setSet] = useState({ on: true, bells: true, bed: true })
  const [place, setPlace] = useState(null)
  const [radioOn, setRadioOn] = useState(false)
  const [demo, setDemo] = useState(null)         // { kind, part }
  const [note, setNote] = useState('')
  const tools = useRef(null)
  const timers = useRef([])

  useEffect(() => {
    const sound = createSound()
    const voice = createRadio({ context: sound.context, out: sound.voiceOut })
    tools.current = { sound, voice }
    const held = timers
    return () => { held.current.forEach(clearTimeout); voice.close(); sound.close(); tools.current = null }
  }, [])

  const endDemo = useCallback(() => {
    timers.current.forEach(clearTimeout); timers.current = []
    const { sound, voice } = tools.current
    sound.quiet(); sound.breeze(null); voice.fade(); sound.over()
    setDemo(null)
  }, [])

  const press = (fn) => () => { const { sound } = tools.current; sound.unlock(); fn(sound) }

  const change = (key) => (e) => {
    const next = { ...set, [key]: e.target.checked }
    setSet(next)
    tools.current.sound.set(next)
  }

  const flyKite = (kind) => press(async (sound) => {
    endDemo()
    setNote('')
    const schedule = guideSchedule(PLAN, SIZE)
    if (kind === 'voice') {
      setPlace('relay'); sound.bed('relay')
      setRadioOn(true); sound.radio(true)
      const got = await tools.current.voice.preload([CLIP.clip], CLIP.voice)
      if (!tools.current) return
      if (!got[CLIP.clip]) { setNote('the recording did not load, so this one has no voice'); kind = 'bells' }
    }
    const begun = performance.now() + (kind === 'voice' ? 4000 : 600)
    const at = (ms, fn) => timers.current.push(setTimeout(fn, begun + ms - performance.now()))
    setDemo({ kind, part: 'soon' })
    at(0, () => {
      if (kind !== 'memory') sound.ring(schedule, begun, { far: kind === 'far' })
      if (kind === 'voice' && tools.current.voice.speak({ ...CLIP, playAt: 600 }, begun)) sound.under(begun + 700, begun + 9200)
    })
    schedule.turns.forEach((t) => {
      at(t.at, () => setDemo({ kind, part: guideAt(schedule, t.at).part }))
      if (t.part === 'in' || t.part === 'out') {
        at(t.at + HAND, () => sound.breeze(t.part))
        at(t.at + t.ms + HAND, () => sound.breeze(null))
      }
    })
    at(schedule.ms + 700, () => { sound.play('flight', { parts: planOf(PLAN, SIZE) }); setDemo(null) })
  })

  const stopAll = () => {
    endDemo()
    tools.current.sound.stop()
    setPlace(null); setRadioOn(false)
  }

  return (
    <main className="ww ws">
      <header className="ws-head">
        <h1 className="ww-title">sounds</h1>
        <p>every sound in windward. nothing plays until you press it. all of it is made in code and none of it has been heard by a person yet.</p>
        <p>set your volume with &ldquo;one kite, under a voice&rdquo; first, then try the rest at that level. a phone and headphones will sound quite different.</p>
        <fieldset className="ws-switches">
          <legend className="ww-label">settings</legend>
          {SWITCHES.map(([key, label]) => (
            <label key={key} className="ws-switch"><input type="checkbox" checked={set[key]} onChange={change(key)} /> {label}</label>
          ))}
        </fieldset>
      </header>
      <div className="ws-stop"><InkButton data-stop onClick={stopAll}>stop everything</InkButton></div>

      <Section title="a whole kite" about="the bells ring the plan, 4 in and 4 out. the breeze is a pretend player holding the button, a little late, as people are. then the kite goes up.">
        {[['bells', 'one kite, with bells'], ['voice', 'one kite, under a voice'], ['memory', 'one kite, from memory'], ['far', 'one kite, bells far off']].map(([kind, label]) => (
          <InkButton key={kind} data-demo={kind} held={demo?.kind === kind} onClick={flyKite(kind)}>{label}</InkButton>
        ))}
        <p className="ws-now" data-part={demo?.part ?? ''}>{demo ? PART[demo.part] ?? 'in a moment' : 'press one'}</p>
        <p role="status">{note}</p>
      </Section>

      {SOUNDS.map(({ group, items }) => (
        <Section key={group} title={group} list={items.map(({ name, label, what, when }) => (
          <li key={name}>
            <InkButton data-sound={name} aria-describedby={`ws-${name}`} onClick={press((s) => (name === 'radioSwitch' ? toggleRadio(s) : s.play(name)))}>
              {name === 'radioSwitch' ? (radioOn ? 'radio off' : 'radio on') : label ?? name}
            </InkButton>
            <p id={`ws-${name}`}><span>{what}</span><small>{when}</small></p>
          </li>
        ))} />
      ))}

      <Section title="the breeze" about="plays while a button is held, whoever is right or late. hold one down.">
        {['in', 'out'].map((kind) => (
          <InkButton key={kind} data-breeze={kind}
            onPointerDown={press((s) => s.breeze(kind))} onPointerUp={() => tools.current.sound.breeze(null)}
            onPointerLeave={() => tools.current.sound.breeze(null)} onPointerCancel={() => tools.current.sound.breeze(null)}
            onKeyDown={(e) => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) press((s) => s.breeze(kind))() }}
            onKeyUp={() => tools.current.sound.breeze(null)} onBlur={() => tools.current?.sound.breeze(null)}>
            {PART[kind]}
          </InkButton>
        ))}
      </Section>

      <Section title="a quiet bed for each place" about="give each one a minute. they change slowly and never come round again." list={Object.entries(BED_NOTES).map(([name, what]) => (
        <li key={name}>
          <InkButton data-bed={name} aria-pressed={place === name} held={place === name} aria-describedby={`ws-bed-${name}`}
            onClick={press((s) => { const next = place === name ? null : name; setPlace(next); s.bed(next) })}>{name}</InkButton>
          <p id={`ws-bed-${name}`}><span>{what}</span></p>
        </li>
      ))} />
    </main>
  )

  function toggleRadio(sound) {
    sound.radio(!radioOn)
    setRadioOn(!radioOn)
  }
}

function Section({ title, about, list, children }) {
  return (
    <section className="ws-section">
      <Card>
        <Label as="h2">{title}</Label>
        {about && <p className="ws-about">{about}</p>}
        {list ? <ul className="ws-list">{list}</ul> : <div className="ws-row">{children}</div>}
      </Card>
    </section>
  )
}
