import { useEffect, useState, useSyncExternalStore } from 'react'

// Everything but the kite moves in small steps, about twelve a second.
export const STEP_MS = 1000 / 12
export const stepOf = (ms, fps = 12) => Math.floor(ms / (1000 / fps))

// Less motion. A page that has a setting of its own puts data-still on <html>, for the setting
// or for the phone's wish; on a page without one, the phone's own wish counts. Anything here
// or in play/ that moves by script asks one of these two, and nothing else.
//   prefersStill()   now, for a frame or an event
//   useStill()       in a component: it draws again when the answer changes
const wish = () => (typeof window === 'undefined' ? null : window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null)
export const phoneStill = () => !!wish()?.matches
export const prefersStill = () => typeof document !== 'undefined' && (document.documentElement.hasAttribute('data-still') || phoneStill())

export function watchPhone(fn) {
  const phone = wish()
  phone?.addEventListener('change', fn)
  return () => phone?.removeEventListener('change', fn)
}
function watch(fn) {
  const off = watchPhone(fn)
  const page = new MutationObserver(fn)
  page.observe(document.documentElement, { attributes: true, attributeFilter: ['data-still'] })
  return () => { off(); page.disconnect() }
}
export const useStill = () => useSyncExternalStore(watch, prefersStill, () => false)

// A counter that goes up by one each step while `running`. It holds still under reduced motion.
export function useStep(running = true, fps = 12) {
  const [n, setN] = useState(0)
  const still = useStill()
  useEffect(() => {
    if (!running || still) return undefined
    const id = setInterval(() => setN((v) => v + 1), 1000 / fps)
    return () => clearInterval(id)
  }, [running, still, fps])
  return n
}
