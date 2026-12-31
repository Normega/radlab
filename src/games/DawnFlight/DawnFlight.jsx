// /dawn-flight: Dawn Flight, a slow duck game steered by the breath (lab only,
// LabOnlyRoute). The camera follows the shoulders as in Camera Scope: in-breath up,
// out-breath down. First version, for trying out: nothing is saved or sent, and no
// picture is kept. Design: docs/markdowns/dawn_flight_design.md
//
// First screen: the camera view says when it is in sync with the breath (sync.js), and
// Go lights up then. The flight starts from the breaths already seen.
// Rules of the game: flight.js. Picture: scene.js. ?sim=1 plays an invented player
// (breather.js) without a camera; &steer=0 has it ignore the gates, &fast=8 hurries it.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import PageShell from '../../components/ui/PageShell'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import { createCameraProcessor } from '../shared/breath/cameraProcessor.js'
import { createLiveBreath } from '../shared/breath/liveBreath.js'
import { useCameraFrames } from '../shared/breath/useCameraFrames.js'
import { createBreather } from './breather.js'
import { createFlight, DUCK } from './flight.js'
import { drawScene } from './scene.js'
import { createSync } from './sync.js'
import FlightLine from './FlightLine'

const VERSION = '0.5'
const PICK = [['Quick', 'follows each breath closely'], ['Gentle', 'rises and sinks softly'], ['Floaty', 'softer still, and a little later']]
const A = { otter: 'an otter', swan: 'a swan', fawn: 'a fawn', turtle: 'a turtle', frog: 'a frog', fish: 'a leaping fish' }
const FRESH_MS = 700                      // no picture for this long = cannot tell
const SIM_FIND_S = 9
const NO_SYNC = { step: 'off', n: 0, text: 'Camera off', ready: false }

const leaveScreen = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}) }
const pct = (x) => `${Math.round(100 * x)}%`

export default function DawnFlight() {
  const query = new URLSearchParams(useLocation().search)
  const isSim = query.get('sim') === '1', simSteer = query.get('steer') !== '0', simFast = Math.max(1, Math.min(20, Number(query.get('fast')) || 1))
  const [screen, setScreen] = useState('setup')           // setup | flight | unwell | end
  const [panel, setPanel] = useState(null)                // over the flight: null | 'stop' | 'stuck'
  const [line, setLine] = useState('')
  const [result, setResult] = useState(null)
  const [duck, setDuck] = useState(DUCK)                  // how it answers the breath
  const [open, setOpen] = useState(false)                 // no gates
  const [sync, setSync] = useState(NO_SYNC)               // is the camera following the breath? (first screen)
  const [copied, setCopied] = useState(false)
  const levelRef = useRef(null), sim = useRef(null)
  const videoRef = useRef(null), canvasRef = useRef(null), stopRef = useRef(null)
  const proc = useRef(null), live = useRef(null), flight = useRef(null), lastFrame = useRef(0), clock = useRef(0)

  const onFrame = useCallback((t, gray, w, h) => {
    if (!proc.current || proc.current.tracker.w !== w || proc.current.tracker.h !== h) {      // first picture, or the phone was turned
      proc.current = createCameraProcessor({ w, h })
      if (live.current) live.current = createLiveBreath()
    }
    lastFrame.current = performance.now()
    const s = proc.current.pushFrame(t, gray)
    if (s?.ready) live.current?.push(s.t, s.v, s.held, s.why)
  }, [])
  const cam = useCameraFrames({ onFrame, videoRef })
  const { stop: stopCamera, info: cameraInfo } = cam
  const camOn = cam.state === 'ON', flying = screen === 'flight'

  // The first screen: follow the breath, say how that is going, and light Go.
  useEffect(() => {
    if (screen !== 'setup' || (!camOn && !isSim)) return
    const checker = createSync()
    live.current = createLiveBreath()
    if (isSim) sim.current = createBreather({ steer: simSteer, seed: Math.floor(Math.random() * 1e6) })
    clock.current = 0
    const id = setInterval(() => {
      let now = performance.now(), found = !!proc.current?.weights.used, fresh = now - lastFrame.current < FRESH_MS
      if (isSim) {
        for (let k = 0; k < 2 * simFast; k++) {
          clock.current += 0.05
          const v = sim.current.step(clock.current, 0.05)
          if (clock.current > SIM_FIND_S) live.current.push(clock.current * 1000, v)
        }
        now = clock.current * 1000; found = clock.current > SIM_FIND_S; fresh = true
      }
      const s = checker.look(now, { on: true, found, fresh, live: live.current, moving: !!proc.current?.why })
      setSync(old => old.text === s.text && old.ready === s.ready ? old : s)
      if (levelRef.current) {
        const shows = s.step === 'sync' || s.step === 'counting'
        levelRef.current.style.opacity = shows ? 1 : 0
        levelRef.current.style.bottom = `${16 + 72 * live.current.level}%`
      }
    }, 100)
    return () => { clearInterval(id); setSync(NO_SYNC) }
  }, [screen, camOn, isSim, simSteer, simFast])

  const begin = async () => {
    sim.current?.set({ duck })
    flight.current = createFlight({ seed: Math.floor(Math.random() * 1e9), duck, open })
    setPanel(null); setLine(''); setCopied(false); setScreen('flight')
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      await window.screen.orientation.lock(window.innerHeight >= window.innerWidth ? 'portrait' : 'landscape')
    } catch { /* it works in the ordinary window too */ }
  }

  const land = useCallback((next) => {
    const f = flight.current
    if (!f) return
    f.finish()
    const info = isSim ? null : cameraInfo(), fps = proc.current?.stats().fps
    setResult({ ...f.summary(), path: f.path, record: f.record, camera: info && { fps, ms: info.costMs, missed: info.missed } })
    leaveScreen(); stopCamera()
    proc.current = null; live.current = null; flight.current = null
    setPanel(null); setScreen(next)
    window.scrollTo(0, 0)
  }, [isSim, cameraInfo, stopCamera])

  // ── The flight, once a frame ──────────────────────────────────────────────
  useEffect(() => {
    if (!flying) return
    const player = isSim ? sim.current : null
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let id = 0, before = performance.now(), owed = 0, said = null, asked = false, halted = false
    const frame = () => {
      const f = flight.current, now = performance.now()
      if (!f) return
      id = requestAnimationFrame(frame)
      let t = now
      if (player) {                                       // 20 steps a second, as the tests run it
        owed += Math.min(0.25, (now - before) / 1000) * simFast
        for (; owed >= 0.05; owed -= 0.05) {
          if (f.mode === 'paused') continue
          clock.current += 0.05
          const s = clock.current, v = player.step(s, 0.05, f.ahead(s * 1000))
          if (s > SIM_FIND_S) live.current.push(s * 1000, v)
          f.step(s * 1000, { live: live.current, found: s > SIM_FIND_S })
        }
        t = clock.current * 1000
      } else {
        clock.current = now
        f.step(now, { live: live.current, found: !!proc.current?.weights.used, fresh: now - lastFrame.current < FRESH_MS })
      }
      before = now
      if (f.phase === 'done') { land('end'); return }

      const text = f.message()
      if (text !== said) { said = text; setLine(text) }
      if (f.stuck !== asked) { asked = f.stuck; setPanel(p => asked ? p ?? 'stuck' : p === 'stuck' ? null : p) }

      const cv = canvasRef.current
      if (!cv || (f.mode === 'paused' && halted)) return
      halted = f.mode === 'paused'
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr) }
      const ctx = cv.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawScene(ctx, W, H, f, t, { calm })
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [flying, isSim, simFast, land])

  const halt = useCallback(() => { flight.current?.pause(); setPanel('stop') }, [])
  const carryOn = () => { flight.current?.resume(clock.current); setPanel(null) }
  const keepTrying = () => { flight.current?.keepTrying(); setPanel(null) }

  // Escape and the back gesture open the stop panel; so does leaving the page.
  useEffect(() => {
    if (!flying) return
    window.history.pushState({ ...window.history.state, dawnFlight: true }, '')
    let popped = false
    const back = () => { popped = true; halt(); window.history.pushState({ ...window.history.state, dawnFlight: true }, ''); popped = false }
    const key = (e) => { if (e.key === 'Escape') halt() }
    const hide = () => { if (document.visibilityState === 'hidden') halt() }
    window.addEventListener('popstate', back); window.addEventListener('keydown', key); document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('popstate', back); window.removeEventListener('keydown', key); document.removeEventListener('visibilitychange', hide)
      if (!popped && window.history.state?.dawnFlight) window.history.back()
    }
  }, [flying, halt])
  useEffect(() => { if (panel) stopRef.current?.querySelector('button')?.focus() }, [panel])

  // Keep the screen on while the camera is.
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

  const copy = async () => { try { await navigator.clipboard.writeText(asText(result)); setCopied(true) } catch { setCopied(false) } }
  const aspect = cam.size ? cam.size.width / cam.size.height : 0.75

  return (
    <PageShell width="sm" eyebrow={isSim ? 'Lab · simulated' : 'Lab · first version'} title="Dawn Flight"
      intro="A duck over a still pond. It rises as you breathe in and sinks as you breathe out.">
      <div style={S.stack}>
        {((!isSim && flying) || screen === 'setup') && (
          <div style={flying ? (panel === 'stuck' ? S.big : S.thumb) : { ...S.preview, aspectRatio: aspect }}>
            {!isSim && <video ref={videoRef} playsInline muted style={S.video} aria-label="Camera preview" />}
            {(!flying || panel === 'stuck') && <Guide lit={!flying && sync.step === 'sync'} />}
            {!flying && (
              <>
                <span ref={levelRef} style={S.level} aria-hidden="true" />
                <p role="status" style={{ ...S.chip, ...(sync.step === 'sync' ? S.chipOn : null) }}>{sync.step === 'sync' ? '✓ ' : ''}{!camOn && !isSim ? 'Camera off' : sync.text}</p>
              </>
            )}
          </div>
        )}

        {screen === 'setup' && (
          <div style={S.go}>
            {cam.error && <p style={S.err} role="alert">{cam.error}</p>}
            {isSim || camOn
              ? <Button onClick={begin} disabled={!sync.ready} style={{ ...S.goButton, ...(sync.ready ? S.goLit : null) }}>Go</Button>
              : <Button onClick={() => cam.start({ facing: 'user' })} busy={cam.state === 'STARTING'} style={S.goButton}>Turn camera on</Button>}
            <p style={S.hint}>{isSim || camOn ? 'Go lights up when the camera is in sync with your breath, usually in under a minute. The dot on the right of the picture rises as you breathe in.' : 'Fit your head and both shoulders inside the outline, and face the light.'}</p>
          </div>
        )}

        {screen === 'setup' && (
          <>
            <Card as="section" title="Options">
              <div style={S.col}>
                <fieldset style={S.set}>
                  <legend style={S.legend}>How the duck answers your breath</legend>
                  {PICK.map(([name, what]) => <label key={name} style={S.pick}><input type="radio" name="duck" checked={duck === name} onChange={() => setDuck(name)} style={S.dot} />{name}: {what}</label>)}
                </fieldset>
                <fieldset style={S.set}>
                  <legend style={S.legend}>This flight</legend>
                  <label style={S.pick}><input type="radio" name="course" checked={!open} onChange={() => setOpen(false)} style={S.dot} />Obstacles</label>
                  <label style={S.pick}><input type="radio" name="course" checked={open} onChange={() => setOpen(true)} style={S.dot} />Open water only, to compare your breathing without them</label>
                </fieldset>
                {camOn && <div style={S.row}><Button variant="secondary" onClick={() => { cam.stop(); proc.current = null }}>Turn camera off</Button></div>}
              </div>
            </Card>
            <Card as="section" title="Before you fly">
              <div style={S.col}>
                <ul style={S.ul}>
                  <li>Sit down, with the phone or webcam on a stand 50 to 70 cm away. It must not be held.</li>
                  <li>Small, easy breaths are enough. A bigger breath takes the duck no higher.</li>
                  <li>Sit still and keep breathing, and the pond clears like a mirror. Animals may come out. If you move, the ducklings scatter, then swim back to you.</li>
                  <li>There is no need to hold your breath. If you wait, the duck drifts to the middle.</li>
                  <li>Fly over what stands in the water and under what hangs down. Every one you clear brings a duckling along, and a miss costs nothing.</li>
                </ul>
                <p style={S.p}>If you feel dizzy, light-headed, tingly or short of air, stop and breathe normally.</p>
                <p style={S.hint}>Takes 5 to 8 minutes. Nothing is saved: no picture, no numbers.</p>
              </div>
            </Card>
          </>
        )}

        {screen === 'unwell' && (
          <Card as="section" title="Rest here until it passes">
            <div style={S.col}>
              <p style={S.p}>Breathe normally, at your own pace. Dizziness and tingling are common signs of breathing more air than your body needs.</p>
              <p style={S.p}>If it has not passed in 10 minutes, ask someone for help.</p>
              <p style={S.p}>That is enough flying for today.</p>
            </div>
          </Card>
        )}

        {screen === 'end' && result && (
          <>
            <Card as="section" title={ending(result)}>
              <div style={S.col}>
                <FlightLine path={result.path} record={result.record} />
                {result.guests.length > 0 && <p style={S.p}>Out on the still water: {list(result.guests.map(k => A[k]))}.</p>}
                {result.record.length > 1 && <p style={S.hint}>The line you flew. Filled gates were cleared; dashed ones were missed.</p>}
                <div style={S.row}>
                  <Button onClick={() => { setResult(null); setScreen('setup') }}>Fly again</Button>
                  <Button variant="secondary" onClick={copy}>{copied ? 'Copied' : 'Copy the numbers'}</Button>
                </div>
              </div>
            </Card>
            <Card as="section" title="For testing">
              <dl style={S.dl}>{rows(result).map(([k, v]) => <div key={k} style={S.pair}><dt style={S.dt}>{k}</dt><dd style={S.dd}>{v}</dd></div>)}</dl>
            </Card>
          </>
        )}
      </div>

      {flying && (
        <div style={S.stage}>
          <div style={S.frame}>
            <canvas ref={canvasRef} style={S.canvas} role="img" aria-label="A duck flying over a pond at dawn" />
            <p style={S.line} role="status">{panel ? '' : line}</p>
            {!panel && <div style={S.stop}><Button variant="onPink" onClick={halt}>Stop</Button></div>}
            {panel && (
              <div ref={stopRef} role="dialog" aria-modal="true" aria-label={panel === 'stop' ? 'Stopped' : 'Cannot see your breathing'} style={{ ...S.panel, ...(panel === 'stuck' ? S.low : null) }}>
                {panel === 'stop' ? (
                  <>
                    <p style={S.big20}>Stopped. Breathe however it comes.</p>
                    <Button variant="secondary" onClick={() => land('unwell')}>Dizzy or short of air</Button>
                    <Button onClick={carryOn}>Carry on</Button>
                    <Button variant="secondary" onClick={() => land('end')}>Finish</Button>
                  </>
                ) : (
                  <>
                    <p style={S.big20}>The camera cannot see your breathing.</p>
                    <p style={S.p}>Fit your head and both shoulders inside the outline, face the light, and sit still for about 20 seconds.</p>
                    <Button onClick={keepTrying}>Keep trying</Button>
                    <Button variant="secondary" onClick={() => land('end')}>Finish</Button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </PageShell>
  )
}

const list = (a) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`
function ending(r) {
  if (!r.judged) return r.quick || r.open ? 'A quiet flight over open water' : 'Back on the water'
  return r.cleared === 0 ? 'No ducklings this time' : r.cleared === 1 ? 'One duckling came along' : `${r.cleared} ducklings came along`
}

const WHY = { stopped: 'You stopped it', pace: 'Your breathing had settled far from where it began', time: 'It had been 12 minutes', quick: 'Your breaths were quicker than the course can follow (under 3.3 s)' }
function rows(r) {
  const s = (x) => Number.isFinite(x) ? `${x.toFixed(1)} s` : 'not enough breaths'
  const change = r.courseS / r.startS - 1
  const stops = r.stops.filter(q => q.why !== 'Finished')
  return [
    ['Duck', r.duck], ['Course', r.open ? 'Open water only' : 'Obstacles'],
    ['Gates cleared', r.judged ? `${r.cleared} of ${r.judged} (${pct(r.cleared / r.judged)})` : 'none met'],
    ...(r.open
      ? [['Obstacles you would have cleared without seeing them', Number.isFinite(r.ignoring) ? `about ${pct(r.ignoring)} of ${r.ghostN}` : 'not enough breaths']]
      : [['By luck alone', Number.isFinite(r.luck) ? `about ${pct(r.luck)}: the same gates slid along your flight` : 'not enough gates'],
        ['Gates a minute', Number.isFinite(r.perMin) ? r.perMin.toFixed(1) : 'not measured']]),
    ['One breath at the start', s(r.startS)],
    ['One breath after that', Number.isFinite(change) ? `${s(r.courseS)} (${change >= 0 ? '+' : '−'}${pct(Math.abs(change))})` : s(r.courseS)],
    ['Last six breaths', s(r.endS)],
    ['Breath length, minute by minute', r.byMinute.map(x => Number.isFinite(x) ? x.toFixed(1) : '?').join(', ') || 'not enough breaths'],
    ['Paused in each breath', Number.isFinite(r.pauseCourse) ? `${s(r.pauseStart)} at the start, ${s(r.pauseCourse)} after` : 'not enough breaths'],
    ['Drifting to the middle, after a long pause', Number.isFinite(r.drift) ? `${pct(r.drift)} of the flight` : 'not measured'],
    ['Pond still as a mirror', Number.isFinite(r.mirror) ? `${pct(r.mirror)} of the flight, ${r.guests.length} kinds of animal` : 'not measured'],
    ['Camera could not tell', Number.isFinite(r.lost) ? `${pct(r.lost)} of the flight` : 'not measured'],
    ['No breath seen', Number.isFinite(r.still) ? `${pct(r.still)} of the flight` : 'not measured'],
    ['Gates held back, breaths too quick', Number.isFinite(r.noGates) ? `${pct(r.noGates)} of the flight` : 'not measured'],
    ['Gates given back', String(r.givenBack)],
    ['Times it stopped', stops.length ? stops.map(q => `${q.min.toFixed(1)} min ${q.why.toLowerCase()} (${q.gates})`).join('; ') : 'none'],
    ['Time flown', `${r.minutes.toFixed(1)} minutes`],
    ...(r.endedWhy ? [['Ended early', WHY[r.endedWhy]]] : []),
    ...(r.camera ? [['Camera', `${Number.isFinite(r.camera.fps) ? Math.round(r.camera.fps) : '?'} frames a second, ${r.camera.ms} ms each, ${r.camera.missed} slow copies`]] : []),
    ['Version', VERSION],
  ]
}
const asText = (r) => ['Dawn Flight', ...rows(r).map(([k, v]) => `${k}: ${v}`)].join('\n')

function Guide({ lit }) {
  return (
    <svg viewBox="0 0 100 133" preserveAspectRatio="xMidYMid meet" style={S.guide} aria-hidden="true">
      <path d="M50 20c9 0 15 7 15 17s-6 18-15 18-15-8-15-18 6-17 15-17zM8 118c0-30 8-44 32-50l3-9h14l3 9c24 6 32 20 32 50" fill="none" stroke={lit ? 'var(--ok-bd)' : '#fff'} strokeWidth={lit ? 2 : 1.2} strokeDasharray={lit ? undefined : '4 3'} />
    </svg>
  )
}

const S = {
  stack: { display: 'flex', flexDirection: 'column', gap: 16 },
  col: { display: 'flex', flexDirection: 'column', gap: 16 },
  row: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  p: { fontSize: 16, lineHeight: 1.5, color: 'var(--tx)', margin: 0 },
  big20: { fontSize: 20, lineHeight: 1.4, fontWeight: 600, color: 'var(--tx)', margin: 0 },
  set: { border: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' },
  legend: { padding: 0, fontSize: 16, fontWeight: 600, color: 'var(--tx)' },
  pick: { display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, fontSize: 16, color: 'var(--tx)' },
  dot: { width: 20, height: 20, flex: 'none', accentColor: 'var(--pkd)' },
  hint: { fontSize: 14, lineHeight: 1.5, color: 'var(--tx2)', margin: 0 },
  err: { fontSize: 14, lineHeight: 1.5, color: 'var(--err-tx)', margin: 0 },
  ul: { listStyle: 'disc', margin: 0, paddingLeft: 24, fontSize: 16, lineHeight: 1.5, color: 'var(--tx)' },
  preview: { position: 'relative', width: '100%', maxWidth: 320, margin: '0 auto', borderRadius: 12, overflow: 'hidden', background: 'var(--tx)' },
  thumb: { position: 'fixed', bottom: 16, right: 16, width: 48, height: 64, zIndex: 61, borderRadius: 12, overflow: 'hidden', background: 'var(--tx)' },
  big: { position: 'fixed', top: 16, left: '50%', transform: 'translateX(-50%)', height: '44dvh', aspectRatio: 0.75, zIndex: 63, borderRadius: 12, overflow: 'hidden', background: 'var(--tx)' },
  video: { width: '100%', height: '100%', objectFit: 'cover', display: 'block', transform: 'scaleX(-1)' },
  guide: { position: 'absolute', inset: 0, width: '100%', height: '100%' },
  chip: { position: 'absolute', left: 8, right: 8, bottom: 8, margin: 0, padding: '4px 8px', borderRadius: 12, background: 'var(--bgc)', color: 'var(--tx)', fontSize: 14, lineHeight: 1.5, fontWeight: 600, textAlign: 'center' },
  chipOn: { background: 'var(--ok-bg)', color: 'var(--ok-tx)' },
  level: { position: 'absolute', right: 8, width: 16, height: 16, borderRadius: '50%', background: 'var(--bgc)', border: '2px solid var(--tx)', opacity: 0, transition: 'bottom 0.1s linear, opacity 0.3s' },
  go: { display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center', textAlign: 'center' },
  goButton: { width: '100%', maxWidth: 320, fontSize: 20 },
  goLit: { boxShadow: '0 0 0 4px var(--bgp), 0 0 24px var(--pk)' },
  stage: { position: 'fixed', inset: 0, zIndex: 60, background: 'var(--bgp)', display: 'flex', justifyContent: 'center' },
  frame: { position: 'relative', height: '100dvh', width: 'min(100vw, 62dvh)', overflow: 'hidden' },
  canvas: { width: '100%', height: '100%', display: 'block' },
  line: { position: 'absolute', left: 16, right: 16, top: 48, textShadow: '0 0 8px var(--bgc), 0 0 8px var(--bgc), 0 0 16px var(--bgc)', margin: 0, textAlign: 'center', fontFamily: '"DM Serif Display", Georgia, serif', fontSize: 28, lineHeight: 1.2, color: 'var(--tx)', pointerEvents: 'none' },
  stop: { position: 'absolute', bottom: 24, left: 16 },
  panel: { position: 'absolute', left: 24, right: 24, top: '50%', transform: 'translateY(-50%)', background: 'var(--bgc)', border: '1px solid var(--bd)', borderRadius: 12, padding: 24, display: 'flex', flexDirection: 'column', gap: 16, zIndex: 62 },
  low: { top: 'auto', bottom: 24, transform: 'none' },
  dl: { margin: 0, display: 'grid', gap: 8 },
  pair: { display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', borderBottom: '1px solid var(--bd)', paddingBottom: 8 },
  dt: { fontSize: 14, color: 'var(--tx2)' },
  dd: { margin: 0, fontSize: 16, color: 'var(--tx)' },
}
