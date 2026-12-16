import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { BreOp } from '../../components/study/bre/BreTask'
import { loadBreMedia } from '../../components/study/bre/breMedia'
import { mainScript } from '../../components/study/bre/breScript'
import { PRACTICE_PROMPTS, TRAINING_LIVE, trainingAudios } from '../../components/study/bre/breTraining'

// No-save preview of the Breath Attention study's training (captions, extra practice prompts) and of the
// clip position, outside any session. Route: /admin/breath-attention-preview (AdminRoute).
// It plays the study's own timeline operations with stand-in log functions, so nothing is written and no
// marker is sent. Whether the study itself uses the captions or prompts is TRAINING_LIVE in breTraining.js.

const PARTS = {
  training: { label: 'Training recording', ids: ['training'] },
  practice: { label: '2-minute practice',  ids: ['screen6', 'guided_practice'] },
  clips:    { label: 'Two film clips',     ids: ['clip_n1', 'clip_n2'] },
}
const CONDITIONS = { sf: 'Sense foraging', em: 'Breath monitoring' }
const noop = async () => null

export default function BreathAttentionPreview() {
  const [params] = useSearchParams()
  const [condition, setCondition] = useState(params.get('condition') === 'em' ? 'em' : 'sf')
  const [captions, setCaptions] = useState(params.get('captions') !== '0')
  const [prompts, setPrompts] = useState(params.get('prompts') !== '0')
  const [part, setPart] = useState(null)
  const [media, setMedia] = useState(null)
  const [error, setError] = useState('')
  const [index, setIndex] = useState(0)

  const script = useMemo(() => mainScript({ version: 'main', condition, sequence: 1 }), [condition])
  const ops = part ? script.filter(o => PARTS[part].ids.includes(o.id)) : []
  const stop = () => { setPart(null); setMedia(null); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}) }

  async function play(which) {
    setError(''); setIndex(0); setPart(which); setMedia(null)
    document.documentElement.requestFullscreen?.().catch(() => {})
    const clips = script.filter(o => PARTS[which].ids.includes(o.id) && o.kind === 'clip').map(o => o.clip)
    try { setMedia(await loadBreMedia(supabase, { clips, audios: which === 'clips' ? [] : trainingAudios(condition, { prompts: true }) })) }
    catch (err) { setError(`Could not load the files: ${err?.message ?? err}`); setPart(null) }
  }

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') { setPart(null); setMedia(null) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (part) {
    return (
      <div style={S.stage}>
        <button type="button" style={S.exit} onClick={stop}>End preview</button>
        {!media && <p style={S.text}>Loading…</p>}
        {media && <BreOp key={`${part}-${index}`} op={ops[index]} paused={false} media={media} mark={noop} log={noop}
          condition={condition} training={{ captions, prompts }}
          onDone={() => (index + 1 < ops.length ? setIndex(index + 1) : stop())} />}
      </div>
    )
  }

  return (
    <div style={S.page}>
      <h1 style={S.h1}>Breath Attention: training preview</h1>
      <p style={S.text}>
        Nothing is saved here. In the study, captions are <b>{TRAINING_LIVE.captions ? 'on' : 'off'}</b> and the extra
        practice prompts are <b>{TRAINING_LIVE.prompts ? 'on' : 'off'}</b>.
      </p>
      {error && <p role="alert" style={{ ...S.text, fontWeight: 600 }}>{error}</p>}

      <div style={S.row}>
        {Object.entries(CONDITIONS).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={condition === k} style={condition === k ? S.on : S.btn} onClick={() => setCondition(k)}>{label}</button>
        ))}
      </div>
      <label style={S.check}><input type="checkbox" checked={captions} onChange={e => setCaptions(e.target.checked)} /> Captions during the training recording</label>
      <label style={S.check}><input type="checkbox" checked={prompts} onChange={e => setPrompts(e.target.checked)} /> Extra prompts during the 2-minute practice</label>

      <div style={S.row}>
        {Object.entries(PARTS).map(([k, p]) => <button key={k} type="button" style={S.on} onClick={() => play(k)}>Play: {p.label}</button>)}
      </div>

      <h2 style={S.h2}>Practice prompts, {CONDITIONS[condition].toLowerCase()}</h2>
      <ol style={S.list}>
        {PRACTICE_PROMPTS[condition].map(p => <li key={p.audio} style={S.li}><b>{p.at / 1000} s</b> {p.text}</li>)}
      </ol>
    </div>
  )
}

const FONT = '"DM Sans",system-ui,sans-serif'
const btn = { padding: '8px 24px', borderRadius: 24, border: '1px solid var(--bd)', background: '#fff', color: 'var(--tx)', fontSize: 16, fontWeight: 600, fontFamily: FONT, cursor: 'pointer' }
const S = {
  page:  { minHeight: '100vh', maxWidth: 720, margin: '0 auto', padding: '40px 16px', display: 'flex', flexDirection: 'column', gap: 24, fontFamily: FONT, color: 'var(--tx)' },
  // the same shell as a participant's session (SessionEntry): a fixed, scrolling page above everything else
  stage: { position: 'fixed', inset: 0, zIndex: 200, overflowY: 'auto', background: 'var(--bg)', padding: '40px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: FONT },
  exit:  { ...btn, position: 'fixed', top: 8, right: 8, padding: '4px 16px', fontSize: 12, zIndex: 1 },
  h1:    { fontSize: 28, margin: 0 },
  h2:    { fontSize: 20, margin: 0 },
  text:  { fontSize: 16, lineHeight: 1.6, margin: 0 },
  row:   { display: 'flex', flexWrap: 'wrap', gap: 8 },
  check: { display: 'flex', gap: 8, alignItems: 'center', fontSize: 16 },
  btn,
  on:    { ...btn, background: 'var(--pk)', borderColor: 'var(--pk)', color: '#fff' },
  list:  { margin: 0, paddingLeft: 24 },
  li:    { fontSize: 16, lineHeight: 1.6, marginBottom: 8 },
}
