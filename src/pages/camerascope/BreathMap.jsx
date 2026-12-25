import { useEffect, useRef } from 'react'

// The breath map: which parts of the picture are breathing, drawn over the
// camera view. The glow is each tile's weight in the breathing trace and fills
// as the lungs do. The dots are the tiles' own measured movement, drawn many
// times larger than life, so a 2 px rise can be seen.
//
//   procRef, liveRef   the camera processor and the live breath detector
//   aspect             width / height of the camera picture, drawn as "cover"
//   focusY             which part to keep when the picture is cropped (0 top, 1 bottom)

const LAYER = { position: 'absolute', inset: 0, width: '100%', height: '100%', mixBlendMode: 'screen' }
const DRAW_MS = 30
const DOT_TRAVEL = 0.35          // a normal breath moves a dot this share of a tile

export default function BreathMap({ procRef, liveRef, aspect, mirror, focusY = 0.5 }) {
  const ref = useRef(null)
  useEffect(() => {
    let raf = 0, slow = null, tiny = null, colour = null
    let drawn = 0
    const draw = (at) => {
      raf = requestAnimationFrame(draw)
      if (at - drawn < DRAW_MS) return                       // 30 a second is plenty, and keeps the phone cool
      drawn = at
      const cv = ref.current, p = procRef.current, live = liveRef.current
      if (!cv || !p) return
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr) }
      const ctx = cv.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      const { cols, rows, n, last } = p.tracker, w = p.weights.w
      if (!p.weights.used) { slow = null; return }
      if (!colour) {
        const cs = getComputedStyle(cv)
        colour = { pink: channels(cs.getPropertyValue('--pk')), white: cs.getPropertyValue('--bgc').trim() }
      }
      if (!tiny || tiny.width !== cols + 2 || tiny.height !== rows + 2) {
        tiny = document.createElement('canvas'); tiny.width = cols + 2; tiny.height = rows + 2; slow = null
      }
      // where the picture sits when it covers the box
      const vw = Math.max(W, H * aspect), vh = vw / aspect, x0 = (W - vw) / 2, y0 = (H - vh) * focusY
      const cw = vw / cols, ch = vh / rows
      let top = 0
      for (let k = 0; k < n; k++) top = Math.max(top, w[k])
      const known = live && live.state !== 'unknown' && live.state !== 'learning'
      const level = known ? live.level : 0.3

      // glow: one pixel per tile, enlarged smoothly
      const t = tiny.getContext('2d'), img = t.createImageData(cols + 2, rows + 2)
      for (let k = 0; k < n; k++) {
        const q = 4 * (((k / cols | 0) + 1) * (cols + 2) + k % cols + 1)
        img.data[q] = colour.pink[0]; img.data[q + 1] = colour.pink[1]; img.data[q + 2] = colour.pink[2]
        img.data[q + 3] = 255 * Math.sqrt(w[k] / top) * (0.2 + 0.8 * level) * (last.ok[k] ? 1 : 0.3)
      }
      t.putImageData(img, 0, 0)
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(tiny, x0 - cw, y0 - ch, vw + 2 * cw, vh + 2 * ch)

      if (!slow) slow = Float32Array.from(last.up)
      const size = live?.depth > 0 ? live.depth : 3, travel = DOT_TRAVEL * ch / size
      ctx.fillStyle = colour.white
      for (let k = 0; k < n; k++) {
        slow[k] += 0.004 * (last.up[k] - slow[k])
        if (w[k] < 0.12 * top || !last.ok[k]) continue
        const dy = Math.max(-0.8 * ch, Math.min(0.8 * ch, (last.up[k] - slow[k]) * travel))
        const x = x0 + (k % cols + 0.5) * cw, y = y0 + ((k / cols | 0) + 0.5) * ch
        ctx.globalAlpha = 0.35
        ctx.fillRect(x - 0.5, Math.min(y, y - dy), 1, Math.abs(dy))
        ctx.globalAlpha = 0.95
        ctx.beginPath(); ctx.arc(x, y - dy, 2 + 2 * w[k] / top, 0, 2 * Math.PI); ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [procRef, liveRef, aspect, focusY])
  return <canvas ref={ref} style={{ ...LAYER, transform: mirror ? 'scaleX(-1)' : 'none' }} aria-hidden="true" />
}

function channels(hex) {
  const v = parseInt(hex.trim().slice(1), 16)
  return [v >> 16 & 255, v >> 8 & 255, v & 255]
}
