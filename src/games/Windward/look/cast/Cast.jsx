import { useEffect, useRef, useState } from 'react'
import { Card, Paper, Speech } from '../ui/Paper.jsx'
import { InkButton, Label } from '../ui/controls.jsx'
import { HOURS, STOCKS, bake, deviceDensity, drawHour } from '../paper/index.js'
import { say } from '../../words/index.js'
import Teacher, { teacherBox } from './Teacher.jsx'
import TeacherMark from './Mark.jsx'
import { WHO } from './people.js'
import { POSES } from './poses.js'

// The cast sheet: every teacher, every pose, near and far, on every hour's paper.
// The words here are labels for builders and lines from the script; nothing on this page is in the game.

const EXTRA = { bellkeeper: ['ring'], forecaster: ['sheet'] }
const PLACE = { kitemaker: 'morning', bellkeeper: 'noon', forecaster: 'overcast', operator: 'night' }
const LINE = { kitemaker: 'l1.close.2', bellkeeper: 'l2.open.3', forecaster: 'l3.open.3', operator: 'relay.meet.3' }
const ON_HILL = { kitemaker: 'work', bellkeeper: 'wait', forecaster: 'work', operator: 'speak' }
const name = (who) => say(`name.who.${who}`)

// A small hill at one hour with figures standing on it.
function Hill({ hour, w = 328, h = 250, children }) {
  const ref = useRef(null)
  useEffect(() => {
    bake(w, h, (ctx, o) => drawHour(ctx, o, hour, { seed: 'cast' }), { canvas: ref.current, dpr: deviceDensity() })
  }, [hour, w, h])
  return (
    <div className="ct-hill" style={{ width: w, height: h }}>
      <canvas ref={ref} style={{ width: w, height: h }} aria-hidden="true" />
      {children}
    </div>
  )
}

// A figure placed by its feet: x and y are where the feet stand, from the left and the top.
function Stand({ x, y, size, ...rest }) {
  const b = teacherBox(size)
  return <Teacher size={size} style={{ position: 'absolute', left: x - b.feetX, top: y - b.feetY }} {...rest} />
}

export default function Cast() {
  const q = new URLSearchParams(window.location.search)
  const [hour, setHour] = useState(q.get('hour') || 'morning')
  const [still, setStill] = useState(q.has('still'))
  const [pose, setPose] = useState(q.get('pose') || 'work')
  const [facing, setFacing] = useState('right')
  const dark = STOCKS[hour].dark

  return (
    <Paper as="main" hour={hour} className="ct">
      <header className="ct-head">
        <h1 className="ww-title">the cast</h1>
        <p className="ww-body ct-note">four teachers on one pinned rig. no mouths, no brows: feeling is in posture and hands. they move in steps, twelve a second, and hold still under reduced motion.</p>
        <div className="ct-row" role="group" aria-label="paper for the hour">
          {HOURS.map((hr) => <InkButton key={hr} quiet={hr !== hour} aria-pressed={hr === hour} onClick={() => setHour(hr)}>{hr}</InkButton>)}
        </div>
        <div className="ct-row">
          <InkButton quiet aria-pressed={still} onClick={() => setStill((v) => !v)}>{still ? 'let them move' : 'hold them still'}</InkButton>
          <InkButton quiet onClick={() => setFacing((f) => (f === 'right' ? 'left' : 'right'))}>face the other way</InkButton>
        </div>
      </header>

      <section className="ct-section">
        <h2 className="ww-name">one pose at a time</h2>
        <p className="ww-small ct-note">press a pose and watch them get there: five steps, then they settle.</p>
        <div className="ct-row" role="group" aria-label="pose">
          {[...POSES, 'ring', 'sheet'].map((p) => <InkButton key={p} quiet={p !== pose} aria-pressed={p === pose} onClick={() => setPose(p)}>{p}</InkButton>)}
        </div>
        <div className="ct-line">
          {WHO.map((who) => (
            <figure key={who} className="ct-fig">
              <Teacher who={who} pose={who === 'bellkeeper' || pose !== 'ring' ? (who === 'forecaster' || pose !== 'sheet' ? pose : 'wait') : 'wait'}
                size={200} hour={hour} facing={facing} still={still} label={`${name(who)}, ${pose}`} />
              <figcaption><Label plum={!dark}>{name(who)}</Label></figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="ct-section">
        <h2 className="ww-name">on every hour's paper</h2>
        <p className="ww-small ct-note">at phone size (96), with the next teacher small on the far hill. each is cut from the hour's own stock; nothing is lit.</p>
        <div className="ct-grid">
          {HOURS.map((hr) => (
            <figure key={hr} className="ct-fig">
              <Hill hour={hr}>
                <Stand who="bellkeeper" far size={34} x={236} y={148} hour={hr} still={still} />
                <Stand who="forecaster" far size={26} x={92} y={139} hour={hr} still={still} facing="left" />
                {WHO.map((who, i) => <Stand key={who} who={who} pose={ON_HILL[who]} size={96} x={48 + i * 78} y={228} hour={hr} still={still} facing={i > 1 ? 'left' : 'right'} />)}
              </Hill>
              <figcaption className="ww-small" style={{ color: 'var(--ww-on-page)' }}>{hr}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      {WHO.map((who) => (
        <section key={who} className="ct-section">
          <h2 className="ww-name">{name(who)}</h2>
          <div className="ct-poses">
            {[...POSES, ...(EXTRA[who] ?? [])].map((p) => (
              <figure key={p} className="ct-fig">
                <Teacher who={who} pose={p} size={132} hour={hour} facing={facing} still={still} label={`${name(who)}, ${p}`} />
                <figcaption className="ww-small" style={{ color: 'var(--ww-on-page)' }}>{p}</figcaption>
              </figure>
            ))}
            {who === 'operator' && (
              <figure className="ct-fig">
                <Teacher who={who} pose="hand" object="book" size={132} hour={hour} facing={facing} still={still} />
                <figcaption className="ww-small" style={{ color: 'var(--ww-on-page)' }}>hand, the book</figcaption>
              </figure>
            )}
            {['wait', 'fly', 'down'].map((p) => (
              <figure key={`e${p}`} className="ct-fig">
                <Teacher who={who} pose={p} empty size={132} hour={hour} facing={facing} still={still} />
                <figcaption className="ww-small" style={{ color: 'var(--ww-on-page)' }}>{p}, empty</figcaption>
              </figure>
            ))}
          </div>
        </section>
      ))}

      <section className="ct-section">
        <h2 className="ww-name">far, and in solid black</h2>
        <p className="ww-small ct-note">the small figure seen before they are met (72, 56, 40, 28), and each teacher as a cut-out with nothing but an outline.</p>
        <div className="ct-poses">
          {WHO.map((who) => [72, 56, 40, 28].map((s) => <Teacher key={who + s} who={who} far size={s} hour={hour} still={still} />))}
        </div>
        <div className="ct-poses">
          {WHO.map((who) => <Teacher key={who} who={who} pose="wait" ink size={132} />)}
          {WHO.map((who) => <Teacher key={`${who}w`} who={who} pose="work" ink size={132} />)}
          {WHO.map((who) => <Teacher key={`${who}s`} who={who} pose="wait" ink size={56} />)}
        </div>
      </section>

      <section className="ct-section">
        <h2 className="ww-name">beside a speech card</h2>
        <p className="ww-small ct-note">on a small phone the whole figure will not fit beside a card, so the card carries a bust (56). in lists, a mark (24).</p>
        <div className="ct-grid">
          {WHO.map((who) => (
            <div key={who} className="ct-phone">
              <Speech who={<span className="ct-who"><Teacher who={who} bust size={56} />{name(who)}</span>}>
                <p className="ww-say">{say(LINE[who])}</p>
              </Speech>
              <Paper hour={PLACE[who]} className="ct-strip">
                <Teacher who={who} pose="speak" size={150} hour={PLACE[who]} still={still} />
                <Card snug className="ct-list">
                  {WHO.map((w) => (
                    <p key={w} className="ww-body ct-mark"><TeacherMark who={w} /> {name(w)}</p>
                  ))}
                </Card>
              </Paper>
            </div>
          ))}
        </div>
        <div className="ct-poses" style={{ marginTop: 24 }}>
          {WHO.map((who) => [40, 56, 72].map((s) => <Teacher key={who + s} who={who} bust size={s} />))}
        </div>
      </section>
    </Paper>
  )
}
