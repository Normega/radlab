// Which component draws which step and view. Each lives in its own file and loads when it
// is first needed. A file that does not exist yet shows a stub, so the game can always be
// walked. To add a screen, add the file; nobody edits this list to do it.

import { lazy } from 'react'
import Stub from './Stub'

const files = import.meta.glob(['../scenes/*.jsx', '../places/*.jsx', '../round/*.jsx'])

// step.type -> file
export const STEPS = {
  welcome: 'scenes/Welcome',
  meeting: 'scenes/Meeting',
  closing: 'scenes/Closing',
  levelOpen: 'scenes/LevelOpen',
  levelClose: 'scenes/LevelClose',
  offer: 'scenes/Offer',
  nineOffer: 'scenes/NineOffer',
  picks: 'scenes/Picks',
  ending: 'scenes/Ending',
  relayed: 'scenes/Relayed',
  round: 'round/Round',
  resume: 'round/Round',
  lastKite: 'round/Round',
  question: 'round/Question',
  cap: 'scenes/Cap',
  free: 'round/Free',
}
// A view's file is its name with a capital, in places/: view 'log' is places/Log.jsx.
export const VIEWS = ['home', 'levels', 'list', 'chart', 'board', 'line', 'profile', 'settings', 'log', 'keep']
// These open at any time. The rest wait for the meeting.
export const ALWAYS = ['profile', 'settings', 'keep']

const made = new Map()
function screen(file) {
  if (!made.has(file)) {
    const load = files[`../${file}.jsx`]
    made.set(file, load ? lazy(load) : Stub)
  }
  return made.get(file)
}
export const stepScreen = (type) => screen(STEPS[type] ?? `scenes/${type}`)
export const viewScreen = (view) => screen(`places/${view[0].toUpperCase()}${view.slice(1)}`)
export const isView = (view) => !!view && (VIEWS.includes(view) || !!files[`../places/${view[0].toUpperCase()}${view.slice(1)}.jsx`])
// Fetch a screen before it is needed.
export const warm = (type) => files[`../${STEPS[type]}.jsx`]?.().catch(() => {})
