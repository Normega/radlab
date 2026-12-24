import { useState } from 'react'
import { InkButton, KiteStage, Paper, tokens } from '../index.js'
import Teacher, { teacherBox } from '../cast/Teacher.jsx'
import { HOUR_OF, PLACES, SAMPLE_KITES, Scene } from './index.js'

// The six places, with everything a page can ask of them. ?place=ridge&hour=dusk&panel=0 opens one with no controls.
const query = () => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
const NAMES = { shed: 'the shed yard', fence: 'the fence line', hut: 'the weather hut', relay: 'the relay hut', ridge: 'the ridge', home: 'the hill' }
const WHO = { shed: ['kitemaker'], fence: ['bellkeeper'], hut: ['forecaster'], relay: ['operator'], ridge: ['bellkeeper', 'forecaster', 'kitemaker'] }
const PLAN = { rest: 2000, in: 3000, pause: 2000, out: 3000 }

export default function Scenes() {
  const [q] = useState(query)
  const [place, setPlace] = useState(PLACES.includes(q.get('place')) ? q.get('place') : 'home')
  const [hour, setHour] = useState(q.get('hour') ?? '')
  const [total, setTotal] = useState(Number(q.get('total') ?? 30))
  const [on, setOn] = useState({ kites: q.has('kites'), mast: q.has('mast'), bare: q.has('bare'), breath: q.has('breath'), zones: q.has('zones'), teacher: q.has('teacher'), locked: q.has('locked') })
  const [ring, setRing] = useState(0)
  const [panel, setPanel] = useState(q.get('panel') !== '0')
  const [pressed, setPressed] = useState('')
  const flip = (k) => setOn((v) => ({ ...v, [k]: !v[k] }))
  const spot = (label, extra) => ({ label, onPress: () => setPressed(label), ...extra })
  const lock = on.locked ? { state: 'locked', note: 'not open yet' } : {}

  return (
    <Paper as="main" hour={hour || HOUR_OF[place]} style={{ position: 'fixed', inset: 0 }}>
      <Scene place={place} hour={hour || undefined} focus={on.breath ? 'kite' : 'place'} mast={on.mast} bare={on.bare} ring={ring} total={total}
        kites={on.kites ? SAMPLE_KITES : undefined} calm={on.locked ? undefined : SAMPLE_KITES[3]} lively={on.locked ? undefined : SAMPLE_KITES[0]}
        onReady={() => { window.__sceneReady = (window.__sceneReady ?? 0) + 1 }}
        spots={{
          door: spot("fly today's kites"), list: spot('kite list'), line: spot(`${total} rounds on the hill`), mast: spot('the relay hut'),
          board: spot("the forecaster's board", lock), wall: spot('the wind chart', lock),
          ...(!on.locked && { calm: spot('your calm kite'), lively: spot('your lively kite') }),
        }}>
        {(l) => (
          <>
            {on.breath && l.teacher && (
              <div style={{ position: 'absolute', left: l.quiet.x, top: l.quiet.y, width: l.quiet.w, height: l.quiet.h }}>
                <KiteStage plan={PLAN} parts={{ ...PLAN, out: 1800, rest: 0 }} colour="rose" label="a kite being made" />
              </div>
            )}
            {on.teacher && l.teachers.map((t, i) => {
              const { feetX, feetY } = teacherBox(t.height)
              return <Teacher key={WHO[place][i]} who={WHO[place][i]} pose={i ? 'wait' : 'speak'} size={t.height} hour={l.hour} facing={t.face === 'l' ? 'left' : 'right'} style={{ position: 'absolute', left: t.x - feetX, top: t.y - feetY }} />
            })}
            {on.zones && <Zones l={l} />}
          </>
        )}
      </Scene>
      <div style={{ position: 'absolute', left: 8, top: 8, zIndex: 5, maxWidth: 'calc(100% - 16px)' }}>
        <InkButton quiet onClick={() => setPanel((v) => !v)} aria-expanded={panel} style={{ display: q.get('panel') === '0' ? 'none' : undefined }}>{NAMES[place]}</InkButton>
        {panel && (
          <div style={{ marginTop: 8, padding: 12, background: tokens.cream, color: tokens.ink, border: `2px solid ${tokens.ink}`, display: 'flex', flexWrap: 'wrap', gap: 8, maxWidth: 420 }}>
            <Pick label="place" value={place} onChange={setPlace} options={PLACES} />
            <Pick label="hour" value={hour} onChange={setHour} options={['', ...tokens.hours]} />
            <Pick label="rounds" value={total} onChange={(v) => setTotal(Number(v))} options={[0, 1, 3, 8, 14, 30, 120, 400, 1000]} />
            {Object.keys(on).map((k) => (
              <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 48, padding: '0 6px' }}><input type="checkbox" checked={on[k]} onChange={() => flip(k)} style={{ width: 20, height: 20 }} />{k}</label>
            ))}
            {place === 'fence' && <InkButton quiet onClick={() => setRing((n) => n + 1)}>ring</InkButton>}
            <p className="ww-small" role="status" style={{ width: '100%' }}>{pressed && `pressed: ${pressed}`}</p>
          </div>
        )}
      </div>
    </Paper>
  )
}

const Pick = ({ label, value, onChange, options }) => (
  <label style={{ display: 'grid', gap: 2, font: '14px/1.3 inherit' }}>{label}
    <select value={value} onChange={(e) => onChange(e.target.value)} style={{ minHeight: 48, font: 'inherit', fontSize: 16 }}>{options.map((o) => <option key={o} value={o}>{o === '' ? 'its own' : o}</option>)}</select>
  </label>
)

function Zones({ l }) {
  const box = (r, name, c) => <div key={name} style={{ position: 'absolute', left: r.x, top: r.y, width: r.w, height: r.h, outline: `2px dashed ${c}`, color: c, font: '14px sans-serif', pointerEvents: 'none' }}>{name}</div>
  const dot = (p, name, c) => <div key={name} style={{ position: 'absolute', left: p.x - 5, top: p.y - 5, width: 10, height: 10, borderRadius: 9, background: c, pointerEvents: 'none' }} />
  return (
    <>
      {['quiet', 'controls', 'talk', 'rest'].filter((k) => l[k]).map((k) => box(l[k], k, '#c0263c'))}
      {l.teachers.map((t, i) => box({ x: t.x - t.height * 0.2, y: t.y - t.height, w: t.height * 0.4, h: t.height }, `teacher ${i}`, '#1f3fae'))}
      {l.ties.map((p, i) => dot(p, `tie${i}`, '#c0263c'))}
      {l.kiteSpots.map((p, i) => dot(p, `spot${i}`, '#1f3fae'))}
      {Object.entries(l.figures).map(([k, f]) => box({ x: f.x - f.height * 0.25, y: f.y - f.height, w: f.height * 0.5, h: f.height }, k, '#7a4a00'))}
    </>
  )
}
