// /camera-scope: Camera Scope, a self-test of breathing measured by an ordinary
// camera against a Minew E8S tag (lab only, LabOnlyRoute).
//
// One phone does both jobs: its front camera films the shoulders while Chrome
// listens to the tag's Bluetooth broadcasts, so both are on one clock. A guided
// session of about 9 minutes (normal, slow, holds, shallow, talking, posture
// changes, empty chair) ends with a comparison on the phone and one file to
// save. Video is read frame by frame and dropped; nothing is uploaded.
//
// Tracking: src/games/shared/breath/cameraBreath.js. Breath detection and
// scoring: breathEvents.js. Steps, file and simulation: cameraScopeSession.js.
// Tag: useE8sAdvertisements.js, as in Tag Scope. ?sim=1 runs without hardware.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import PageShell from '../../components/ui/PageShell'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Chip from '../../components/ui/Chip'
import Field from '../../components/ui/Field'
import GuidedRun from './GuidedRun'
import Results from './Results'
import BreathMap from './BreathMap'
import LiveView from './LiveView'
import { useCameraFrames } from '../../games/shared/breath/useCameraFrames'
import { useE8sAdvertisements, FLAG_URL } from '../../games/shared/breath/useE8sAdvertisements'
import { createE8sProcessor, createReceptionStats } from '../../games/shared/breath/e8sSignal.js'
import { fileStamp } from '../../games/shared/breath/beltScopeSignal.js'
import { createCameraProcessor, createSimPerson } from '../../games/shared/breath/cameraBreath.js'
import { createLiveBreath } from '../../games/shared/breath/liveBreath.js'
import { scoreSession } from '../../games/shared/breath/breathEvents.js'
import { STEPS, GET_READY_S, cameraTrace, buildSessionFile, createSimSession } from '../../games/shared/breath/cameraScopeSession.js'
import { PLACEMENTS } from '../../games/shared/breath/tagScopeStream.js'

const PAGE_VERSION = '1.0'
const STATS_MS = 500
const SIM_W = 280, SIM_H = 480, SIM_FPS = 12
const LIVE_FOCUS_Y = 0.65        // keep the shoulders in view when the picture is cropped
const TOTAL_MIN = Math.round(STEPS.reduce((s, x) => s + x.seconds + (x.ready ?? GET_READY_S), 0) / 60)
const DISTANCES = ['50 cm', '70 cm', '1 m', 'more than 1 m']
const emptyTag = () => ({ t: [], x: [], y: [], z: [], counts: [] })
const addTag = (to, t, d) => { to.t.push(t); to.x.push(d.x); to.y.push(d.y); to.z.push(d.z); to.counts.push(d.counts) }

export default function CameraScope() {
  const isSim = new URLSearchParams(useLocation().search).get('sim') === '1'
  const [phase, setPhase] = useState('setup')            // setup | live | run | results
  const [facing, setFacing] = useState('user')
  const [voice, setVoice] = useState(true)
  const [placement, setPlacement] = useState('upper abdomen')
  const [distance, setDistance] = useState(DISTANCES[1])
  const [note, setNote] = useState('')
  const [simOn, setSimOn] = useState(false)
  const [live, setLive] = useState({ cam: null, tag: null, camT: 0, tagT: 0, now: 0 })
  const [audio, setAudio] = useState(null)
  const [result, setResult] = useState(null)
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState(false)

  const [firstTagProc] = useState(createE8sProcessor)
  const [firstRecv] = useState(createReceptionStats)
  const camProc = useRef(null)
  const breath = useRef(null)                             // live single-breath detector
  const tagLog = useRef(emptyTag())                       // the last minute of tag readings
  const tagProc = useRef(firstTagProc)
  const recv = useRef(firstRecv)
  const seen = useRef({ cam: 0, tag: 0, key: null, battery: null })
  const rec = useRef(null)                                // the open recording, or null
  const simRef = useRef(null)
  const simCanvas = useRef(null)
  const videoRef = useRef(null)

  // ── Incoming frames and tag packets ───────────────────────────────────────
  const onFrame = useCallback((t, gray, w, h) => {
    seen.current.cam = performance.now()
    const p = camProc.current
    if (!p || p.tracker.w !== w || p.tracker.h !== h) {
      if (p && rec.current) rec.current.events.push({ t, kind: 'camera_changed', w, h })
      camProc.current = createCameraProcessor({ w, h })
      breath.current = createLiveBreath()
    }
    const s = camProc.current.pushFrame(t, gray)
    if (s?.ready) breath.current.push(s.t, s.v, s.held)
  }, [])

  const onPacket = useCallback(({ t, decoded }) => {
    if (decoded.battery != null) seen.current.battery = decoded.battery
    let fresh = null
    if (decoded.type === 'acc') {
      seen.current.tag = performance.now()
      fresh = decoded.key !== seen.current.key
      seen.current.key = decoded.key
      tagProc.current.pushPacket(t, decoded.x, decoded.y, decoded.z)
      const log = tagLog.current
      addTag(log, t, decoded)
      if (log.t.length > 1200) for (const a of Object.values(log)) a.splice(0, 600)
      if (rec.current) addTag(rec.current.tag, t, decoded)
    }
    recv.current.push(t, decoded.type, fresh)
  }, [])

  const cam = useCameraFrames({ onFrame, videoRef })
  const tag = useE8sAdvertisements({ onPacket })
  const camOn = isSim ? simOn : cam.state === 'ON'
  const tagOn = isSim ? simOn : tag.state === 'LISTENING' || tag.state === 'STALLED'

  // ── Simulated person and tag ──────────────────────────────────────────────
  useEffect(() => {
    if (!simOn) return
    const person = createSimPerson({ w: SIM_W, h: SIM_H })
    const sim = createSimSession({ depthPx: 2.5 })
    simRef.current = sim
    const id = setInterval(() => {
      const t = performance.now()
      sim.at(t)
      const g = person.frame(sim.pose())
      onFrame(t, g, SIM_W, SIM_H)
      for (const p of sim.tagPackets(t)) onPacket(p)
      const ctx = simCanvas.current?.getContext('2d')
      if (ctx) {
        const img = ctx.createImageData(SIM_W, SIM_H)
        for (let i = 0; i < g.length; i++) { img.data[4 * i] = img.data[4 * i + 1] = img.data[4 * i + 2] = g[i]; img.data[4 * i + 3] = 255 }
        ctx.putImageData(img, 0, 0)
      }
    }, 1000 / SIM_FPS)
    return () => { clearInterval(id); simRef.current = null }
  }, [simOn, onFrame, onPacket])

  // ── Readouts, twice a second ──────────────────────────────────────────────
  useEffect(() => {
    const id = setInterval(() => {
      const now = performance.now()
      setLive({
        cam: camProc.current?.stats() ?? null, tag: recv.current.snapshot(now),
        camT: seen.current.cam, tagT: seen.current.tag, now, battery: seen.current.battery,
      })
    }, STATS_MS)
    return () => clearInterval(id)
  }, [])
  const camLive = camOn && live.now - live.camT < 1500
  const tagLive = tagOn && live.now - live.tagT < 3000

  // Screen on during the run, whether or not a tag is keeping it awake.
  useEffect(() => {
    if (phase !== 'run' && phase !== 'live') return
    let lock = null, off = false
    const get = async () => {
      if (document.visibilityState !== 'visible') return
      try { lock = await navigator.wakeLock?.request('screen'); if (off) lock?.release?.() } catch { /* the phone may sleep */ }
    }
    get()
    document.addEventListener('visibilitychange', get)
    return () => { off = true; document.removeEventListener('visibilitychange', get); lock?.release?.().catch(() => {}) }
  }, [phase])

  // An unsaved result asks before the page closes.
  const unsaved = phase === 'run' || (phase === 'results' && result?.file && !saved)
  useEffect(() => {
    if (!unsaved) return
    const h = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [unsaved])

  // ── The guided run ────────────────────────────────────────────────────────
  const begin = () => {
    if (!tagOn && !window.confirm('The tag is not connected, so there will be nothing to compare the camera with. Start anyway?')) return
    let ctx = null
    try {
      const AC = window.AudioContext || window.webkitAudioContext
      ctx = audio || (AC ? new AC() : null)
      ctx?.resume?.()
    } catch { ctx = null }
    setAudio(ctx)
    const t = performance.now()
    if (camProc.current) {
      camProc.current = createCameraProcessor({ w: camProc.current.tracker.w, h: camProc.current.tracker.h })
      breath.current = createLiveBreath()
    }
    rec.current = { startT: t, wallMs: performance.timeOrigin + t, tag: emptyTag(), blocks: [], events: [], hadTag: tagOn }
    setResult(null); setSaved(false); setPhase('run')
  }
  const onStep = (block) => { simRef.current?.setBlock(block); simRef.current?.setPosture(0) }
  const onBlock = (block) => { rec.current?.blocks.push(block) }
  const onEvent = (kind, fields, t) => {
    rec.current?.events.push({ t, kind, ...fields })
    if (kind === 'cue') simRef.current?.setPosture({ 'Lean back': 1, 'Sit forward': -0.8 }[fields.text] ?? 0)
  }
  const onDone = (completed) => {
    const r = rec.current
    rec.current = null
    const proc = camProc.current
    let score = null, problem = null
    const tagData = r.tag.t.length > 30 ? r.tag : null
    try {
      const camera = proc && r.blocks.length ? cameraTrace(proc.grid, r.blocks) : null
      if (camera) score = scoreSession({ blocks: r.blocks, camera, tag: tagData })
      if (!score) {
        problem = r.blocks.some(b => b.kind === 'normal' || b.kind === 'paced')
          ? 'The camera found no part of the picture that moved with breathing. Check that both shoulders are in view, in good light, and the phone is on a stand.'
          : 'The normal or paced step is needed for a result, and neither was finished.'
      }
    } catch (err) {
      console.error('Camera Scope scoring:', err)
      problem = `The comparison failed (${err?.message || err}). The recording is still in the file.`
    }
    let file = null
    if (r.blocks.length && proc) {
      const slim = score && { ...score, blocks: score.blocks.map(({ trace: _trace, ...b }) => b) }
      const text = buildSessionFile({
        startT: r.startT, wallMs: r.wallMs, grid: proc.grid, tag: tagData, blocks: r.blocks, events: r.events, summary: slim, live: breath.current?.breaths ?? [],
        camInfo: { ...(isSim ? { simulated: true } : cam.info()), cols: proc.tracker.cols, rows: proc.tracker.rows, tile: proc.tracker.tile, stats: proc.stats().fps },
        meta: { page_version: PAGE_VERSION, placement, distance, note: note.trim() || null, completed, simulated: isSim, facing, user_agent: navigator.userAgent },
      })
      file = new File([text], `camera_scope_${fileStamp(r.wallMs)}.json`, { type: 'application/json' })
    }
    cam.stop(); setSimOn(false)                          // the camera light goes off with the test
    setResult({ score, problem, file })
    setPhase('results')
    window.scrollTo(0, 0)
  }

  const save = () => {
    const url = URL.createObjectURL(result.file)
    const a = document.createElement('a')
    a.href = url; a.download = result.file.name
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
    setSaved(true)
  }
  // Android shares .txt but not .json; the contents are the same.
  const asText = result?.file && new File([result.file], result.file.name.replace('.json', '.txt'), { type: 'text/plain' })
  const canShare = !!(asText && navigator.canShare?.({ files: [asText] }))
  const share = async () => {
    try { await navigator.share({ files: [asText], title: 'Camera Scope self-test' }); setSaved(true) } catch (err) {
      if (err?.name !== 'AbortError') console.error('Share:', err)
    }
  }
  const copyFlag = async () => {
    try { await navigator.clipboard.writeText(FLAG_URL); setCopied(true) } catch { setCopied(false) }
  }

  const running = phase === 'run', watching = phase === 'live'
  const aspect = isSim ? SIM_W / SIM_H : cam.size ? cam.size.width / cam.size.height : 0.75
  const focus = `50% ${watching ? 100 * LIVE_FOCUS_Y : 50}%`
  const mirror = !isSim && facing === 'user'
  const camReady = camLive && live.cam?.fps >= 8
  const issues = tag.support.issues

  return (
    <PageShell width="sm" eyebrow={isSim ? 'Lab · simulated' : 'Lab'} title="Camera Scope"
      intro="Can this phone’s camera see each breath? A guided test against the E8S tag.">
      <div style={S.stack}>
        {phase !== 'results' && (
          <Card as="section" title="1. Camera">
            <div style={S.col}>
              <div style={running ? S.thumb : watching ? S.full : { ...S.preview, aspectRatio: aspect }}>
                {isSim
                  ? <canvas ref={simCanvas} width={SIM_W} height={SIM_H} style={{ ...S.video, objectPosition: focus }} aria-label="Simulated person" />
                  : <video ref={videoRef} playsInline muted style={{ ...S.video, objectPosition: focus, transform: mirror ? 'scaleX(-1)' : 'none' }} aria-label="Camera preview" />}
                {!running && !watching && camOn && !live.cam?.used && <Guide />}
                {!running && camOn && <BreathMap procRef={camProc} liveRef={breath} aspect={aspect} mirror={mirror} focusY={watching ? LIVE_FOCUS_Y : 0.5} />}
                {!camOn && <span style={S.off}>Camera off</span>}
              </div>
              {cam.error && <p style={S.err} role="alert">{cam.error}</p>}
              <ul style={S.ul}>
                <li>Put the phone on a stand, 50 to 70 cm away. It must not be held.</li>
                <li>Fit your head and both shoulders inside the outline.</li>
                <li>Face the light, and wear a top with some pattern or folds.</li>
              </ul>
              <div style={S.row}>
                {isSim
                  ? <Button onClick={() => setSimOn(o => !o)} variant={simOn ? 'secondary' : 'primary'}>{simOn ? 'Stop simulation' : 'Start simulation'}</Button>
                  : cam.state === 'ON'
                    ? <Button variant="secondary" onClick={() => { cam.stop(); camProc.current = null }}>Turn camera off</Button>
                    : <Button onClick={() => cam.start({ facing })} busy={cam.state === 'STARTING'}>Turn camera on</Button>}
                {!isSim && cam.state === 'ON' && (
                  <Button variant="quiet" onClick={() => { const f = facing === 'user' ? 'environment' : 'user'; setFacing(f); cam.start({ facing: f }) }}>Switch camera</Button>
                )}
              </div>
              {camOn && (
                <>
                  <Button onClick={() => setPhase('live')} disabled={!camReady}>Open live tracker</Button>
                  <LiveTrace read={() => camProc.current?.history(20000)} color="--pkd" min={0.8} label="Live movement seen by the camera" />
                  <p style={S.hint}>{cameraWords(live.cam)}</p>
                </>
              )}
            </div>
          </Card>
        )}

        {phase !== 'results' && (
          <Card as="section" title="2. Tag">
            <div style={S.col}>
              {!isSim && !tagOn && (
                <>
                  {issues.some(i => i.code === 'no_watch') && (
                    <div style={S.box}>
                      <p style={S.p}>Chrome needs one setting before it can hear the tag. Open this address, set it to Enabled, and relaunch.</p>
                      <code style={S.code}>{FLAG_URL}</code>
                      <div><Button size="sm" variant="secondary" onClick={copyFlag}>{copied ? 'Copied' : 'Copy address'}</Button></div>
                    </div>
                  )}
                  {issues.filter(i => i.code !== 'no_watch').map(i => <p key={i.code} style={S.err}>{i.text}</p>)}
                  <p style={S.p}>Wear the tag as you did for Tag Scope, under your top. Disconnect it from BeaconSET+ first.</p>
                  <div style={S.row}>
                    <Button onClick={() => tag.connect()} disabled={!tag.support.ok || tag.state === 'PICKING'}>Find tag</Button>
                    <Button variant="secondary" onClick={() => tag.connect({ showAll: true })} disabled={!tag.support.ok || tag.state === 'PICKING'}>Show all devices</Button>
                    {tag.support.canReconnect && <Button variant="quiet" onClick={tag.reconnectLast} disabled={!tag.support.ok}>Use last tag</Button>}
                  </div>
                </>
              )}
              {isSim && !simOn && <p style={S.p}>The simulated tag starts with the simulated person.</p>}
              {tag.error && <p style={S.err} role="alert">{tag.error}</p>}
              {tagOn && (
                <>
                  <LiveTrace read={() => { const h = tagProc.current.history(20000); return { t: h.t, v: h.c } }} color="--info-tx" min={20} label="Live movement of the tag" />
                  <p style={S.hint}>{tagWords(live.tag, tagLive)}{live.battery != null ? ` Battery ${live.battery}%.` : ''} Which way is up does not matter here.</p>
                  {!isSim && (
                    <div style={S.row}>
                      {tag.state === 'STALLED' && <Button size="sm" onClick={tag.restart}>Listen again</Button>}
                      <Button size="sm" variant="secondary" onClick={tag.stop}>Stop listening</Button>
                    </div>
                  )}
                </>
              )}
              <Field as="select" label="Where the tag is" value={placement} onChange={e => setPlacement(e.target.value)}>
                {PLACEMENTS.map(p => <option key={p} value={p}>{p}</option>)}
              </Field>
            </div>
          </Card>
        )}

        {phase !== 'results' && (
          <Card as="section" title="3. Guided test">
            <div style={S.col}>
              <p style={S.p}>About {TOTAL_MIN} minutes: normal breathing, slow breathing with a circle, two 15-second holds, shallow breaths, reading aloud, changing position, and an empty chair. Tones and a voice tell you when to change.</p>
              <Field as="select" label="Distance from the phone" value={distance} onChange={e => setDistance(e.target.value)}>
                {DISTANCES.map(d => <option key={d} value={d}>{d}</option>)}
              </Field>
              <Field label="Note (optional)" value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. grey t-shirt, window light" />
              <label style={S.check}>
                <input type="checkbox" checked={voice} onChange={e => setVoice(e.target.checked)} style={S.box24} /> Spoken prompts
              </label>
              <div style={S.row}>
                <Chip tone={camReady ? 'success' : 'neutral'}>{camReady ? 'Camera ready' : 'Camera not ready'}</Chip>
                <Chip tone={tagLive ? 'success' : 'neutral'}>{tagLive ? 'Tag ready' : 'No tag yet'}</Chip>
              </div>
              <Button onClick={begin} disabled={!camReady}>Start the guided test</Button>
              <p style={S.hint}>Video is measured on this phone and dropped straight away. Nothing is uploaded; you choose whether to save or share the numbers at the end.</p>
            </div>
          </Card>
        )}

        {phase === 'results' && (
          <Results {...result} saved={saved} onSave={save} onShare={share} canShare={canShare}
            onAgain={() => {
              if (result.file && !saved && !window.confirm('The file has not been saved. Discard it?')) return
              setPhase('setup')
            }} />
        )}
      </div>

      {watching && (
        <LiveView liveRef={breath} camRef={camProc} tagRef={tagLog} hasTag={tagLive} cameraOk={camLive} onClose={() => setPhase('setup')} />
      )}
      {running && (
        <GuidedRun audio={audio} voice={voice} health={{ camera: camLive, tag: tagOn ? tagLive : null }}
          onBlock={onBlock} onStep={onStep} onEvent={onEvent} onDone={onDone} />
      )}
    </PageShell>
  )
}

function cameraWords(s) {
  if (!s) return 'Waiting for the first frames.'
  const fps = Number.isFinite(s.fps) ? `${Math.round(s.fps)} frames a second. ` : ''
  if (!s.used || !Number.isFinite(s.sizePx)) return `${fps}Looking for breathing. Sit still for about 10 seconds.`
  if (s.sizePx < 0.6) return `${fps}Breaths are barely visible (${s.sizePx.toFixed(1)} px). Move closer or add light.`
  return `${fps}Breath size ${s.sizePx.toFixed(1)} px, from ${s.used} parts of the picture.`
}
function tagWords(r, ok) {
  if (!r?.totals.all) return 'Listening. Waiting for the tag.'
  if (!ok) return 'The tag has gone quiet.'
  return `${r.accPerS.toFixed(1)} readings a second${r.accPerS < 5 && r.verdict !== 'waiting' ? '. That is low: bring the phone closer or restart Bluetooth' : ''}.`
}

function Guide() {
  return (
    <svg viewBox="0 0 100 133" preserveAspectRatio="xMidYMid meet" style={S.guide} aria-hidden="true">
      <path d="M50 20c9 0 15 7 15 17s-6 18-15 18-15-8-15-18 6-17 15-17zM8 118c0-30 8-44 32-50l3-9h14l3 9c24 6 32 20 32 50"
        fill="none" stroke="#fff" strokeWidth="1.2" strokeDasharray="4 3" />
    </svg>
  )
}

function LiveTrace({ read, color, min, label }) {
  const ref = useRef(null)
  const readRef = useRef(read)
  useEffect(() => { readRef.current = read })
  useEffect(() => {
    const id = setInterval(() => {
      const cv = ref.current
      if (!cv) return
      const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = 96
      if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr) }
      const css = getComputedStyle(cv), ctx = cv.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      const h = readRef.current()
      if (!h?.t.length) return
      const fin = h.v.filter(Number.isFinite)
      const hi = Math.max(...fin), lo = Math.min(...fin), mid = (hi + lo) / 2, span = Math.max(min, hi - lo) * 1.15
      const end = performance.now()
      ctx.strokeStyle = css.getPropertyValue(color).trim(); ctx.lineWidth = 2
      ctx.beginPath()
      let pen = false
      h.v.forEach((v, i) => {
        if (!Number.isFinite(v)) { pen = false; return }
        const x = W * (1 - (end - h.t[i]) / 20000), y = H / 2 - (v - mid) / span * H
        if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y)
        pen = true
      })
      ctx.stroke()
    }, 100)
    return () => clearInterval(id)
  }, [color, min])
  return <canvas ref={ref} style={S.trace} role="img" aria-label={`${label}, last 20 seconds`} />
}

const S = {
  stack: { display: 'flex', flexDirection: 'column', gap: 16 },
  col: { display: 'flex', flexDirection: 'column', gap: 16 },
  row: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  p: { fontSize: 16, lineHeight: 1.5, color: 'var(--tx)', margin: 0 },
  hint: { fontSize: 14, lineHeight: 1.5, color: 'var(--tx2)', margin: 0, overflowWrap: 'anywhere' },
  err: { fontSize: 14, lineHeight: 1.5, color: 'var(--err-tx)', margin: 0 },
  ul: { listStyle: 'disc', margin: 0, paddingLeft: 24, fontSize: 16, lineHeight: 1.5, color: 'var(--tx)' },
  box: { background: 'var(--bgp)', border: '1px solid var(--bd)', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 8 },
  code: { fontFamily: '"Space Mono", monospace', fontSize: 12, color: 'var(--tx)', overflowWrap: 'anywhere' },
  preview: { position: 'relative', width: '100%', maxWidth: 320, margin: '0 auto', borderRadius: 12, overflow: 'hidden', background: 'var(--tx)' },
  full: { position: 'fixed', top: 0, left: 0, right: 0, height: '56dvh', zIndex: 31, overflow: 'hidden', background: 'var(--tx)' },
  thumb: { position: 'fixed', top: 16, right: 16, width: 88, height: 120, zIndex: 31, borderRadius: 12, overflow: 'hidden', background: 'var(--tx)' },
  video: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
  guide: { position: 'absolute', inset: 0, width: '100%', height: '100%' },
  off: { position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--bgc)', fontSize: 16 },
  trace: { width: '100%', height: 96, display: 'block', border: '1px solid var(--bd)', borderRadius: 12 },
  check: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, color: 'var(--tx)', minHeight: 48 },
  box24: { width: 24, height: 24, accentColor: 'var(--pkd)' },
}
