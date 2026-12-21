// /tag-scope: Tag Scope, a phone-first check of whether a Minew E8S
// accelerometer tag, heard only through its BLE advertisements, can show
// breathing (lab only, LabOnlyRoute).
//
// Chrome on Android listens to the tag's broadcasts (watchAdvertisements, still
// behind an experimental flag); the tag is never connected to. Two questions,
// one card each: does the phone hear the tag at its full ~9.5 frames/s (the
// Windows PC only heard ~2/s), and does the resampled signal carry a breath?
// Recording logs every advertisement and every "Mark inhale" tap to a local
// CSV on the phone.
//
// Stream mode ("Stream to lab", off by default) also sends the raw packets to
// Supabase in 30 s chunks (public.tag_scope_chunks), with posture labels,
// inhale marks, notes and paced-breathing cues on the same clock, so a Claude
// session can pull long wears (tag_scope_pull(), token-gated) and work on the
// algorithm. Chunking and the retry queue: tagScopeStream.js (tested headless).
//
// Signal maths: src/games/shared/breath/e8sSignal.js (tested headless).
// BLE: src/games/shared/breath/useE8sAdvertisements.js. ?sim=1 runs a simulated tag.
import { useState, useEffect, useRef, useCallback } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useE8sAdvertisements, FLAG_URL } from '../../games/shared/breath/useE8sAdvertisements'
import {
  createE8sProcessor, createReceptionStats, createE8sSim, decodeE8sFrame, formatRate,
  buildE8sCsv, markerRow, e8sFileName, E8S_NOMINAL_HZ, E8S_BREATH_BAND_HZ, E8S_ALGO_VERSION,
} from '../../games/shared/breath/e8sSignal.js'
import {
  createStreamSession, createChunkQueue, pacedSchedule, pacedPhaseAt,
  STREAM_CHUNK_MS, PLACEMENTS, POSTURE_LABELS, PACED_BPM, PACED_INHALE_FRAC, PACED_DURATION_S,
} from '../../games/shared/breath/tagScopeStream.js'

const PAGE_VERSION = '1.1'
const KICKER = 'Lab · Tag Scope'
const WINDOWS_S = [30, 60]
const DRAW_MS = 100
const STATS_MS = 500
const MIN_SPAN_MG = 20
const MARK_LABEL = 'inhale'
const EMPTY_LATEST = { rssi: null, battery: null, ffe1Hex: '', summary: '' }

const STATE_TEXT = {
  IDLE: 'Not listening', UNSUPPORTED: 'Chrome is not ready yet', PICKING: 'Choose the tag in the list…',
  LISTENING: 'Listening', STALLED: 'Nothing heard for 5 s', ERROR: 'Could not start listening',
}
// Append-only: ON CONFLICT (session_id, chunk_index) DO NOTHING, so a retried
// chunk never duplicates or overwrites the copy that landed.
const insertChunk = (row) => supabase.from('tag_scope_chunks')
  .upsert(row, { onConflict: 'session_id,chunk_index', ignoreDuplicates: true })

function phoneStorage() {
  try { return window.localStorage } catch { return null }
}

const VERDICT_TEXT = {
  waiting: 'Waiting for 5 s of packets',
  full: 'Full rate',
  partial: 'Partial: some packets are missed',
  duty_cycled: 'Duty-cycled (like the Windows PC)',
}

export default function TagScope() {
  const location = useLocation()
  const isSim = new URLSearchParams(location.search).get('sim') === '1'

  const [initialProc] = useState(createE8sProcessor)     // created once, not per render
  const [initialRecv] = useState(createReceptionStats)
  const procRef = useRef(initialProc)
  const recvRef = useRef(initialRecv)
  const lastKeyRef = useRef(null)
  const latestRef = useRef({ ...EMPTY_LATEST })
  const markersRef = useRef([])
  const recordingRef = useRef(false)
  const rowsRef = useRef([])
  const recStartRef = useRef(0)

  const [view, setView] = useState('breath')
  const [windowS, setWindowS] = useState(60)
  const [polarity, setPolarity] = useState(1)
  const [recv, setRecv] = useState(null)
  const [stats, setStats] = useState(null)
  const [latest, setLatest] = useState(EMPTY_LATEST)
  const [showSetup, setShowSetup] = useState(false)   // reopened by hand while listening
  const [copied, setCopied] = useState(false)
  const [markCount, setMarkCount] = useState(0)
  const [rec, setRec] = useState({ on: false, startWall: null, startT: 0, stopT: 0, rows: 0, saved: true })
  const [savedFile, setSavedFile] = useState(null)
  const [clock, setClock] = useState(() => performance.now())

  const [simOn, setSimOn] = useState(false)
  const [simRate, setSimRate] = useState(10)
  const [simSize, setSimSize] = useState(50)
  const [simDrop, setSimDrop] = useState(0)
  const [simHold, setSimHold] = useState(false)
  const simRef = useRef(null)

  // Stream mode
  const [queue] = useState(() => createChunkQueue({ storage: phoneStorage(), insert: insertChunk }))
  const streamRef = useRef(null)          // the open createStreamSession, or null
  const lastCutRef = useRef(0)
  const [streamOn, setStreamOn] = useState(false)
  const [streamSession, setStreamSession] = useState(null)   // { id, startedWall }
  const [streamStatus, setStreamStatus] = useState(() => queue.status())
  const [placement, setPlacement] = useState(PLACEMENTS[0])
  const [wearNote, setWearNote] = useState('')
  const [activeLabel, setActiveLabel] = useState(null)
  const [noteText, setNoteText] = useState('')
  const [lastNote, setLastNote] = useState(null)
  const [pacedOpen, setPacedOpen] = useState(false)
  const [pacedBpm, setPacedBpm] = useState(PACED_BPM[0])
  const [pacedTone, setPacedTone] = useState(true)
  const [pacedRun, setPacedRun] = useState(null)    // { bpm, key }
  const audioRef = useRef(null)
  const metaRef = useRef({ placement, wearNote, activeLabel, isSim })
  useEffect(() => { metaRef.current = { placement, wearNote, activeLabel, isSim } }, [placement, wearNote, activeLabel, isSim])

  // Every label, mark, note and paced cue goes through here, on the packets' clock.
  const logEvent = useCallback((kind, fields = {}, t = performance.now()) => {
    streamRef.current?.pushEvent({ t, kind, ...fields })
  }, [])

  // ── Incoming advertisements (tag or simulator) ────────────────────────────
  const onPacket = useCallback(({ t, wallMs, rssi, decoded, summary }) => {
    streamRef.current?.pushPacket({ t, wallMs, type: decoded.type, rssi, battery: decoded.battery, counts: decoded.counts })
    let isNew = null
    if (decoded.type === 'acc') {
      isNew = decoded.key !== lastKeyRef.current
      lastKeyRef.current = decoded.key
      procRef.current.pushPacket(t, decoded.x, decoded.y, decoded.z)
    }
    recvRef.current.push(t, decoded.type, isNew)
    const L = latestRef.current
    if (Number.isFinite(rssi)) L.rssi = rssi
    if (decoded.battery != null) L.battery = decoded.battery
    if (decoded.type === 'acc' || decoded.type === 'info' || decoded.type === 'ffe1_other') L.ffe1Hex = decoded.hex
    L.summary = summary || decoded.hex
    if (recordingRef.current) {
      rowsRef.current.push({
        wallMs, tMs: t - recStartRef.current, type: decoded.type, rssi, battery: decoded.battery,
        x: decoded.x, y: decoded.y, z: decoded.z, isNew, hex: decoded.hex, marker: '',
      })
    }
  }, [])

  const tag = useE8sAdvertisements({ onPacket })
  const listening = simOn || tag.state === 'LISTENING' || tag.state === 'STALLED'

  const freshStart = useCallback(() => {
    procRef.current = createE8sProcessor()
    recvRef.current = createReceptionStats()
    lastKeyRef.current = null
    procRef.current.polarity = polarity
  }, [polarity])

  // A new listen starts the readouts afresh; picking again while listening
  // keeps them (a cancelled picker should not wipe what is on screen).
  const find = (showAll) => { if (!listening) freshStart(); tag.connect({ showAll }) }
  const listenToLast = () => { if (!listening) freshStart(); tag.reconnectLast() }
  const scan = () => { freshStart(); tag.startScan() }

  const setupOpen = !listening || showSetup            // setup collapses once listening

  // ── Simulator ─────────────────────────────────────────────────────────────
  const startSim = () => {
    freshStart()
    simRef.current = createE8sSim({ seed: Math.floor(performance.now()) % 100000, rateBpm: simRate, sizeMg: simSize, dropProb: simDrop })
    setSimOn(true)
  }
  useEffect(() => {
    if (!simOn) return
    const id = setInterval(() => {
      for (const pk of simRef.current.packetsUntil(performance.now())) {
        const decoded = decodeE8sFrame(pk.dv)
        onPacket({ t: pk.t, wallMs: performance.timeOrigin + pk.t, rssi: pk.rssi, decoded, summary: `svc ffe1: ${decoded.hex}` })
      }
    }, 100)
    return () => clearInterval(id)
  }, [simOn, onPacket])
  useEffect(() => { if (simRef.current) simRef.current.rate = simRate }, [simRate])
  useEffect(() => { if (simRef.current) simRef.current.size = simSize }, [simSize])
  useEffect(() => { if (simRef.current) simRef.current.dropProb = simDrop }, [simDrop])
  useEffect(() => { if (simRef.current) simRef.current.hold = simHold }, [simHold])

  // ── Readouts (2×/s) ───────────────────────────────────────────────────────
  useEffect(() => {
    const id = setInterval(() => {
      const now = performance.now()
      setClock(now)
      setRecv(recvRef.current.snapshot(now))
      setStats(procRef.current.stats())
      setLatest({ ...latestRef.current })
      if (recordingRef.current) setRec(r => ({ ...r, rows: rowsRef.current.length }))
    }, STATS_MS)
    return () => clearInterval(id)
  }, [])

  // ── Stream mode ───────────────────────────────────────────────────────────
  // A stream session runs while "Stream to lab" is on and the tag is heard:
  // one session id per listening session. Stopping either closes it and queues
  // its last, partial chunk.
  const streamActive = streamOn && listening
  useEffect(() => {
    if (!streamActive) return
    const startPerf = performance.now()
    const m = metaRef.current
    const s = createStreamSession({
      sessionId: crypto.randomUUID(),
      startPerf,
      appVersion: PAGE_VERSION,
      algoVersion: E8S_ALGO_VERSION,
      meta: {
        placement: m.placement, note: m.wearNote.trim() || null, userAgent: navigator.userAgent,
        app_version: PAGE_VERSION, algo_version: E8S_ALGO_VERSION, simulated: !!m.isSim,
        started_wall: new Date(performance.timeOrigin + startPerf).toISOString(),
      },
    })
    if (m.activeLabel) s.pushEvent({ t: startPerf, kind: 'label', label: m.activeLabel, at_start: true })
    streamRef.current = s
    lastCutRef.current = startPerf
    setStreamSession({ id: s.sessionId, startedWall: Date.now() })
    return () => {
      const row = s.takeChunk(Date.now())
      if (row) queue.enqueue(row)
      if (streamRef.current === s) streamRef.current = null
      queue.flush()
    }
  }, [streamActive, queue])

  // Cut a chunk every 30 s; try the queue every second (it keeps its own backoff).
  useEffect(() => {
    const tick = () => {
      const s = streamRef.current
      const now = performance.now()
      if (s && now - lastCutRef.current >= STREAM_CHUNK_MS) {
        lastCutRef.current = now
        const row = s.takeChunk(Date.now())
        if (row) queue.enqueue(row)
      }
      queue.flush().finally(() => setStreamStatus(queue.status()))
    }
    tick()
    const id = setInterval(tick, 1000)
    const online = () => { queue.retryNow() }
    // Leaving the page: put the open chunk in the saved queue so the next visit sends it.
    const hide = () => {
      const s = streamRef.current
      if (!s) return
      lastCutRef.current = performance.now()
      const row = s.takeChunk(Date.now())
      if (row) queue.enqueue(row)
    }
    window.addEventListener('online', online)
    window.addEventListener('pagehide', hide)
    return () => {
      clearInterval(id)
      window.removeEventListener('online', online)
      window.removeEventListener('pagehide', hide)
    }
  }, [queue])

  const pickLabel = (label) => {
    setActiveLabel(label)
    logEvent('label', { label })
  }
  const changePlacement = (p) => {
    setPlacement(p)
    logEvent('note', { text: `placement: ${p}`, placement: p })
  }
  const addNote = () => {
    const text = noteText.trim()
    if (!text) return
    logEvent('note', { text })
    setNoteText('')
    setLastNote(text)
  }
  const startPaced = () => {
    if (pacedTone) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext
        if (AC && !audioRef.current) audioRef.current = new AC()
        audioRef.current?.resume?.()
      } catch { audioRef.current = null }
    }
    setPacedRun({ bpm: pacedBpm, key: performance.now(), audio: pacedTone ? audioRef.current : null })
  }

  const flip = () => {
    procRef.current.flip()
    setPolarity(procRef.current.polarity)
  }

  // ── Markers ───────────────────────────────────────────────────────────────
  const mark = () => {
    const t = performance.now()
    logEvent('marker', { label: MARK_LABEL }, t)
    markersRef.current.push({ t, label: MARK_LABEL })
    if (markersRef.current.length > 200) markersRef.current.splice(0, markersRef.current.length - 200)
    if (recordingRef.current) rowsRef.current.push(markerRow({ wallMs: performance.timeOrigin + t, tMs: t - recStartRef.current, label: MARK_LABEL }))
    setMarkCount(n => n + 1)
  }

  // ── Recording ─────────────────────────────────────────────────────────────
  const startRecording = () => {
    if (!rec.saved && rec.rows > 0 && !window.confirm('The last recording has not been saved. Discard it and start a new one?')) return
    const t = performance.now()
    rowsRef.current = []
    recStartRef.current = t
    recordingRef.current = true
    setSavedFile(null)
    setRec({ on: true, startWall: performance.timeOrigin + t, startT: t, stopT: 0, rows: 0, saved: false })
  }
  const stopRecording = () => {
    recordingRef.current = false
    setRec(r => ({ ...r, on: false, stopT: performance.now(), rows: rowsRef.current.length }))
  }
  useEffect(() => {
    if (rec.saved || !(rec.rows > 0 || rec.on)) return
    const h = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [rec.saved, rec.rows, rec.on])

  const save = () => {
    if (rec.on || !rowsRef.current.length) return
    const name = e8sFileName(rec.startWall)
    const blob = new Blob([buildE8sCsv(rowsRef.current)], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = name
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
    setSavedFile(name)
    setRec(x => ({ ...x, saved: true }))
  }

  const copyFlag = async () => {
    try { await navigator.clipboard.writeText(FLAG_URL); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { setCopied(false) }
  }

  const recElapsedS = rec.startT ? ((rec.on ? clock : rec.stopT) - rec.startT) / 1000 : 0
  const rate = formatRate(stats)
  const issues = tag.support.issues
  const flagMissing = issues.some(i => i.code === 'no_watch')
  const statusText = isSim ? (simOn ? 'Simulated tag running' : 'Simulated tag (no hardware)') : STATE_TEXT[tag.state]
  const typeList = recv ? Object.entries(recv.typeCounts).map(([k, v]) => `${k} ${v}`).join(' · ') : ''

  return (
    <div style={S.page}>
      <div style={S.inner}>
        <header style={S.header}>
          <div style={S.kicker}>{KICKER}{isSim ? ' · simulated tag' : ''}</div>
          <h1 style={S.h1}>Tag Scope</h1>
          <p style={S.lead}>Minew E8S breathing test. Nothing leaves this phone unless Stream to lab is on.</p>
          <Link to="/dashboard" style={S.back}>← radlab.zone</Link>
        </header>

        {/* ── Setup and listening status ─────────────────────────────────── */}
        <section style={S.card}>
          <div style={S.row}>
            <StatusDot on={listening && tag.state !== 'STALLED'} warn={tag.state === 'STALLED' || tag.state === 'ERROR'} />
            <span style={S.status}>{statusText}</span>
            <span style={S.spacer} />
            {listening && <button type="button" style={S.linkBtn} onClick={() => setShowSetup(o => !o)}>{showSetup ? 'Hide setup' : 'Show setup'}</button>}
          </div>
          {!isSim && listening && (
            <p style={S.hint}>
              {tag.mode === 'scan' ? 'Scan mode: any Minew tag in range is heard.' : `Tag ${tag.device?.name || 'without a name'} (${tag.device?.id ?? '?'})`}
              {' · '}{tag.wakeLockOn ? 'screen kept awake' : 'the screen may sleep and pause listening'}
            </p>
          )}
          {!isSim && tag.state === 'STALLED' && (
            <div style={S.notice}>
              Nothing heard for 5 s. Check the tag is not connected to BeaconSET+, then restart.
              <div style={S.rowTop}><Btn onClick={tag.restart}>Restart listening</Btn></div>
            </div>
          )}
          {tag.error && <p style={S.errText}>{tag.error}</p>}

          {setupOpen && !isSim && (
            <>
              {flagMissing && (
                <div style={S.flagCard}>
                  <strong style={S.flagTitle}>Turn on one Chrome setting first</strong>
                  <div style={S.flagBox}><code style={S.code}>{FLAG_URL}</code></div>
                  <Btn ghost small onClick={copyFlag}>{copied ? 'Copied' : 'Copy'}</Btn>
                  <ol style={S.steps}>
                    <li>Paste it into Chrome's address bar and open it.</li>
                    <li>Set <strong>Experimental Web Platform features</strong> to <strong>Enabled</strong>.</li>
                    <li>Tap <strong>Relaunch</strong>, then come back to this page.</li>
                  </ol>
                </div>
              )}
              {issues.filter(i => i.code !== 'no_watch').map(i => <p key={i.code} style={S.errText}>{i.text}</p>)}
              <ul style={S.checklist}>
                <li>Close BeaconSET+ or disconnect it from the tag. A connected tag stops broadcasting.</li>
                <li>Bluetooth on. Allow Chrome's Nearby devices (or Location) permission if asked.</li>
              </ul>
              <Btn block onClick={() => find(false)} disabled={!tag.support.ok || tag.state === 'PICKING'}>Find tag</Btn>
              <Btn block ghost onClick={() => find(true)} disabled={!tag.support.ok || tag.state === 'PICKING'}>Show all devices</Btn>
              <p style={S.hint}>The tag has no name. Pick “Unknown or unsupported device” ending 53:3F.</p>
              <div style={S.row}>
                {tag.support.canReconnect && <Btn ghost small onClick={listenToLast} disabled={!tag.support.ok}>Use last tag</Btn>}
                {tag.support.canScan && <Btn ghost small onClick={scan} disabled={!tag.support.ok}>Try scan mode (experimental)</Btn>}
                {listening && <Btn ghost small onClick={tag.stop}>Stop listening</Btn>}
              </div>
            </>
          )}

          {isSim && (
            <div style={S.simCol}>
              {!simOn && <Btn block onClick={startSim}>Start simulation</Btn>}
              <label style={S.simLabel}>
                Breathing rate <strong>{simRate}/min</strong>
                <input type="range" min={4} max={30} step={1} value={simRate} onChange={e => setSimRate(Number(e.target.value))} />
              </label>
              <label style={S.simLabel}>
                Breathing size <strong>{simSize} mg</strong>
                <input type="range" min={0} max={100} step={5} value={simSize} onChange={e => setSimSize(Number(e.target.value))} />
              </label>
              <label style={S.simLabel}>
                Packets lost <strong>{Math.round(simDrop * 100)}%</strong>
                <input type="range" min={0} max={0.95} step={0.05} value={simDrop} onChange={e => setSimDrop(Number(e.target.value))} />
              </label>
              <Btn ghost small onClick={() => setSimHold(h => !h)}>{simHold ? 'Breathe again' : 'Hold breath'}</Btn>
            </div>
          )}
        </section>

        {/* ── Stream to lab ──────────────────────────────────────────────── */}
        <section style={S.card}>
          <div style={S.row}>
            <h2 style={S.h2}>Stream to lab</h2>
            <span style={S.spacer} />
            <button type="button" role="switch" aria-checked={streamOn} onClick={() => setStreamOn(o => !o)}
              style={{ ...S.seg, ...(streamOn ? S.segOn : null) }}>
              {streamOn ? 'On' : 'Off'}
            </button>
          </div>
          <p style={S.hint}>
            Sends the raw packets, your labels, marks and notes to the lab database every 30 s, for working on the
            breathing algorithm. Unsent chunks wait on the phone and are retried.
          </p>
          <div style={S.formRow}>
            <label style={S.simLabel}>
              Where the tag is
              <select value={placement} onChange={e => changePlacement(e.target.value)} style={S.input}>
                {PLACEMENTS.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label style={S.simLabel}>
              Wear note (sent with the session)
              <input type="text" value={wearNote} onChange={e => setWearNote(e.target.value)} placeholder="e.g. under shirt, taped" style={S.input} disabled={streamActive} />
            </label>
          </div>
          <div style={S.streamStatus}>
            <strong style={S.status}>
              {streamActive ? 'Streaming' : streamOn ? 'On: starts when the tag is heard' : 'Off'}
            </strong>
            <span style={S.hint}>
              {streamSession && streamActive ? `Session ${streamSession.id.slice(0, 8)} · ` : ''}
              {streamStatus.sent} sent · {streamStatus.queued} queued
              {' · '}last upload {streamStatus.lastOkAt ? new Date(streamStatus.lastOkAt).toLocaleTimeString() : 'none yet'}
            </span>
            {streamStatus.lastError && (
              <span style={S.errText}>
                Last error: {streamStatus.lastError}
                {streamStatus.queued > 0 && ' (retrying)'}
              </span>
            )}
          </div>
          {streamOn && <div style={S.notice}>Keep this page open and the screen on; plug in for long wears.</div>}
        </section>

        {/* ── Labels, notes, paced check ─────────────────────────────────── */}
        <section style={S.card}>
          <h2 style={S.h2}>What you are doing</h2>
          <div style={S.labelGrid}>
            {POSTURE_LABELS.map(l => (
              <button key={l} type="button" onClick={() => pickLabel(l)} aria-pressed={activeLabel === l}
                style={{ ...S.labelBtn, ...(activeLabel === l ? S.segOn : null) }}>
                {l}
              </button>
            ))}
          </div>
          <p style={S.hint}>
            {activeLabel ? `Now: ${activeLabel}. ` : 'Tap what you are doing; tap again when it changes. '}
            {streamActive ? 'Each tap is logged.' : 'Logged only while streaming.'}
          </p>
          <div style={S.noteRow}>
            <input type="text" value={noteText} onChange={e => setNoteText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') addNote() }} placeholder="Note (e.g. coughed, coffee)" style={{ ...S.input, ...S.noteInput }} />
            <Btn ghost small onClick={addNote} disabled={!noteText.trim()}>Note</Btn>
          </div>
          {lastNote && <p style={S.hint}>Last note: {lastNote}</p>}
          <div style={S.row}>
            <Btn ghost small onClick={() => setPacedOpen(o => !o)}>{pacedOpen ? 'Hide paced check' : 'Paced check'}</Btn>
          </div>
          {pacedOpen && (
            <div style={S.simCol}>
              <p style={S.hint}>A 60 s guided breath. Follow the circle; each cue is logged on the packets' clock.</p>
              <div style={S.row}>
                {PACED_BPM.map(b => (
                  <button key={b} type="button" onClick={() => setPacedBpm(b)} style={{ ...S.seg, ...(pacedBpm === b ? S.segOn : null) }}>{b}/min</button>
                ))}
                <span style={S.spacer} />
                <button type="button" onClick={() => setPacedTone(x => !x)} style={{ ...S.seg, ...(pacedTone ? S.segOn : null) }}>Tone {pacedTone ? 'on' : 'off'}</button>
              </div>
              <Btn block onClick={startPaced}>Start {pacedBpm}/min</Btn>
            </div>
          )}
        </section>

        {/* ── Reception ──────────────────────────────────────────────────── */}
        <section style={S.card}>
          <h2 style={S.h2}>Reception <span style={S.muted}>(last 10 s)</span></h2>
          <div>
            <span style={S.big}>{recv?.totals.all ? fmt(recv.accPerS, 1) : '—'}</span>
            <span style={S.bigSub}> ACC packets/s of ~{E8S_NOMINAL_HZ} sent{Number.isFinite(recv?.pctNominal) && recv.totals.all ? ` · ${Math.round(recv.pctNominal)}%` : ''}</span>
          </div>
          <div style={{ ...S.verdict, ...(recv?.verdict === 'full' ? S.verdictGood : recv?.verdict === 'duty_cycled' ? S.verdictBad : null) }}>
            {recv && recv.totals.all ? VERDICT_TEXT[recv.verdict] : 'No packets yet'}
          </div>
          <div style={S.chips}>
            <Chip label="New samples/s" value={fmt(recv?.newPerS, 1)} sub="identical readings are not counted" />
            <Chip label="Median gap" value={fmt(recv?.medianGapMs, 0, ' ms')} sub="between ACC packets" />
            <Chip label="p90 / max gap" value={recv && Number.isFinite(recv.p90GapMs) ? `${Math.round(recv.p90GapMs)} / ${Math.round(recv.maxGapMs)}` : '—'} sub="ms" />
            <Chip label="Gaps > 1 s" value={recv ? `${recv.longGapsWindow}` : '—'} sub={recv ? `${recv.longGapsTotal} since start` : 'since start'} />
            <Chip label="Signal (RSSI)" value={latest.rssi != null ? `${latest.rssi} dBm` : '—'} sub="closer to 0 is stronger" />
            <Chip label="Battery" value={latest.battery != null ? `${latest.battery}%` : '—'} sub="from the tag" />
            <Chip label="Session average" value={fmt(recv?.sessionAccPerS, 1, '/s')} sub={recv ? `ACC over ${fmtClock(recv.sessionS)}` : 'ACC since start'} />
            <Chip label="All packets/s" value={fmt(recv?.allPerS, 1)} sub="every frame type" />
          </div>
          {typeList && <p style={S.hint}>Frame types: {typeList}</p>}
        </section>

        {/* ── Waveform ───────────────────────────────────────────────────── */}
        <section style={S.card}>
          <div style={S.row}>
            <h2 style={S.h2}>Signal</h2>
            <span style={S.spacer} />
            <button type="button" onClick={() => setView('breath')} style={{ ...S.seg, ...(view === 'breath' ? S.segOn : null) }}>Breath</button>
            <button type="button" onClick={() => setView('xyz')} style={{ ...S.seg, ...(view === 'xyz' ? S.segOn : null) }}>X Y Z</button>
          </div>
          <div style={S.row}>
            {WINDOWS_S.map(w => (
              <button key={w} type="button" onClick={() => setWindowS(w)} style={{ ...S.seg, ...(windowS === w ? S.segOn : null) }}>{w} s</button>
            ))}
            <span style={S.spacer} />
            <Btn ghost small onClick={flip}>{polarity < 0 ? 'Flipped' : 'Flip'}</Btn>
          </div>
          <Scope procRef={procRef} markersRef={markersRef} windowS={windowS} view={view} />
          <div style={S.chips}>
            <Chip label="Breaths/min" value={rate.value} sub={rate.note} />
            <Chip label="Size" value={fmt(stats?.sizeMg, 0, ' mg')} sub="peak, half of peak to peak" />
            <Chip label="Share" value={Number.isFinite(stats?.share) ? `${Math.round(stats.share * 100)}%` : '—'} sub="movement along one direction" />
            <Chip label="Rhythm" value={fmt(stats?.rhythm, 2)} sub="how regularly it repeats (0–1)" />
          </div>
          <p style={S.hint}>
            Breath is the three axes resampled to 10 Hz, filtered to breathing speeds
            ({E8S_BREATH_BAND_HZ[0]}–{E8S_BREATH_BAND_HZ[1]} Hz) and combined along the direction they
            move most, over the last 40 s. Dashed stretches were bridged across missed packets. The
            tag reads in steps of about 8–12 mg, so breaths under ~10 mg will not show.
          </p>
        </section>

        {/* ── Debug ──────────────────────────────────────────────────────── */}
        <details style={S.card}>
          <summary style={S.summary}>Debug</summary>
          <dl style={S.dl}>
            <dt style={S.dt}>Last FFE1 payload</dt><dd style={S.dd}><code style={S.code}>{latest.ffe1Hex || '—'}</code></dd>
            <dt style={S.dt}>Last packet</dt><dd style={S.dd}><code style={S.code}>{latest.summary || '—'}</code></dd>
            <dt style={S.dt}>Device</dt><dd style={S.dd}>{isSim ? 'simulated' : (tag.device?.id ?? '—')}</dd>
            <dt style={S.dt}>Mode</dt><dd style={S.dd}>{isSim ? 'simulator' : (tag.mode ?? '—')} · {tag.state}</dd>
            <dt style={S.dt}>Version</dt><dd style={S.dd}>Tag Scope {PAGE_VERSION}</dd>
          </dl>
        </details>
      </div>

      {pacedRun && (
        <PacedOverlay key={pacedRun.key} bpm={pacedRun.bpm} audio={pacedRun.audio}
          onLog={logEvent} onClose={() => setPacedRun(null)} />
      )}

      {/* ── Sticky bottom bar ────────────────────────────────────────────── */}
      <div style={S.bar}>
        <div style={S.barInner}>
          <button type="button" onPointerDown={mark} style={{ ...S.barBtn, ...S.barPrimary }} aria-label="Mark inhale">
            Mark inhale{markCount ? ` (${markCount})` : ''}
          </button>
          <button type="button" onClick={rec.on ? stopRecording : startRecording} disabled={!rec.on && !listening}
            style={{ ...S.barBtn, ...S.barSmallText, ...(rec.on ? S.barRec : null), opacity: !rec.on && !listening ? 0.4 : 1 }}>
            {rec.on ? `Stop ${fmtClock(recElapsedS)}` : 'Record'}
          </button>
          <button type="button" onClick={save} disabled={rec.on || !(rec.rows > 0)}
            style={{ ...S.barBtn, ...S.barSmallText, opacity: rec.on || !(rec.rows > 0) ? 0.4 : 1 }}>
            Save CSV
          </button>
        </div>
        <div style={S.barNote}>
          {rec.on ? `Recording · ${rec.rows.toLocaleString()} rows` : savedFile ? `Saved ${savedFile}` : rec.rows > 0 ? `${rec.rows.toLocaleString()} rows not saved` : 'Not recording'}
        </div>
      </div>
    </div>
  )
}

// ── The scope ───────────────────────────────────────────────────────────────

const BREATH_H = 220
const XYZ_LANE_H = 100
const AXIS_H = 24
const GUTTER = 56
const XYZ_LANES = [
  { key: 'dx', raw: 'dx', name: 'X', color: 'tx' },
  { key: 'dy', raw: 'dy', name: 'Y', color: 'tx2' },
  { key: 'dz', raw: 'dz', name: 'Z', color: 'pkd' },
]

function niceSpan(v) {
  const s = Math.max(MIN_SPAN_MG, v)
  const p = 10 ** Math.floor(Math.log10(s))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= s) return m * p
  return 10 * p
}

const canvasHeight = (view) => (view === 'xyz' ? 3 * XYZ_LANE_H : BREATH_H) + AXIS_H

function Scope({ procRef, markersRef, windowS, view }) {
  const canvasRef = useRef(null)
  const cfgRef = useRef({ windowS, view })
  useEffect(() => { cfgRef.current = { windowS, view } }, [windowS, view])

  useEffect(() => {
    let colors = null, colorsAt = 0
    const draw = () => {
      const cv = canvasRef.current
      if (!cv) return
      const { windowS: winS, view: v } = cfgRef.current
      const dpr = window.devicePixelRatio || 1
      const W = cv.clientWidth, Ht = canvasHeight(v)
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(Ht * dpr)) {
        cv.width = Math.round(W * dpr); cv.height = Math.round(Ht * dpr)
      }
      const now = performance.now()
      if (!colors || now - colorsAt > 2000) {
        const cs = getComputedStyle(cv)
        const g = (n) => cs.getPropertyValue(n).trim()
        colors = { bg: g('--bgc'), bd: g('--bds'), tx: g('--tx'), tx2: g('--tx2'), gy: g('--gy'), pk: g('--pk'), pkd: g('--pkd') }
        colorsAt = now
      }
      const ctx = cv.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.fillStyle = colors.bg
      ctx.fillRect(0, 0, W, Ht)
      const winMs = winS * 1000
      const plotW = Math.max(40, W - GUTTER - 8)
      const x0 = GUTTER
      const h = procRef.current.history(winMs)
      const tNow = now
      const xOf = (t) => x0 + plotW * (1 - (tNow - t) / winMs)
      ctx.textBaseline = 'middle'

      const lanes = v === 'xyz'
        ? XYZ_LANES.map((l, i) => ({ ...l, top: i * XYZ_LANE_H, height: XYZ_LANE_H }))
        : [{ key: 'c', name: 'Breath', color: 'pkd', top: 0, height: BREATH_H }]

      for (const lane of lanes) {
        const { top, height } = lane
        const mid = top + height / 2
        const vals = h[lane.key]
        let mx = 0
        for (const val of vals) if (Math.abs(val) > mx) mx = Math.abs(val)
        if (lane.raw) for (const val of h.raw[lane.raw]) if (Math.abs(val) > mx) mx = Math.abs(val)
        const span = niceSpan(mx * 1.1)
        const yOf = (val) => mid - (val / span) * (height / 2 - 8)
        ctx.strokeStyle = colors.bd; ctx.lineWidth = 1
        ctx.beginPath(); ctx.moveTo(x0, top + height - 0.5); ctx.lineTo(x0 + plotW, top + height - 0.5); ctx.stroke()
        ctx.setLineDash([4, 4])
        ctx.beginPath(); ctx.moveTo(x0, mid); ctx.lineTo(x0 + plotW, mid); ctx.stroke()
        ctx.setLineDash([])
        ctx.fillStyle = colors.tx; ctx.font = '600 14px "DM Sans", system-ui, sans-serif'
        ctx.fillText(lane.name, 8, top + 16)
        ctx.font = '12px "DM Sans", system-ui, sans-serif'; ctx.fillStyle = colors.tx2
        ctx.fillText(`±${span}`, 8, top + height - 24)
        ctx.fillText('mg', 8, top + height - 8)

        ctx.save()
        ctx.beginPath(); ctx.rect(x0, top, plotW, height); ctx.clip()
        // segments: solid where packets arrived, dashed grey where bridged, broken at NaN
        const col = colors[lane.color] || colors.tx
        let i = 1
        while (i < vals.length) {
          if (!Number.isFinite(vals[i - 1]) || !Number.isFinite(vals[i])) { i++; continue }
          const gap = h.gap[i]
          ctx.beginPath()
          ctx.moveTo(xOf(h.t[i - 1]), yOf(vals[i - 1]))
          while (i < vals.length && Number.isFinite(vals[i]) && h.gap[i] === gap) {
            ctx.lineTo(xOf(h.t[i]), yOf(vals[i])); i++
          }
          ctx.strokeStyle = gap ? colors.gy : col
          ctx.lineWidth = lane.key === 'c' ? 2 : 1.5
          ctx.setLineDash(gap ? [4, 4] : [])
          ctx.stroke()
        }
        ctx.setLineDash([])
        if (lane.raw) {
          ctx.fillStyle = col
          const rt = h.raw.t, rv = h.raw[lane.raw]
          for (let k = 0; k < rt.length; k++) {
            ctx.beginPath(); ctx.arc(xOf(rt[k]), yOf(rv[k]), 2, 0, 2 * Math.PI); ctx.fill()
          }
        }
        ctx.restore()
      }

      // time axis
      const axTop = Ht - AXIS_H
      const step = winS >= 60 ? 10 : 5
      ctx.fillStyle = colors.tx2; ctx.strokeStyle = colors.bd; ctx.textAlign = 'center'
      ctx.font = '12px "DM Sans", system-ui, sans-serif'
      for (let s = 0; s <= winS; s += step) {
        const X = x0 + plotW * (1 - s / winS)
        ctx.globalAlpha = 0.35
        ctx.beginPath(); ctx.moveTo(X, 0); ctx.lineTo(X, axTop + 4); ctx.stroke()
        ctx.globalAlpha = 1
        ctx.fillText(s === 0 ? '0' : `−${s}`, X, axTop + 14)
      }
      ctx.textAlign = 'left'
      ctx.fillText('s ago', 8, axTop + 14)

      // inhale markers
      ctx.strokeStyle = colors.pk; ctx.lineWidth = 1.5
      for (const m of markersRef.current) {
        const age = tNow - m.t
        if (age < 0 || age > winMs) continue
        const X = xOf(m.t)
        ctx.beginPath(); ctx.moveTo(X, 0); ctx.lineTo(X, axTop); ctx.stroke()
      }
      if (!h.t.length) {
        ctx.fillStyle = colors.tx2; ctx.textAlign = 'center'
        ctx.fillText('Waiting for the tag…', x0 + plotW / 2, axTop / 2)
        ctx.textAlign = 'left'
      }
    }
    draw()
    const id = setInterval(draw, DRAW_MS)
    return () => clearInterval(id)
  }, [procRef, markersRef])

  return <canvas ref={canvasRef} style={{ ...S.canvas, height: canvasHeight(view) }} aria-label="Live breathing trace from the tag" />
}

// ── Paced check overlay ─────────────────────────────────────────────────────
//
// Cue times are fixed from the start (pacedSchedule), so each logged cue's t is
// its intended time; requestAnimationFrame only draws and notices them.

function beep(ctx, freq) {
  if (!ctx) return
  try {
    const osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.15)
    osc.connect(gain); gain.connect(ctx.destination)
    osc.start(); osc.stop(ctx.currentTime + 0.16)
  } catch { /* no sound is fine */ }
}

function PacedOverlay({ bpm, audio, onLog, onClose }) {
  const circleRef = useRef(null)
  const logRef = useRef(onLog)
  useEffect(() => { logRef.current = onLog })
  const [phase, setPhase] = useState('in')
  const [leftS, setLeftS] = useState(PACED_DURATION_S)
  const [done, setDone] = useState(false)
  const endRef = useRef(null)          // ends the run early (Stop)

  useEffect(() => {
    const ratio = PACED_INHALE_FRAC
    const startT = performance.now()
    const sched = pacedSchedule({ startT, bpm, inhaleFrac: ratio, durationS: PACED_DURATION_S })
    const log = (fields, t) => logRef.current('paced', { bpm, ratio, ...fields }, t)
    log({ phase: 'start', duration_s: PACED_DURATION_S }, startT)
    let next = 0, ended = false, raf = 0, shownPhase = null, shownLeft = null
    const finish = (t, cancelled) => {
      if (ended) return
      ended = true
      cancelAnimationFrame(raf)
      log(cancelled ? { phase: 'end', cancelled: true } : { phase: 'end' }, t)
      setDone(true)
    }
    endRef.current = () => finish(performance.now(), true)
    const frame = () => {
      const now = performance.now()
      while (next < sched.cues.length && sched.cues[next].t <= now) {
        const c = sched.cues[next++]
        log({ phase: c.phase }, c.t)
        if (now - c.t < 500) {                 // no burst of cues after the page was hidden
          beep(audio, c.phase === 'in' ? 523 : 392)
          try { navigator.vibrate?.(c.phase === 'in' ? 60 : [30, 60, 30]) } catch { /* optional */ }
        }
      }
      if (now >= sched.endT) { finish(sched.endT, false); return }
      const st = pacedPhaseAt(sched, startT, now)
      if (circleRef.current) circleRef.current.style.transform = `scale(${0.35 + 0.65 * st.size})`
      if (st.phase !== shownPhase) { shownPhase = st.phase; setPhase(st.phase) }
      const left = Math.ceil((sched.endT - now) / 1000)
      if (left !== shownLeft) { shownLeft = left; setLeftS(left) }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => finish(performance.now(), true)
  }, [bpm, audio])

  return (
    <div style={S.overlay} role="dialog" aria-label="Paced breathing check">
      <div style={S.kicker}>Paced check · {bpm}/min</div>
      <div style={S.circleBox}>
        <div style={S.circleRing} />
        <div ref={circleRef} style={S.circle} />
      </div>
      <div style={S.pacedText} aria-live="polite">{done ? 'Done' : phase === 'in' ? 'Breathe in' : 'Breathe out'}</div>
      <p style={S.hint}>{done ? 'Logged. You can close this.' : `${fmtClock(leftS)} left`}</p>
      {done
        ? <Btn onClick={onClose}>Close</Btn>
        : <Btn ghost onClick={() => { endRef.current?.(); onClose() }}>Stop</Btn>}
    </div>
  )
}

// ── Small parts ─────────────────────────────────────────────────────────────

const fmt = (v, d = 1, suffix = '') => (Number.isFinite(v) ? `${v.toFixed(d)}${suffix}` : '—')
const fmtClock = (s) => {
  if (!Number.isFinite(s) || s < 0) return '0:00'
  const m = Math.floor(s / 60), r = Math.floor(s % 60)
  return `${m}:${String(r).padStart(2, '0')}`
}

function Btn({ children, onClick, disabled, ghost, small, block, type = 'button' }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      style={{ ...(ghost ? S.ghostBtn : S.btn), ...(small ? S.small : null), ...(block ? S.block : null), opacity: disabled ? 0.4 : 1, cursor: disabled ? 'default' : 'pointer' }}>
      {children}
    </button>
  )
}

function Chip({ label, value, sub }) {
  return (
    <div style={S.chip}>
      <span style={S.chipLabel}>{label}</span>
      <span style={S.chipValue}>{value}</span>
      {sub && <span style={S.chipSub}>{sub}</span>}
    </div>
  )
}

function StatusDot({ on, warn }) {
  return <span style={{ ...S.dot, background: warn ? 'var(--err-tx)' : on ? 'var(--pk)' : 'var(--gy)' }} aria-hidden="true" />
}

const S = {
  page: { minHeight: '100vh', background: 'var(--bg)', fontFamily: '"DM Sans", system-ui, sans-serif' },
  inner: { maxWidth: 560, margin: '0 auto', padding: '24px 16px 32px', display: 'flex', flexDirection: 'column', gap: 16 },
  header: { display: 'flex', flexDirection: 'column', gap: 4 },
  kicker: { fontFamily: '"Space Mono", monospace', fontSize: 12, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--pkd)' },
  h1: { fontFamily: '"DM Serif Display", Georgia, serif', fontWeight: 400, fontSize: 28, margin: 0, color: 'var(--tx)' },
  h2: { fontFamily: '"DM Serif Display", Georgia, serif', fontWeight: 400, fontSize: 20, margin: 0, color: 'var(--tx)' },
  lead: { fontSize: 16, lineHeight: 1.5, color: 'var(--tx2)', margin: 0 },
  back: { fontSize: 14, color: 'var(--pkd)', textDecoration: 'none' },
  card: { background: 'var(--bgc)', border: '1px solid var(--bd)', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 },
  row: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  rowTop: { display: 'flex', gap: 8, marginTop: 8 },
  spacer: { flex: '1 1 auto' },
  hint: { fontSize: 14, lineHeight: 1.5, color: 'var(--tx2)', margin: 0, overflowWrap: 'anywhere' },
  muted: { fontSize: 14, color: 'var(--tx2)', fontFamily: '"DM Sans", system-ui, sans-serif' },
  status: { fontSize: 16, fontWeight: 600, color: 'var(--tx)' },
  errText: { fontSize: 14, color: 'var(--err-tx)', margin: 0 },
  notice: { background: 'var(--pkb)', border: '1px solid var(--pk)', borderRadius: 12, padding: 16, fontSize: 14, color: 'var(--tx)' },
  flagCard: { background: 'var(--bgp)', border: '1px solid var(--pk)', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' },
  flagTitle: { fontSize: 16, color: 'var(--tx)' },
  flagBox: { alignSelf: 'stretch', background: 'var(--bgc)', border: '1px solid var(--bds)', borderRadius: 12, padding: 8, overflowWrap: 'anywhere' },
  code: { fontFamily: '"Space Mono", monospace', fontSize: 12, color: 'var(--tx)', overflowWrap: 'anywhere' },
  steps: { margin: 0, paddingLeft: 24, fontSize: 14, lineHeight: 1.5, color: 'var(--tx)' },
  checklist: { margin: 0, paddingLeft: 24, fontSize: 14, lineHeight: 1.5, color: 'var(--tx)', display: 'flex', flexDirection: 'column', gap: 4 },
  btn: { background: 'var(--pkd)', color: 'var(--bgc)', border: 'none', borderRadius: 24, padding: '8px 24px', fontSize: 16, fontWeight: 600, fontFamily: 'inherit', minHeight: 48 },
  ghostBtn: { background: 'var(--bgc)', color: 'var(--pkd)', border: '1px solid var(--bds)', borderRadius: 24, padding: '8px 24px', fontSize: 16, fontWeight: 600, fontFamily: 'inherit', minHeight: 48 },
  small: { padding: '4px 16px', fontSize: 14, minHeight: 40 },
  block: { width: '100%' },
  linkBtn: { background: 'none', border: 'none', padding: 0, fontSize: 14, color: 'var(--pkd)', cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline' },
  seg: { background: 'var(--bgc)', color: 'var(--tx2)', border: '1px solid var(--bds)', borderRadius: 24, padding: '8px 16px', fontSize: 14, fontFamily: 'inherit', cursor: 'pointer', minHeight: 40 },
  segOn: { background: 'var(--pkb)', color: 'var(--pkd)', border: '1px solid var(--pk)', fontWeight: 600 },
  simCol: { display: 'flex', flexDirection: 'column', gap: 16, borderTop: '1px solid var(--bd)', paddingTop: 16 },
  simLabel: { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, color: 'var(--tx2)' },
  big: { fontSize: 36, fontWeight: 600, color: 'var(--tx)', lineHeight: 1.1 },
  bigSub: { fontSize: 14, color: 'var(--tx2)' },
  verdict: { fontSize: 16, fontWeight: 600, color: 'var(--tx2)', background: 'var(--bgp)', border: '1px solid var(--bd)', borderRadius: 12, padding: '8px 16px' },
  verdictGood: { color: 'var(--pkd)', background: 'var(--pkb)', border: '1px solid var(--pk)' },
  verdictBad: { color: 'var(--err-tx)', background: 'var(--err-bg)', border: '1px solid var(--err-bd)' },
  canvas: { width: '100%', display: 'block', borderRadius: 12, border: '1px solid var(--bd)', touchAction: 'pan-y' },
  chips: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 },
  chip: { background: 'var(--bgp)', border: '1px solid var(--bd)', borderRadius: 12, padding: 8, display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 },
  chipLabel: { fontFamily: '"Space Mono", monospace', fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--tx2)' },
  chipValue: { fontSize: 20, fontWeight: 600, color: 'var(--tx)' },
  chipSub: { fontSize: 12, color: 'var(--tx2)', lineHeight: 1.4 },
  summary: { fontSize: 14, fontWeight: 600, color: 'var(--tx2)', cursor: 'pointer' },
  dl: { margin: 0, display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 8, fontSize: 14, color: 'var(--tx)' },
  dt: { color: 'var(--tx2)' },
  dd: { margin: 0, minWidth: 0, overflowWrap: 'anywhere' },
  dot: { display: 'inline-block', width: 12, height: 12, borderRadius: '50%', flex: 'none' },
  bar: { position: 'sticky', bottom: 0, background: 'var(--bgc)', borderTop: '1px solid var(--bds)', padding: '8px 16px', zIndex: 10 },
  barInner: { maxWidth: 560, margin: '0 auto', display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr) minmax(0, 2fr)', gap: 8 },
  barBtn: { minHeight: 56, borderRadius: 24, border: '1px solid var(--bds)', background: 'var(--bgc)', color: 'var(--pkd)', fontSize: 16, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', padding: '0 4px', whiteSpace: 'nowrap', touchAction: 'manipulation', userSelect: 'none' },
  barSmallText: { fontSize: 14 },
  barPrimary: { background: 'var(--pkd)', color: 'var(--bgc)', border: 'none' },
  barRec: { background: 'var(--err-bg)', color: 'var(--err-tx)', border: '1px solid var(--err-bd)' },
  formRow: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 },
  input: { fontSize: 16, fontFamily: 'inherit', color: 'var(--tx)', background: 'var(--bgc)', border: '1px solid var(--bds)', borderRadius: 12, padding: 8, minHeight: 48, minWidth: 0 },
  streamStatus: { display: 'flex', flexDirection: 'column', gap: 4, background: 'var(--bgp)', border: '1px solid var(--bd)', borderRadius: 12, padding: 16 },
  labelGrid: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 },
  labelBtn: { background: 'var(--bgc)', color: 'var(--tx)', border: '1px solid var(--bds)', borderRadius: 24, padding: '8px 16px', fontSize: 16, fontFamily: 'inherit', cursor: 'pointer', minHeight: 56, touchAction: 'manipulation' },
  noteRow: { display: 'flex', gap: 8, alignItems: 'center' },
  noteInput: { flex: '1 1 auto' },
  overlay: { position: 'fixed', inset: 0, zIndex: 30, background: 'var(--bg)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 24, padding: 24 },
  circleBox: { position: 'relative', width: 240, height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  circleRing: { position: 'absolute', inset: 0, borderRadius: '50%', border: '2px dashed var(--bds)' },
  circle: { width: 240, height: 240, borderRadius: '50%', background: 'var(--pkb)', border: '2px solid var(--pk)', transform: 'scale(0.35)', willChange: 'transform' },
  pacedText: { fontFamily: '"DM Serif Display", Georgia, serif', fontSize: 36, color: 'var(--tx)' },
  barNote: { maxWidth: 560, margin: '4px auto 0', fontSize: 12, color: 'var(--tx2)', textAlign: 'center' },
}
