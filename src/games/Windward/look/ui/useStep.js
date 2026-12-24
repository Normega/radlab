import { useEffect, useState } from 'react'

// Everything but the kite moves in small steps, about twelve a second.
export const STEP_MS = 1000 / 12
export const stepOf = (ms, fps = 12) => Math.floor(ms / (1000 / fps))

export const prefersStill = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// A counter that goes up by one each step while `running`. It holds still under reduced motion.
export function useStep(running = true, fps = 12) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!running || prefersStill()) return undefined
    const id = setInterval(() => setN((v) => v + 1), 1000 / fps)
    return () => clearInterval(id)
  }, [running, fps])
  return n
}
