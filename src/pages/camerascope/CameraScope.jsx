// /camera-scope: Camera Scope, a self-test of breathing measured by an ordinary
// camera against a Minew E8S tag (lab only, LabOnlyRoute).
//
// One phone does both jobs: its front camera films the shoulders while Chrome
// listens to the tag's Bluetooth broadcasts, so both are on one clock. Short
// sessions of 3 to 4 minutes have the person follow a pacer, which is what the
// camera is scored against; the first test of about 9 minutes is still here. Each
// ends with questions about what happened, then the result. The numbers are saved
// to the lab's database (saveSession.js, box ticked by default) and can be saved as
// a file. Video is read frame by frame, dropped, and never uploaded. In a local
// build only, Norm can keep the frames of his own tests in one folder (grayRecorder.js).
//
// Tracking: src/games/shared/breath/cameraBreath.js. Breath detection and
// scoring: breathEvents.js. Steps, file and simulation: cameraScopeSession.js.
// Tag: useE8sAdvertisements.js, as in Tag Scope. ?sim=1 runs without hardware.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import PageShell from '../../components/ui/PageShell'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Chip from '../../components/ui/Chip'
import Field from '../../components/ui/Field'
import Checkbox from '../../components/ui/Checkbox'
import GuidedRun from './GuidedRun'
import { callBack } from './sounds.js'
import Results from './Results'
import StepNotes from './StepNotes'
import BreathMap from './BreathMap'
import { sessionRow, sendSession } from './saveSession.js'
import { supabase } from '../../lib/supabase'
import LiveView from './LiveView'
import { useCameraFrames } from '../../games/shared/breath/useCameraFrames'
import { useE8sAdvertisements, FLAG_URL } from '../../games/shared/breath/useE8sAdvertisements'
import { createE8sProcessor, createReceptionStats } from '../../games/shared/breath/e8sSignal.js'
import { fileStamp } from '../../games/shared/breath/beltScopeSignal.js'
import { createSimPerson } from '../../games/shared/breath/cameraBreath.js'
import { createCameraProcessor } from '../../games/shared/breath/cameraProcessor.js'
import { createLiveBreath } from '../../games/shared/breath/liveBreath.js'
import { scoreSession } from '../../games/shared/breath/breathEvents.js'
import { scorePacerSession } from '../../games/shared/breath/pacerScore.js'
import { SETS, setMinutes, cameraTrace, buildSessionFile, createSimSession } from '../../games/shared/breath/cameraScopeSession.js'
import { PLACEMENTS } from '../../games/shared/breath/tagScopeStream.js'

const PAGE_VERSION = '2.2'
const loadRecorder = import.meta.env.DEV ? () => import('./grayRecorder.js') : null      // never in the site's build
const STATS_MS = 500
const SIM_W = 280, SIM_H = 480, SIM_FPS = 12
const LIVE_FOCUS_Y = 0.65        // keep the shoulders in view when the picture is cropped
const DISTANCES = ['50 cm', '70 cm', '1 m', 'more than 1 m']
const insertSession = (row) => supabase.from('camera_scope_sessions').upsert(row, { onConflict: 'id', ignoreDuplicates: true })
const emptyTag = () => ({ t: [], x: [], y: [], z: [], counts: [] })
const addTag = (to, t, d) => { to.t.push(t); to.x.push(d.x); to.y.push(d.y); to.z.push(d.z); to.counts.push(d.counts) }

const leaveScreen = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}) }

export default function CameraScope() {
  const isSim = new URLSearchParams(useLocation().search).get('sim') === '1'
  const [phase, setPhase] = useState('setup')            // setup | live | run | notes | results
  const [setId, setSetId] = useState('changing')
  const [seed, setSeed] = useState(1)                     // makes the changing pace, new for each test
  const [folder, setFolder] = useState(null)              // where frames are kept (local build only)
  const [saveError, setSaveError] = useState(null)
  const [toLab, setToLab] = useState(true)                // save the numbers to the lab's database
  const [sent, setSent] = useState(null)                  // null | sending | done | failed
  const [busy, setBusy] = useState(false)
  const [facing, setFacing] = useState('user')
  const [voice, setVoice] = useState(true)
  const [placement, setPlacement] = useState('upper abdomen')
  const [distance, setDistance] = useState(DISTANCES[1])
  const [note, setNote] = useState('')
  const [simOn, setSimOn] = useState(false)
  const [live, setLive] = useState({ cam: null, tag: null, camT: 0, tagT: 0, now: 0 })
  const [audio, setAudio] = useState(null)
  const [calling, setCalling] = useState(false)      // chiming for someone who left the chair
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
  const seen = useRef({ cam: 0, tag: 0, key: null, battery: null, turned: 0 })
  const rec = useRef(null)                                // the open recording, or null
  const simRef = useRef(null)
  const simCanvas = useRef(null)
  const videoRef = useRef(null)
  const videoDone = useRef(null)                          // resolves once the kept frames are on disk
  const sending = useRef(null)                            // id of the session whose saving is shown
  const endRef = useRef(null)                             // ends the running test, set by GuidedRun

  // ── Incoming frames and tag packets ───────────────────────────────────────
  const onFrame = useCallback((t, gray, w, h) => {
    const p = camProc.current
    if (!p || p.tracker.w !== w || p.tracker.h !== h) {
      if (p && rec.current) {                              // the phone was turned mid-test: keep what there is, wait for it to be turned back
        if (!rec.current.turned) rec.current.events.push({ t, kind: 'camera_changed', w, h })
        rec.current.turned = true
        seen.current.turned = performance.now()
        return
      }
      camProc.current = createCameraProcessor({ w, h, record: !!rec.current })
      breath.current = createLiveBreath()
    }
    seen.current.cam = performance.now()
    const s = camProc.current.pushFrame(t, gray)
    if (s) rec.current?.video?.push(t, gray, w, h)          // exactly the frames that were measured
    if (s?.ready) breath.current.push(s.t, s.v, s.held, s.why)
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
  const camInfo = cam.info
  const tag = useE8sAdvertisements({ onPacket })
  const camOn = isSim ? simOn : cam.state === 'ON'
  const tagOn = isSim ? simOn : tag.state === 'LISTENING' || tag.state === 'STALLED'

  // ── Simulated person and tag ──────────────────────────────────────────────
  useEffect(() => {
    if (!simOn) return
    const person = createSimPerson({ w: SIM_W, h: SIM_H, smoothNoise: true })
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
      const r = rec.current
      if (r && now - (r.perfAt || 0) > 10000) {              // how the phone is coping, for the file
        r.perfAt = now
        r.perf.push({ t: Math.round(now - r.startT), fps: Math.round(10 * (camProc.current?.stats().fps ?? 0)) / 10, ms: camInfo().costMs })
      }
      setLive({
        turned: now - seen.current.turned < 1500, cost: camInfo().costMs,
        cam: camProc.current?.stats() ?? null, tag: recv.current.snapshot(now),
        camT: seen.current.cam, tagT: seen.current.tag, now, battery: seen.current.battery,
      })
    }, STATS_MS)
    return () => clearInterval(id)
  }, [camInfo])
  const camLive = camOn && live.now - live.camT < 1500
  const tagLive = tagOn && live.now - live.tagT < 3000

  // Screen on whenever the camera is, whether or not a tag is keeping it awake.
  useEffect(() => {
    if (!camOn) return
    let lock = null, off = false
    const get = async () => {
      if (document.visibilityState !== 'visible') return
      try { lock = await navigator.wakeLock?.request('screen'); if (off) lock?.release?.() } catch { /* the phone may sleep */ }
    }
    get()
    document.addEventListener('visibilitychange', get)
    return () => { off = true; document.removeEventListener('visibilitychange', get); lock?.release?.().catch(() => {}) }
  }, [camOn])

  // The live view and the test fill the screen and hold the phone's orientation:
  // a phone tilted on its stand would otherwise turn the picture mid-test.
  const fillScreen = async () => {
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      await window.screen.orientation.lock(window.innerHeight >= window.innerWidth ? 'portrait' : 'landscape')
    } catch { /* it works in the ordinary window too */ }
  }
  useEffect(() => {
    if (phase !== 'live') return
    const was = { full: false }
    const f = () => { if (document.fullscreenElement) was.full = true; else if (was.full) setPhase('setup') }     // back gesture closes the live view
    f()
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [phase])

  // The back gesture closes the live view, and asks before it ends a test. Without
  // an entry of its own in the history it would leave the page and lose the run.
  const overlay = phase === 'live' || phase === 'run'
  useEffect(() => {
    if (!overlay) return
    let popped = false
    window.history.pushState({ ...window.history.state, cameraScope: phase }, '')
    const back = () => {
      if (phase === 'live') { popped = true; leaveScreen(); setPhase('setup'); return }
      if (window.confirm('End the test now? Finished steps are kept.')) { popped = true; endRef.current?.() }
      else window.history.pushState({ ...window.history.state, cameraScope: phase }, '')
    }
    window.addEventListener('popstate', back)
    return () => { window.removeEventListener('popstate', back); if (!popped) window.history.back() }
  }, [overlay, phase])

  // Leaving the page mid-test stops the camera and the tag: put it on record.
  useEffect(() => {
    const h = () => rec.current?.events.push({ t: performance.now(), kind: document.visibilityState === 'visible' ? 'page_shown' : 'page_hidden' })
    document.addEventListener('visibilitychange', h)
    return () => document.removeEventListener('visibilitychange', h)
  }, [])

  useEffect(() => () => { rec.current?.video?.close() }, [])

  // An unsaved result asks before the page closes.
  const kept = saved || sent === 'done'
  const unsaved = phase === 'run' || phase === 'notes' || (phase === 'results' && result?.file && !kept)
  useEffect(() => {
    if (!unsaved) return
    const h = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [unsaved])

  // Call them back from the empty-chair step until the screen or a key is touched.
  useEffect(() => {
    if (!calling) return
    const quiet = callBack(audio, voice), stop = () => setCalling(false)
    window.addEventListener('pointerdown', stop, true)
    window.addEventListener('keydown', stop, true)
    return () => { quiet(); window.removeEventListener('pointerdown', stop, true); window.removeEventListener('keydown', stop, true) }
  }, [calling, audio, voice])

  // ── The guided run ────────────────────────────────────────────────────────
  const chosen = SETS.find(s => s.id === setId)
  const begin = async () => {
    if (!seesBreath && !window.confirm('The camera has not found your breathing yet. Check that your shoulders are in the outline. Start anyway?')) return
    if (setId === 'full' && !tagOn && !window.confirm('The tag is not connected, so there will be nothing to compare the camera with. Start anyway?')) return
    let ctx = null
    try {
      const AC = window.AudioContext || window.webkitAudioContext
      ctx = audio || (AC ? new AC() : null)
      ctx?.resume?.()
    } catch { ctx = null }
    setAudio(ctx)
    const wallMs = performance.timeOrigin + performance.now(), old = camProc.current?.tracker
    let video = null
    setSaveError(null)
    if (import.meta.env.DEV && folder && old) {
      try { video = await (await loadRecorder()).openRecorder(folder, `camera_scope_${fileStamp(wallMs)}.gray`, old.w, old.h) } catch (err) {
        setSaveError(`Video could not start (${err?.message || err}). Choose the folder again, or turn video off.`); setFolder(null)
        return
      }
    }
    setSeed(Math.floor(wallMs / 1000) % 1e9)
    const t = performance.now()
    if (camProc.current) {
      camProc.current = createCameraProcessor({ w: camProc.current.tracker.w, h: camProc.current.tracker.h, record: true })
      breath.current = createLiveBreath()
    }
    rec.current = { startT: t, wallMs, video, tag: emptyTag(), blocks: [], events: [], perf: [] }
    setResult(null); setSaved(false); sending.current = null; setSent(null); setPhase('run')
    fillScreen()
  }
  const onStep = (block) => { simRef.current?.setBlock(block); simRef.current?.setPosture(0) }
  const onBlock = (block) => { rec.current?.blocks.push(block) }
  const onEvent = (kind, fields, t) => {
    rec.current?.events.push({ t, kind, ...fields })
    if (kind === 'cue') simRef.current?.setPosture({ 'Lean back': 1, 'Sit forward': -0.8, 'Turn a little to one side': 0.4, 'Move closer': -0.8 }[fields.text] ?? 0)
  }
  const onDone = (completed, ranOut) => {
    const r = rec.current
    rec.current = null
    leaveScreen()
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
    const live = breath.current?.breaths.slice() ?? []
    const pacer = score && r.blocks.some(b => b.cues) ? scorePacerSession({ blocks: r.blocks, score, live, current: breath.current?.current, gaps: breath.current?.gaps }) : null
    if (r.blocks.length && proc) {
      const slim = score && { ...score, pacer, blocks: score.blocks.map(({ trace: _trace, camBad: _bad, ...b }) => b) }
      const camInfo = { ...(isSim ? { simulated: true } : cam.info()), cols: proc.tracker.cols, rows: proc.tracker.rows, tile: proc.tracker.tile, perf: r.perf }
      file = (review, video) => new File([buildSessionFile({
        plan: { set: setId, seed }, review, video, camInfo,
        startT: r.startT, wallMs: r.wallMs, grid: proc.grid, tag: tagData, blocks: r.blocks, events: r.events, summary: slim, live, left: proc,
        meta: { page_version: PAGE_VERSION, placement, distance, note: note.trim() || null, completed, simulated: isSim, facing, user_agent: navigator.userAgent },
      })], `camera_scope_${fileStamp(r.wallMs)}.json`, { type: 'application/json' })
    }
    // Frames first, then a first copy of the numbers, before any question is answered.
    videoDone.current = (async () => {
      const video = r.video ? await r.video.close() : null
      if (video && file) await keep(file(null, video))
      return video
    })()
    videoDone.current.catch(() => {})                      // told apart in finishNotes
    cam.stop(); setSimOn(false)                          // the camera light goes off with the test
    setResult({ score, problem, pacer, blocks: r.blocks, build: file, file: null, video: null, row: { id: crypto.randomUUID(), wallMs: r.wallMs, sessionType: setId, pageVersion: PAGE_VERSION } })
    setPhase(r.blocks.length ? 'notes' : 'results')
    if (ranOut) setCalling(true)
    window.scrollTo(0, 0)
  }

  const keep = async (f) => (await loadRecorder()).writeFile(folder, f.name, f)
  const finishNotes = async (review) => {
    setBusy(true)
    let video = null, error = null
    try { video = await videoDone.current; error = video?.problem ?? null } catch (err) { error = `The folder did not take the file (${err?.message || err}). Save it below.` }
    const f = result.build?.(review, video) ?? null
    if (video && f) try { await keep(f); setSaved(true) } catch (err) { error = `The folder did not take the file (${err?.message || err}). Save it below.` }
    setSaveError(error)
    setResult(v => ({ ...v, file: f, video }))
    setBusy(false); setPhase('results')
    window.scrollTo(0, 0)
    if (toLab && !isSim && f) sendToLab(result.row, f)
  }
  // The result shows at once; the numbers go up behind it.
  const sendToLab = async (row, f) => {
    sending.current = row.id
    const show = (state) => { if (sending.current === row.id) setSent(state) }     // a later test has its own
    show('sending')
    try { await sendSession(await sessionRow({ ...row, file: f }), insertSession); show('done') } catch (err) {
      console.error('Camera Scope save:', err)
      show('failed')
    }
  }
  const toggleVideo = async (on) => {
    setSaveError(null)
    if (!on) { setFolder(null); return }
    try { setFolder(await (await loadRecorder()).pickFolder()) } catch (err) { if (err?.name !== 'AbortError') setSaveError(err?.message || String(err)) }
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
  const file = result?.file
  const asText = useMemo(() => file && new File([file], file.name.replace('.json', '.txt'), { type: 'text/plain' }), [file])
  const canShare = useMemo(() => !!(asText && navigator.canShare?.({ files: [asText] })), [asText])
  const share = async () => {
    try { await navigator.share({ files: [asText], title: 'Camera Scope self-test' }); setSaved(true) } catch (err) {
      if (err?.name !== 'AbortError') console.error('Share:', err)
    }
  }
  const copyFlag = async () => {
    try { await navigator.clipboard.writeText(FLAG_URL); setCopied(true) } catch { setCopied(false) }
  }

  const running = phase === 'run', watching = phase === 'live', after = phase === 'notes' || phase === 'results'
  const aspect = isSim ? SIM_W / SIM_H : cam.size ? cam.size.width / cam.size.height : 0.75
  const focus = `50% ${watching ? 100 * LIVE_FOCUS_Y : 50}%`
  const mirror = !isSim && facing === 'user'
  const camReady = camLive && live.cam?.fps >= 5, seesBreath = camReady && live.cam.used > 0
  const issues = tag.support.issues

  return (
    <PageShell width="sm" eyebrow={isSim ? 'Lab · simulated' : 'Lab'} title="Camera Scope"
      intro="Can an ordinary camera see each breath? Follow the line, and the camera is scored against it.">
      <div style={S.stack}>
        {!after && (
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
                <li>Put the phone or webcam on a stand, 50 to 70 cm away. It must not be held.</li>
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
                  <Button onClick={() => { setPhase('live'); fillScreen() }} disabled={!camReady}>Open live tracker</Button>
                  <LiveTrace read={() => camProc.current?.history(20000)} color="--pkd" min={0.8} label="Live movement seen by the camera" />
                  <p style={S.hint}>{cameraWords(live.cam, live.cost)}{live.cost ? ` ${Math.round(live.cost)} ms of work per frame.` : ''}</p>
                </>
              )}
            </div>
          </Card>
        )}

        {!after && (
          <Card as="section" title="2. Tag (optional)">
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
                  <p style={S.hint}>The tag has no name. Pick “Unknown or unsupported device” ending 53:3F. If the list is empty, turn on Bluetooth and Location, or try Show all devices.</p>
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

        {!after && (
          <Card as="section" title="3. Guided test">
            <div style={S.col}>
              <Field as="select" label="Session" value={setId} onChange={e => setSetId(e.target.value)} hint={chosen.about}>
                {SETS.map(s => <option key={s.id} value={s.id}>{s.title}, about {setMinutes(s)} minutes</option>)}
              </Field>
              <p style={S.p}>Tones and a voice tell you when to change. Afterwards you can note anything that affected the signal.</p>
              <Field as="select" label="Distance from the camera" value={distance} onChange={e => setDistance(e.target.value)}>
                {DISTANCES.map(d => <option key={d} value={d}>{d}</option>)}
              </Field>
              <Field label="Note (optional)" value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. grey t-shirt, window light" />
              {import.meta.env.DEV && (
                <div>
                  <Checkbox checked={!!folder} onChange={e => toggleVideo(e.target.checked)}>Keep video of this test, your own only</Checkbox>
                  <p style={S.hint}>{folder ? `Black and white, no sound, saved in ${folder.name} with the numbers. Files there upload to the shared drive.` : 'Choose the Dec2026 folder when asked. This option exists only when the page runs on this computer.'}</p>
                </div>
              )}
              {saveError && <p style={S.err} role="alert">{saveError}</p>}
              {!isSim && (
                <div>
                  <Checkbox checked={toLab} onChange={e => setToLab(e.target.checked)}>Save the numbers to the lab’s database</Checkbox>
                  <p style={S.hint}>Movement numbers, tag readings, your notes and the result, under your account. Never a picture, video or sound.</p>
                </div>
              )}
              <label style={S.check}>
                <input type="checkbox" checked={voice} onChange={e => setVoice(e.target.checked)} style={S.box24} /> Spoken prompts
              </label>
              <p style={S.p}>First turn on Do Not Disturb, turn up the media volume, and charge the phone or plug it in.</p>
              <div style={S.row}>
                <Chip tone={seesBreath ? 'success' : 'neutral'}>{seesBreath ? 'Camera sees breathing' : camReady ? 'Looking for breathing' : 'Camera not ready'}</Chip>
                <Chip tone={tagLive ? 'success' : 'neutral'}>{tagLive ? 'Tag ready' : 'No tag yet'}</Chip>
              </div>
              <Button onClick={begin} disabled={!camReady}>Start the guided test</Button>
              {!folder && <p style={S.hint}>Video is measured on this device and dropped straight away. It is never uploaded.</p>}
            </div>
          </Card>
        )}

        {calling && (
          <Card><p style={S.come} role="status">Finished. You can come back. Tap anywhere to stop the sound.</p></Card>
        )}
        {phase === 'notes' && !busy && <StepNotes blocks={result.blocks} onDone={finishNotes} />}
        {phase === 'notes' && busy && <Card><p style={S.p} role="status">Saving.</p></Card>}
        {phase === 'results' && (
          <Results {...result} saveError={saveError} saved={saved} sent={sent} onSend={isSim ? null : () => sendToLab(result.row, result.file)} onSave={save} onShare={share} canShare={canShare}
            onAgain={() => {
              if (result.file && !kept && !window.confirm('The file has not been saved. Discard it?')) return
              setPhase('setup')
            }} />
        )}
      </div>

      {watching && (
        <LiveView liveRef={breath} camRef={camProc} tagRef={tagLog} hasTag={tagLive} cameraOk={camLive} onClose={() => { leaveScreen(); setPhase('setup') }} />
      )}
      {running && (
        <GuidedRun steps={chosen.steps} seed={seed} video={!!folder} audio={audio} voice={voice} health={{ camera: camLive, turned: live.turned, tag: tagOn ? tagLive : null }}
          onBlock={onBlock} onStep={onStep} onEvent={onEvent} onDone={onDone} endRef={endRef} />
      )}
    </PageShell>
  )
}

function cameraWords(s, cost) {
  if (!s) return 'Waiting for the first frames.'
  const fps = Number.isFinite(s.fps) ? `${Math.round(s.fps)} frames a second${s.fps < 18 && cost < 20 ? ', which is low. Try more light on you' : ''}. ` : ''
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
  come: { margin: 0, fontSize: 20, lineHeight: 1.4, fontWeight: 600, color: 'var(--tx)' },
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
