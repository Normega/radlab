import { Suspense, lazy, useState } from 'react'
import GameProvider from './shell/GameProvider'
import Screen from './shell/Screen'
import SaveNote from './shell/SaveNote'
import './shell/shell.css'

const DevGame = lazy(() => import('./shell/dev/DevGame'))

// ?dev in the address opens the developer drawer, on a store of its own.
export default function Game() {
  const [dev] = useState(() => new URLSearchParams(window.location.search).has('dev'))
  if (dev) return <Suspense fallback={null}><DevGame /></Suspense>
  return <GameProvider><SaveNote /><Screen /></GameProvider>
}
