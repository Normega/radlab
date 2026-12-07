import { useRef, useState, useCallback, useEffect } from 'react'
import { FFE1, FEAA, decodeE8sFrame, describeOther, summarize } from './e8sSignal.js'

// ── useE8sAdvertisements ────────────────────────────────────────────────────
//
// Listens to a Minew E8S tag's BLE advertisements in Chrome, without ever
// connecting to it (a connected tag stops advertising). Written for Tag Scope
// (/tag-scope).
//
//   const tag = useE8sAdvertisements({ onPacket })
//   onPacket({ t, wallMs, rssi, decoded, summary })
//     t        performance.now() ms of the advertisement (event timeStamp)
//     wallMs   performance.timeOrigin + t
//     decoded  decodeE8sFrame(...) for FFE1 payloads, else { type: 'ibeacon' |
//              'eddystone_tlm' | ..., hex: summary }
//   tag.state: 'IDLE' | 'UNSUPPORTED' | 'PICKING' | 'LISTENING' | 'STALLED' | 'ERROR'
//
// watchAdvertisements() is still behind chrome://flags/#enable-experimental-
// web-platform-features (Chrome on Android, desktop too). checkSupport() says
// which step is missing. Callbacks are read through refs, so passing new
// functions on every render is fine.

export const FLAG_URL = 'chrome://flags/#enable-experimental-web-platform-features'
const STALL_MS = 5000
const LAST_ID_KEY = 'tagScope.lastDeviceId'

// Ordered: the first issue is the one to fix first.
export function checkSupport() {
  const issues = []
  if (typeof window === 'undefined') return { ok: false, issues: [{ code: 'no_window', text: 'No browser window.' }] }
  if (!window.isSecureContext) issues.push({ code: 'insecure', text: 'This page has to be opened over https.' })
  const bt = typeof navigator !== 'undefined' ? navigator.bluetooth : undefined
  if (!bt) {
    issues.push({ code: 'no_bluetooth', text: 'This browser has no Web Bluetooth. Use Chrome on Android.' })
  } else if (typeof window.BluetoothDevice === 'undefined' || !('watchAdvertisements' in window.BluetoothDevice.prototype)) {
    issues.push({ code: 'no_watch', text: 'Chrome needs one setting switched on before it can listen to the tag.' })
  }
  return {
    ok: issues.length === 0,
    issues,
    canReconnect: !!bt?.getDevices,
    canScan: !!bt?.requestLEScan,
  }
}

function eventTime(e) {
  // Chrome's event timeStamp is on the performance.now() clock; fall back if
  // it is missing or looks like it is on another clock.
  const now = performance.now()
  const ts = e?.timeStamp
  return Number.isFinite(ts) && ts > 0 && Math.abs(now - ts) < 60000 ? ts : now
}

export function useE8sAdvertisements({ onPacket } = {}) {
  const [support] = useState(checkSupport)
  const [state, setState] = useState(() => (support.ok ? 'IDLE' : 'UNSUPPORTED'))
  const [error, setError] = useState(null)
  const [device, setDevice] = useState(null)        // { id, name }
  const [mode, setMode] = useState(null)            // 'watch' | 'scan'
  const [wakeLockOn, setWakeLockOn] = useState(false)

  const onPacketRef = useRef(onPacket)
  const deviceRef = useRef(null)
  const abortRef = useRef(null)
  const scanRef = useRef(null)
  const stateRef = useRef(state)
  const lastPacketRef = useRef(0)
  const startedAtRef = useRef(0)

  useEffect(() => { onPacketRef.current = onPacket })
  const setS = useCallback((s) => { stateRef.current = s; setState(s) }, [])

  const emit = useCallback((e, dv) => {
    const t = eventTime(e)
    let decoded
    let summary = ''
    try { summary = summarize(e) } catch { /* diagnostic only */ }
    if (dv) decoded = decodeE8sFrame(dv)
    else decoded = { type: describeOther(e), hex: summary, battery: null, x: null, y: null, z: null, key: null }
    lastPacketRef.current = performance.now()
    if (stateRef.current === 'STALLED') setS('LISTENING')
    try {
      onPacketRef.current?.({ t, wallMs: performance.timeOrigin + t, rssi: Number.isFinite(e?.rssi) ? e.rssi : null, decoded, summary })
    } catch (err) { console.error('E8S packet consumer:', err) }
  }, [setS])

  const onDeviceAd = useCallback((e) => { emit(e, e?.serviceData?.get?.(FFE1)) }, [emit])

  // Scan mode hears every device; keep only Minew FFE1 frames (byte 0 0xA1).
  const onScanAd = useCallback((e) => {
    const dv = e?.serviceData?.get?.(FFE1)
    if (!dv || !dv.byteLength || dv.getUint8(0) !== 0xA1) return
    emit(e, dv)
  }, [emit])

  const stopAll = useCallback(() => {
    try { abortRef.current?.abort() } catch { /* already stopped */ }
    abortRef.current = null
    const d = deviceRef.current
    if (d) d.removeEventListener('advertisementreceived', onDeviceAd)
    if (scanRef.current) {
      try { scanRef.current.stop() } catch { /* already stopped */ }
      scanRef.current = null
      navigator.bluetooth?.removeEventListener?.('advertisementreceived', onScanAd)
    }
  }, [onDeviceAd, onScanAd])

  const watch = useCallback(async (d) => {
    stopAll()
    deviceRef.current = d
    setDevice({ id: d.id, name: d.name || null })
    try { localStorage.setItem(LAST_ID_KEY, d.id) } catch { /* private mode */ }
    d.addEventListener('advertisementreceived', onDeviceAd)
    const ac = new AbortController()
    abortRef.current = ac
    await d.watchAdvertisements({ signal: ac.signal })
    startedAtRef.current = performance.now()
    lastPacketRef.current = 0
    setMode('watch')
    setS('LISTENING')
  }, [stopAll, onDeviceAd, setS])

  const fail = useCallback((err) => {
    if (err?.name === 'NotFoundError') { setS(deviceRef.current && abortRef.current ? 'LISTENING' : 'IDLE'); return }
    console.error('E8S:', err)
    setError(err?.message || String(err))
    setS('ERROR')
  }, [setS])

  const connect = useCallback(async ({ showAll = false } = {}) => {
    if (!support.ok) return
    setError(null)
    const common = { optionalServices: [FFE1, FEAA], optionalManufacturerData: [0x004C, 0x0639] }
    const opts = showAll
      ? { acceptAllDevices: true, ...common }
      : { filters: [{ services: [FFE1] }, { namePrefix: 'PLUS' }, { namePrefix: 'E8' }], ...common }
    const before = stateRef.current
    setS('PICKING')
    try {
      const d = await navigator.bluetooth.requestDevice(opts)
      await watch(d)
    } catch (err) {
      if (err?.name === 'NotFoundError') { setS(before === 'PICKING' ? 'IDLE' : (abortRef.current ? before : 'IDLE')); return }
      fail(err)
    }
  }, [support.ok, watch, fail, setS])

  // The last tag this phone listened to, without the picker (needs Chrome's
  // getDevices(), which may itself still be behind a flag).
  const reconnectLast = useCallback(async () => {
    setError(null)
    try {
      const list = await navigator.bluetooth.getDevices()
      let id = null
      try { id = localStorage.getItem(LAST_ID_KEY) } catch { /* private mode */ }
      const d = list.find(x => x.id === id) || (list.length === 1 ? list[0] : null)
      if (!d) { setError('No remembered tag. Use Find tag.'); return }
      await watch(d)
    } catch (err) { fail(err) }
  }, [watch, fail])

  const restart = useCallback(async () => {
    const d = deviceRef.current
    if (mode === 'scan' || !d) return
    try { await watch(d) } catch (err) { fail(err) }
  }, [mode, watch, fail])

  // Experimental: requestLEScan hears every advertisement in range, not just
  // the picked device's. Only Chrome with the experimental flag has it, and
  // only some builds. It can be cut without touching the rest of the page.
  const startScan = useCallback(async () => {
    setError(null)
    stopAll()
    try {
      navigator.bluetooth.addEventListener('advertisementreceived', onScanAd)
      scanRef.current = await navigator.bluetooth.requestLEScan({ acceptAllAdvertisements: true, keepRepeatedDevices: true })
      deviceRef.current = null
      setDevice({ id: 'scan (any Minew tag in range)', name: null })
      startedAtRef.current = performance.now()
      lastPacketRef.current = 0
      setMode('scan')
      setS('LISTENING')
    } catch (err) {
      navigator.bluetooth?.removeEventListener?.('advertisementreceived', onScanAd)
      scanRef.current = null
      fail(err)
    }
  }, [stopAll, onScanAd, fail, setS])

  const stop = useCallback(() => {
    stopAll()
    setMode(null)
    setS(support.ok ? 'IDLE' : 'UNSUPPORTED')
  }, [stopAll, setS, support.ok])

  // Stall check: 5 s of silence while listening.
  useEffect(() => {
    const id = setInterval(() => {
      const s = stateRef.current
      if (s !== 'LISTENING') return
      const since = lastPacketRef.current || startedAtRef.current
      if (since && performance.now() - since > STALL_MS) setS('STALLED')
    }, 1000)
    return () => clearInterval(id)
  }, [setS])

  // Coming back to the page: Android may have stopped the watch while the
  // screen was off. Restart it once per return.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== 'visible') return
      const s = stateRef.current
      if ((s === 'LISTENING' || s === 'STALLED') && deviceRef.current && abortRef.current) {
        watch(deviceRef.current).catch(fail)
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [watch, fail])

  // Keep the screen awake while listening (the ClassScreen pattern).
  const listening = state === 'LISTENING' || state === 'STALLED'
  useEffect(() => {
    if (!listening) return
    let lock = null, cancelled = false
    async function acquire() {
      try {
        lock = await navigator.wakeLock?.request('screen')
        if (cancelled) { lock?.release?.().catch(() => {}); return }
        setWakeLockOn(!!lock)
        lock?.addEventListener?.('release', () => { if (!cancelled) setWakeLockOn(false) })
      } catch { setWakeLockOn(false) }
    }
    acquire()
    const onVisible = () => { if (document.visibilityState === 'visible') acquire() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      lock?.release?.().catch(() => {})
      setWakeLockOn(false)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [listening])

  useEffect(() => () => stopAll(), [stopAll])

  return {
    state, error, device, mode, support, wakeLockOn,
    connect, reconnectLast, restart, startScan, stop,
  }
}
