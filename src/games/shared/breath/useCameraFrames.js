import { useCallback, useEffect, useRef, useState } from 'react'
import { planeToGray, toGray, workingSize } from './cameraBreath.js'

// ── useCameraFrames ─────────────────────────────────────────────────────────
//
// Opens a camera and hands small grey frames to onFrame(t, gray, w, h). The
// picture is drawn to one canvas, read, and overwritten by the next frame:
// nothing is kept, recorded or sent.
//
//   const videoRef = useRef(null)
//   const cam = useCameraFrames({ onFrame, videoRef })
//   <video ref={videoRef} playsInline muted />
//   cam.start({ facing: 'user' }); cam.stop()
//   cam.state: 'IDLE' | 'STARTING' | 'ON' | 'ERROR'
//   cam.info():  { width, height, w, h, frameRate, delayMs, costMs, clock }
//
// t is on the performance.now() clock, like the tag's packets. Chrome reports
// when a local camera captured each frame (captureTime); without it, t is when
// the frame arrived, which is later by the camera's own delay. Android camera
// clocks have not always matched Chrome's, so the choice is made once per
// stream, from its first frames, and never mixes the two.
//
// 4:3 is asked for because it uses the whole sensor. A 16:9 picture from a phone
// held upright is about a quarter narrower and cuts off the shoulders.

// A phone is asked for the working size itself, and its brightness bytes are copied
// as they are. On a Pixel 6 (2026-12-28) having Chrome shrink a 960 x 1280 picture
// and read it back took 70 ms, and this takes 3, with the same grey values.
const ON_PHONE = typeof navigator !== 'undefined' && /Android|iPhone|iPad/i.test(navigator.userAgent)
const ASK = ON_PHONE ? { w: 640, h: 480 } : { w: 1280, h: 960 }
const PLANAR = /^(I420|I422|I444)A?$|^NV12$/       // formats whose first plane is 8-bit brightness

const MIN_FRAME_MS = 28          // about 30 frames/s at most
const CLOCK_FRAMES = 12          // frames used to choose the clock
const SLOW_MS = 20               // work per frame above which the picture is made smaller
const SMALL_SIDE_PX = 480
const RETRY_MS = [500, 30000]    // after a frame that could not be copied: first wait, doubling up to the second
const STUCK_MS = 2500            // no frames for this long after coming back = reopen

const ERROR_TEXT = {
  NotAllowedError: 'Camera access was refused. Allow it in the browser’s site settings, then try again.',
  NotFoundError: 'No camera was found.',
  NotReadableError: 'The camera is in use by another app. Close that app and try again.',
}

// The frame on show, copied without a canvas. → { bytes, why }; why = null, or what
// about it cannot be read directly, and the canvas has to do it.
async function copyFrame(video, w, h, bytes, out) {
  const f = new VideoFrame(video)
  try {
    const full = f.colorSpace?.fullRange
    const r = f.visibleRect
    const why = !PLANAR.test(f.format ?? '') ? `format ${f.format}` : full == null ? 'range not given' : f.rotation || f.flip ? `turned ${f.rotation} ${!!f.flip}` : r?.width !== w || r?.height !== h ? `size ${r?.width} x ${r?.height}` : null
    if (why) return { bytes, why }
    const need = f.allocationSize()
    if (!bytes || bytes.length < need) bytes = new Uint8Array(need)
    const [plane] = await f.copyTo(bytes)
    planeToGray(bytes, plane, w, h, out, full)
    return { bytes, why: null }
  } finally { f.close() }
}

export function useCameraFrames({ onFrame, videoRef }) {
  const [state, setState] = useState('IDLE')
  const [error, setError] = useState(null)
  const [size, setSize] = useState(null)              // { width, height } of the video
  const streamRef = useRef(null)
  const onFrameRef = useRef(onFrame)
  const loopRef = useRef({ handle: 0, alive: false })
  const infoRef = useRef({ delays: [], clock: null, w: 0, h: 0, cost: 0, lastAt: 0 })
  const facingRef = useRef('user')
  useEffect(() => { onFrameRef.current = onFrame })

  const stop = useCallback(() => {
    loopRef.current.alive = false
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setSize(null)
    setState('IDLE')
  }, [videoRef])

  const start = useCallback(async ({ facing = 'user' } = {}) => {
    loopRef.current.alive = false
    streamRef.current?.getTracks().forEach(t => t.stop())
    facingRef.current = facing
    setError(null); setState('STARTING')
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot open a camera here. Use Chrome over https.')
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: facing, width: { ideal: ASK.w }, height: { ideal: ASK.h }, frameRate: { ideal: 30 } },
      })
      const video = videoRef.current
      if (!video) { stream.getTracks().forEach(t => t.stop()); return }
      streamRef.current = stream
      video.srcObject = stream
      await video.play()

      const canvas = document.createElement('canvas')
      let ctx = null, gray = null, vw = 0, vh = 0, lastT = 0, cost = 0, clock = null, tried = 0, good = 0, first = [], small = false
      let bytes = null, direct = false, can = false, busy = false, retryAt = 0, wait = RETRY_MS[0]
      const loop = { alive: true }
      loopRef.current = loop
      infoRef.current = { delays: [], clock: null, w: 0, h: 0, cost: 0, lastAt: performance.now(), misses: [], missed: 0 }

      const handle = async (now, meta) => {
        if (!loop.alive) return
        next()
        if (busy || !video.videoWidth) return
        const cap = meta?.captureTime
        const has = Number.isFinite(cap) && now - cap > -5 && now - cap < 1000
        if (!clock) {                                    // settle on a clock before measuring anything
          if (has) good++
          if (++tried < CLOCK_FRAMES) return
          clock = good >= CLOCK_FRAMES - 2 ? 'capture' : 'arrival'
        }
        if (clock === 'capture' && !has) return
        const t = clock === 'capture' ? cap : now
        // keep up on a slow phone: leave at least as long idle as was spent working
        if (t - lastT < Math.max(MIN_FRAME_MS, 2 * cost) - 4) return
        lastT = t
        const began = performance.now()
        if (video.videoWidth !== vw || video.videoHeight !== vh) {
          vw = video.videoWidth; vh = video.videoHeight
          const s = workingSize(vw, vh, small ? { longSide: SMALL_SIDE_PX } : undefined)
          canvas.width = s.w; canvas.height = s.h
          ctx = canvas.getContext('2d', { willReadFrequently: true })
          ctx.imageSmoothingQuality = 'medium'
          gray = new Float32Array(s.w * s.h)
          can = s.w === vw && s.h === vh && typeof VideoFrame !== 'undefined'
          retryAt = 0; wait = RETRY_MS[0]
          Object.assign(infoRef.current, { w: s.w, h: s.h })
          setSize({ width: vw, height: vh })
        }
        // One frame that cannot be copied is drawn instead, and copying is tried again
        // later: giving up for good left a Pixel 6 at 13 frames/s (2026-12-29).
        direct = false
        if (can && began >= retryAt) {
          let why
          busy = true
          try { ({ bytes, why } = await copyFrame(video, vw, vh, bytes, gray)) } catch (err) { why = `${err?.name}: ${err?.message}`.slice(0, 120) }
          busy = false
          if (!loop.alive) return
          direct = !why
          if (direct) wait = RETRY_MS[0]
          else {
            const I = infoRef.current
            I.missed++
            if (I.misses.length < 20) I.misses.push({ t: Math.round(t), why })
            retryAt = began + wait; wait = Math.min(RETRY_MS[1], 2 * wait)
          }
        }
        if (!direct) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
          toGray(ctx.getImageData(0, 0, canvas.width, canvas.height).data, gray)
        }
        const I = infoRef.current
        I.clock = clock; I.lastAt = began; I.direct = direct
        if (has) { I.delays.push(performance.now() - cap); if (I.delays.length > 100) I.delays.shift() }
        try { onFrameRef.current?.(t, gray, canvas.width, canvas.height) } catch (err) { console.error('Camera frame consumer:', err) }
        cost = 0.9 * cost + 0.1 * (performance.now() - began)
        I.cost = cost
        // One look, early on: if this phone cannot keep up, work on a smaller picture.
        if (first.length < 45) {
          first.push(performance.now() - began)
          if (first.length === 45 && first.slice(15).sort((a, b) => a - b)[15] > SLOW_MS) { small = true; vw = 0; cost = 0 }
        }
      }
      const next = () => {
        if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(handle)
        else requestAnimationFrame((now) => handle(now, null))
      }
      next()
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (!loop.alive) return
        loop.alive = false
        setError('The camera stopped. Start it again.'); setState('ERROR')
      })
      setState('ON')
    } catch (err) {
      console.error('Camera:', err)
      setError(ERROR_TEXT[err?.name] || err?.message || String(err))
      setState('ERROR')
    }
  }, [videoRef])

  const info = useCallback(() => {
    const s = streamRef.current?.getVideoTracks()[0]?.getSettings?.() || {}
    const { delays, clock, w, h, cost, direct, misses, missed } = infoRef.current
    const d = delays.slice().sort((a, b) => a - b)
    return {
      width: videoRef.current?.videoWidth || null, height: videoRef.current?.videoHeight || null, w, h,
      frameRate: s.frameRate ?? null, facingMode: s.facingMode ?? null,
      clock, delayMs: d.length ? Math.round(d[Math.floor(d.length / 2)]) : null, costMs: Math.round(cost * 10) / 10,
      direct: !!direct,                                     // copied without a canvas
      missed: missed ?? 0, misses: misses ?? [],            // frames that could not be, and why (the first 20)
    }
  }, [videoRef])

  // Android stops the camera while the page is hidden, and does not always bring
  // it back. If frames have not returned soon after the page has, open it again.
  useEffect(() => {
    if (state !== 'ON') return
    let id = 0
    const back = () => {
      clearTimeout(id)
      if (document.visibilityState !== 'visible') return
      videoRef.current?.play?.().catch(() => {})
      const since = performance.now()
      id = setTimeout(() => { if (infoRef.current.lastAt < since) start({ facing: facingRef.current }) }, STUCK_MS)
    }
    document.addEventListener('visibilitychange', back)
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', back) }
  }, [state, start, videoRef])

  useEffect(() => () => {
    loopRef.current.alive = false
    streamRef.current?.getTracks().forEach(t => t.stop())
  }, [])

  return { state, error, size, start, stop, info }
}
