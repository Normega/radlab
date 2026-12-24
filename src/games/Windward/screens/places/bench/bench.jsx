// The places in any state, for looking at and for shots.mjs. Development only: no route
// leads here.  /src/games/Windward/screens/places/bench/index.html?book=picked&at=chart?cell=own
//   book   a name in books.js     at   the place, as in the game's own address
//   store  'blocked' or 'full': saving fails
/* eslint-disable react-refresh/only-export-components */

import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { createStore, deviceAdapter, newId } from '../../../store'
import { wrap } from '../../../store/record.js'
import GameProvider from '../../shell/GameProvider'
import Screen from '../../shell/Screen'
import SaveNote from '../../shell/SaveNote'
import { createClock } from '../../shell/clock'
import { useGame } from '../../shell/useGame'
import '../../shell/shell.css'
import { BOOKS } from './books'

const q = new URLSearchParams(window.location.search)
const name = q.get('book') ?? 'firstDay'
const made = (BOOKS[name] ?? BOOKS.firstDay)()
const fails = q.get('store')

// The game's own adapter, over a storage that lives in this page only.
function shelf(facts) {
  const held = new Map(facts.map((f, i) => [`windward/bench/f/${f.id}`, wrap(f, 'bench', i + 1)]))
  const no = () => { throw Object.assign(new Error(fails), fails === 'full' ? { name: 'QuotaExceededError' } : {}) }
  const list = [...held.keys()]                        // so that key(i) is quick, as a browser's is
  const place = new Map(list.map((k, i) => [k, i]))
  const storage = {
    get length() { return list.length }, key: (i) => list[i] ?? null, getItem: (k) => held.get(k) ?? null,
    setItem: (k, v) => { if (fails) no(); if (!held.has(k)) { place.set(k, list.length); list.push(k) } held.set(k, String(v)) },
    removeItem: (k) => { if (!held.delete(k)) return; const i = place.get(k), last = list.pop(); place.delete(k); if (last !== k) { list[i] = last; place.set(last, i) } },
  }
  return deviceAdapter({ storage, win: null, newId, scope: 'bench' })
}
const clock = createClock()
clock.shift(made.now - Date.now())
// Ids of its own for each career, so that one can be put into another.
const facts = made.facts.map((f) => ({ ...f, id: `${name}-${f.id}`, ...(f.round && { round: `${name}-${f.round}` }) }))
const store = createStore({ adapter: shelf(facts), clock: clock.wall, makeId: newId })

function Tell() {
  const game = useGame()
  useEffect(() => { window.__places = { game } })                // for keys.mjs
  return <output hidden id="bench">{JSON.stringify({ view: game.view, step: game.step?.type, key: game.step?.key, facts: store.facts().length })}</output>
}
createRoot(document.getElementById('root')).render(
  <MemoryRouter initialEntries={[`/windward/${q.get('at') ?? ''}`]}>
    <GameProvider dev={{ store, clock }}><Screen /><SaveNote /><Tell /></GameProvider>
  </MemoryRouter>,
)
