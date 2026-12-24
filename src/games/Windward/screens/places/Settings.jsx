import { useState } from 'react'
import { Card, Dialog, InkButton } from '../../look'
import { profileView } from '../../career'
import { CONTROLS } from '../../controls'
import { has } from '../../words'
import { useGame } from '../shell/useGame'
import Wall from './parts/Wall'
import Records from './parts/Records'
import SizeChoice from './parts/SizeChoice'
import { DialChoice, VoiceChoice, WordsChoice } from './parts/RelayChoices'
import { Choice, Ways, useHeading } from './parts/Place'
import { dateWords, evenSeconds, todayOf } from './parts/model'
import { SIZES, preselectSize } from '../../core'

export default function Settings() {
  const { state, go, set, say, settings, controlId } = useGame()
  const p = profileView(state)
  const title = useHeading('settings')
  const cut = preselectSize(state.first?.kites ?? []).size
  const onOff = (name, legend, words = ['set.on', 'set.off']) => (
    <Choice legend={say(legend)} name={`wwh-${name}`} value={settings[name] === true} onChange={(v) => set(name, v)}
      options={[{ value: true, label: say(words[0]) }, { value: false, label: say(words[1]) }]} />
  )
  return (
    <Wall kind="bench" data-screen="settings">
      <Ways back={() => go('profile')} backWord="list.profile" />
      <div className="wwh-pile">
        <Card pin className="wwh-sheet" seed="s1">
          <h1 className="ww-title" ref={title} tabIndex={-1}>{say('set.title')}</h1>
          <Part>
            <Choice legend={say('set.control')} name="wwh-control" value={controlId} onChange={(id) => set('control', id)}
              options={Object.values(CONTROLS).filter((c) => !c.experimental).map((c) => ({ value: c.id, label: has(`press.${c.id}.name`) ? say(`press.${c.id}.name`) : c.name }))} />
            <p className="ww-body">{say(`press.${controlId}.how.1`)}</p>
            <p className="ww-small ww-quiet">{say('set.control.note')}</p>
          </Part>
          {state.met && (
            <Part>
              <SizeChoice cut={cut} sizes={SIZES.map((size) => ({ size, seconds: evenSeconds(size), yours: size === p.size }))} />
              <p className="ww-small ww-quiet">{say('size.air')}</p>
            </Part>
          )}
        </Card>
        <Card tilt="r" className="wwh-sheet" seed="s2">
          <Part>{onOff('sound', 'set.sound')}</Part>
          {settings.sound && (
            <>
              <Part>{onOff('bells', 'set.bells.note', ['set.bells.on', 'set.bells.off'])}</Part>
              <Part>{onOff('breeze', 'set.breeze')}</Part>
            </>
          )}
          <Part>{onOff('motion', 'set.motion')}</Part>
        </Card>
        {(state.levels[4].open || settings.dial === 'all') && (
          <Card className="wwh-sheet" seed="s3" as="section" aria-labelledby="wwh-relay">
            <h2 className="ww-say" id="wwh-relay">{say('name.place.relay')}</h2>
            <Part><VoiceChoice /></Part>
            <Part><WordsChoice /><p className="ww-small ww-quiet">{say('relay.words.note')}</p></Part>
            <Part><DialChoice /></Part>
          </Card>
        )}
        {(state.nine.open || p.quicker.off) && <Quicker quicker={p.quicker} />}
        <Card className="wwh-sheet wwh-pencil" seed="s4" as="section" aria-labelledby="wwh-remind">
          <h2 className="ww-say" id="wwh-remind">{say('profile.reminders')}</h2>
          <p className="ww-body wwh-under">{say('profile.reminders.guest')}</p>
          <p className="ww-body">{say('reminders.notYet')}</p>
          <ul className="wwh-later">{['weekly', 'alternate', 'daily'].map((k) => <li key={k}>{say(`remind.${k}`)}</li>)}</ul>
        </Card>
        <Card tilt="l" className="wwh-sheet" seed="s5" as="section" aria-labelledby="wwh-records">
          <h2 className="ww-say" id="wwh-records">{say('profile.records')}</h2>
          <p className="ww-body wwh-under">{say('records.what')}</p>
          <Records />
          <hr className="ww-rule" />
          <Clear />
        </Card>
      </div>
    </Wall>
  )
}

function Quicker({ quicker }) {
  const { state, add, say } = useGame()
  return (
    <Card className="wwh-sheet" seed="s6" as="section" aria-labelledby="wwh-quicker">
      <h2 className="ww-say" id="wwh-quicker">{say('quicker.title')}</h2>
      <p className="ww-body wwh-under">{say('profile.quicker.limits')}</p>
      {quicker.off && (
        <Part>
          <p className="ww-body">{say('profile.quicker.off', { date: dateWords(dayIso(state.quickerOff.day), todayOf(state)) })}</p>
          {quicker.clearable ? <InkButton onClick={() => add('quickerOn')}>{say('profile.quicker.on')}</InkButton> : <p className="ww-body wwh-why">{say('profile.quicker.wait')}</p>}
        </Part>
      )}
    </Card>
  )
}
const dayIso = (day) => new Date(day * 86400000).toISOString().slice(0, 10)
const Part = ({ children }) => <div className="wwh-part">{children}</div>

// Clearing everything: said plainly, and asked once.
function Clear() {
  const { store, say, sound, restart } = useGame()
  const [asking, setAsking] = useState(false)
  const [failed, setFailed] = useState(false)
  const clear = () => {
    setAsking(false)
    if (!store.clear()) { setFailed(true); return }
    sound.stop()
    restart()                                          // whoever comes next is new here, and must see the first notice
  }
  return (
    <div className="wwh-stack">
      <div className="wwh-row"><InkButton quiet onClick={() => setAsking(true)}>{say('profile.delete')}</InkButton></div>
      {failed && <p className="ww-body" role="alert">{say('records.notCleared')}</p>}
      <Dialog open={asking} onClose={() => setAsking(false)} title={say('profile.delete.ask')}
        actions={<><InkButton wide onClick={() => setAsking(false)}>{say('profile.delete.no')}</InkButton><InkButton wide quiet onClick={clear}>{say('profile.delete.yes')}</InkButton></>}>
        <p className="ww-body">{say('records.clearWhat')}</p>
      </Dialog>
    </div>
  )
}
