import { useEffect, useRef, useState } from 'react'
import { Card, InkButton, Label, ListRow, Rows } from '../../look'
import { logBook } from '../../career'
import { episodeOf } from '../../listen/index.js'
import { useGame } from '../shell/useGame'
import Wall from './parts/Wall'
import { Two, Ways, useHeading, useSheet } from './parts/Place'
import { useRadio } from './parts/RelayChoices'

const GAP = 700                                        // between one piece and the next, ms

// The operator's log book (L24): every episode heard to its end, to read or to play.
export default function Log() {
  const { state, args, go, say } = useGame()
  const heard = logBook(state).map(episodeOf)
  const asked = heard.find((e) => `${e.serial}.${e.episode}` === args.episode) ?? null
  const title = useSheet('log', asked?.title ?? null, (name) => `[data-episode="${name}"]`)
  const open = (e) => go('log', { episode: `${e.serial}.${e.episode}` }, { replace: !!asked })
  return (
    <Wall kind="relay" data-screen="log">
      <Ways shut={asked && (() => go('log', {}, { replace: true }))} />
      <Two open={!!asked}
        first={(
          <Card className="wwh-sheet wwh-book" seed="log" edge="cut">
            <h1 className="ww-title" ref={title} tabIndex={-1}>{say('relay.log.title')}</h1>
            <p className="ww-body ww-quiet wwh-under">{say(heard.length ? 'relay.log.note' : 'relay.log.empty')}</p>
            {heard.length > 0 && (
              <Rows>
                {heard.map((e) => (
                  <ListRow key={e.title} kite={<span className="wwh-number">{e.episode}</span>} name={e.title} line={e.log.toLowerCase()}
                    onPress={() => open(e)} data-episode={e.title} aria-current={asked === e || undefined} />
                ))}
              </Rows>
            )}
          </Card>
        )}
        second={asked && <Episode key={asked.title} e={asked} />} />
    </Wall>
  )
}

function Episode({ e }) {
  const { say, settings, sound } = useGame()
  const radio = useRadio()
  const [at, setAt] = useState(null)                   // the piece being spoken, or null
  const [silent, setSilent] = useState(false)          // the recordings did not load
  const run = useRef(0)
  const title = useHeading(e.title)
  const voice = settings.voice ?? 'a'
  const stop = () => { run.current++; radio.fade(); sound.over(); setAt(null) }
  useEffect(() => () => { run.current++ }, [])

  async function play() {
    const mine = ++run.current
    const live = () => run.current === mine
    const clips = e.pieces.map((_, i) => `${e.serial}.${e.episode}.${i + 1}`)
    setSilent(false)
    sound.unlock()
    setAt(0)
    radio.preload(clips, voice)
    for (let i = 0; i < clips.length && live(); i++) {
      const ok = await radio.waitFor(clips[i], voice)
      if (!live()) return
      setAt(i)
      if (!ok || !radio.speak({ clip: clips[i], voice, playAt: 0 }, performance.now())) { setSilent(true); break }
      sound.under(performance.now(), performance.now() + 15000)
      await until(() => !live() || radio.speaking, 1000)
      await until(() => !live() || !radio.speaking, 20000)
      await wait(GAP)
    }
    if (live()) { sound.over(); setAt(null) }
  }
  return (
    <Card className="wwh-sheet wwh-slip wwh-book" seed={`ep${e.title}`} edge="cut" as="section" aria-labelledby="wwh-episode">
      <Label plum>{e.story}</Label>
      <h2 className="ww-say" id="wwh-episode" ref={title} tabIndex={-1}>{e.title}</h2>
      {!settings.sound && <p className="ww-small ww-quiet">{say('relay.soundOff')}</p>}
      {settings.sound && (
        <div className="wwh-row wwh-play">
          {at === null ? <InkButton onClick={play}>{say('relay.log.play')}</InkButton> : <InkButton onClick={stop} aria-pressed="true">{say('relay.log.stop')}</InkButton>}
          {silent && <p className="ww-small" role="status">{say('relay.noSound')}</p>}
        </div>
      )}
      <ol className="wwh-pieces">
        {e.pieces.map((text, i) => <li key={i} className={at === i ? 'is-said' : ''}>{text.toLowerCase()}</li>)}
      </ol>
      <hr className="ww-rule" />
      <p className="ww-body">{say('relay.logLine', { line: e.log.toLowerCase() })}</p>
    </Card>
  )
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(test, most) { for (let ms = 0; ms < most && !test(); ms += 100) await wait(100) }
