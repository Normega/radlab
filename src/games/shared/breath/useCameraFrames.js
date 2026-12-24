import { useCallback, useEffect, useRef, useState } from 'react'
import { toGray, workingSize } from './cameraBreath.js'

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
//   cam.info():  { width, height, w, h, frameRate, delayMs, clock }
//
// t is on the performance.now() clock, like the tag's packets. Chrome reports
// when a local camera captured each frame (captureTime); without it, t is when
// the frame arrived, which is later by the camera's own delay.

const MIN_FRAME_MS = 28          // about 30 frames/s at most

const ERROR_TEXT = {
  NotAllowedError: 'Camera access was refused. Allow it in the browser’s site settings, then try again.',
  NotFoundError: 'No camera was found.',
  NotReadableError: 'The camera is in use by another app. Close that app and try again.',
}

export function useCameraFrames({ onFrame, videoRef }) {
  const [state, setState] = useState('IDLE')
  const [error, setError] = useState(null)
  const [size, setSize] = useState(null)              // { width, height } of the video
  const streamRef = useRef(null)
  const onFrameRef = useRef(onFrame)
  const loopRef = useRef({ handle: 0, alive: false })
  const infoRef = useRef({ delays: [], clock: null, w: 0, h: 0 })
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
    setError(null); setState('STARTING')
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot open a camera here. Use Chrome over https.')
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
      })
      const video = videoRef.current
      if (!video) { stream.getTracks().forEach(t => t.stop()); return }
      streamRef.current = stream
      video.srcObject = stream
      await video.play()

      const canvas = document.createElement('canvas')
      let ctx = null, gray = null, vw = 0, vh = 0, lastT = 0, cost = 0
      const loop = { alive: true }
      loopRef.current = loop
      infoRef.current = { delays: [], clock: null, w: 0, h: 0 }

      const handle = (now, meta) => {
        if (!loop.alive) return
        next()
        if (!video.videoWidth) return
        const cap = meta?.captureTime
        const has = Number.isFinite(cap) && now - cap >= 0 && now - cap < 2000
        const t = has ? cap : now
        // keep up on a slow phone: leave at least as long idle as was spent working
        if (t - lastT < Math.max(MIN_FRAME_MS, 2 * cost) - 4) return
        lastT = t
        const began = performance.now()
        if (video.videoWidth !== vw || video.videoHeight !== vh) {
          vw = video.videoWidth; vh = video.videoHeight
          const s = workingSize(vw, vh)
          canvas.width = s.w; canvas.height = s.h
          ctx = canvas.getContext('2d', { willReadFrequently: true })
          ctx.imageSmoothingQuality = 'medium'
          gray = new Float32Array(s.w * s.h)
          Object.assign(infoRef.current, { w: s.w, h: s.h })
          setSize({ width: vw, height: vh })
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        toGray(ctx.getImageData(0, 0, canvas.width, canvas.height).data, gray)
        const I = infoRef.current
        I.clock = has ? 'capture' : 'arrival'
        if (has) { I.delays.push(performance.now() - cap); if (I.delays.length > 100) I.delays.shift() }
        try { onFrameRef.current?.(t, gray, canvas.width, canvas.height) } catch (err) { console.error('Camera frame consumer:', err) }
        cost = 0.9 * cost + 0.1 * (performance.now() - began)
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
    const { delays, clock, w, h } = infoRef.current
    const d = delays.slice().sort((a, b) => a - b)
    return {
      width: videoRef.current?.videoWidth || null, height: videoRef.current?.videoHeight || null, w, h,
      frameRate: s.frameRate ?? null, facingMode: s.facingMode ?? null,
      clock, delayMs: d.length ? Math.round(d[Math.floor(d.length / 2)]) : null,
    }
  }, [videoRef])

  useEffect(() => () => {
    loopRef.current.alive = false
    streamRef.current?.getTracks().forEach(t => t.stop())
  }, [])

  return { state, error, size, start, stop, info }
}
