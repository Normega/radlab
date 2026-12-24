// What every control shares about living on a phone: keys, a page that is hidden, a
// host that stops play, and the phone's own ideas about touches.

import { useCallback, useEffect, useRef, useState } from 'react'
import { createFingers, timeOf } from './fingers'

const HABITS = ['contextmenu', 'selectstart', 'gesturestart', 'dblclick', 'touchstart', 'touchmove']

// No menus, selection, zoom or scroll from inside this element.
export function useQuietGlass() {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    const no = (e) => { if (e.cancelable) e.preventDefault() }
    HABITS.forEach((type) => el.addEventListener(type, no, { passive: false }))
    return () => HABITS.forEach((type) => el.removeEventListener(type, no))
  }, [])
  return ref
}

// Fingers and keys for named pads. keys: { [event.code]: pad }
export function useFingers({ to, round, live, now, onChange, keys }) {
  const [held, setHeld] = useState({})
  const [fingers] = useState(() => createFingers(to, setHeld))
  useEffect(() => {
    fingers.setLive(live)
    if (!live) { fingers.releaseAll(now()); onChange() }
  }, [fingers, live, now, onChange])

  useEffect(() => {
    if (!live) return undefined
    // The kite goes first, so a breath cut short by the page is never read as finished.
    const away = () => { round.letGo('hidden', now()); fingers.releaseAll(now()); onChange() }
    const hidden = () => { if (document.hidden) away() }
    const blur = () => { if (fingers.anyKey()) away() }  // its key-up will never arrive
    const skip = (e) => e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('[data-exit], dialog')
    const down = (e) => {
      const pad = keys[e.code]
      if (!pad || skip(e)) return
      e.preventDefault()
      if (!e.repeat) { fingers.press(pad, `key:${e.code}`, timeOf(e)); onChange() }
    }
    const up = (e) => {
      if (!keys[e.code]) return
      fingers.release(`key:${e.code}`, timeOf(e)); onChange()
      if (!skip(e)) e.preventDefault()
    }
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('blur', blur)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('blur', blur)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [fingers, live, round, now, onChange, keys])

  const padProps = useCallback((pad) => {
    const end = (how) => (e) => { fingers.release(e.pointerId, timeOf(e), how); onChange() }
    return {
      type: 'button',
      'data-pad': pad,
      'aria-pressed': !!held[pad],
      onPointerDown: (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* the press still counts */ }
        fingers.press(pad, e.pointerId, timeOf(e)); onChange()
      },
      // The pointer stays with the pad it landed on, so ask what is under it now.
      onPointerMove: (e) => {
        const under = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-pad]')?.dataset.pad
        if (under) fingers.slide(e.pointerId, under, timeOf(e))
      },
      onPointerUp: end(),
      onPointerCancel: end('cancelled'),
      onLostPointerCapture: end('cancelled'),
    }
  }, [fingers, held, onChange])
  return { held, padProps }
}

// What the pads need to know of the round, looked at each frame and passed on only when
// it changes. look() returns a plain string.
export function useLook(look) {
  const [seen, setSeen] = useState('')
  useEffect(() => {
    let raf = 0
    const frame = () => { setSeen(look()); raf = requestAnimationFrame(frame) }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [look])
  return seen
}
