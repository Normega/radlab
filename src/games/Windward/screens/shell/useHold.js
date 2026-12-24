import { useMemo, useRef, useLayoutEffect } from 'react'

export const HOLD_MS = 320          // a second tap, or a finger still landing, answers nothing (X2)

// What is new on the screen takes no press for a moment. Spread the props on the box around
// it; `key` changes when what is in the box does. The ways out are never held.
export function useHold(key) {
  const since = useRef(0)
  useLayoutEffect(() => { since.current = performance.now() }, [key])
  return useMemo(() => {
    const hold = (e) => {
      if (performance.now() - since.current >= HOLD_MS || e.target.closest?.('[data-exit], [data-stop], dialog')) return
      e.stopPropagation()
      if (e.cancelable) e.preventDefault()
    }
    return { onClickCapture: hold, onPointerDownCapture: hold, onChangeCapture: hold }
  }, [])
}
