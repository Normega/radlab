import { createContext, useContext, useEffect, useRef } from 'react'

export const GameContext = createContext(null)
export const useGame = () => useContext(GameContext)

// Put this ref on a screen's heading (with tabIndex -1). Focus goes there when the screen
// arrives, so the keyboard and a screen reader start in the right place.
export function useArrive() {
  const ref = useRef(null)
  useEffect(() => { ref.current?.focus({ preventScroll: true }) }, [])
  return ref
}
