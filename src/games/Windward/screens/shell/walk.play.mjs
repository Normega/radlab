// Walks the first session and jumps to every state in the drawer, on whatever screens
// exist. Fast: rounds are flown by the breather.
//   node src/games/Windward/screens/shell/walk.play.mjs http://localhost:5409 <folder for shots>
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import process from 'node:process'
import { launch, open, sleep } from './browser.mjs'
import { STATES } from './dev/states.js'

const [, , BASE = 'http://localhost:5409', SHOTS = '.', SIZE = 'phone', ONLY] = process.argv
mkdirSync(SHOTS, { recursive: true })
const browser = await launch()
try {
  const ui = await open(browser, BASE, '/windward?dev', SIZE)
  for (const { id } of STATES.filter((s) => !ONLY || ONLY.split(',').includes(s.id))) {
    await ui.jump(id)
    const at = () => ui.dev((ww) => `${ww.game.view} ${ww.game.view === 'play' ? ww.game.step?.type ?? '-' : ''}`)
    let where = await at()
    if (where.startsWith('home')) { await ui.shot(`${SHOTS}/${SIZE}-${id}-home`); await ui.dev((ww) => ww.game.fly()); await sleep(500); where = await at() }
    await ui.shot(`${SHOTS}/${SIZE}-${id}`)
    const faults = await ui.faults()
    console.log(id.padEnd(12), where, faults.length ? `\n    ${faults.join('\n    ')}` : '')
  }
  assert.deepEqual(ui.errors, [])
  assert.deepEqual(ui.away, [])
} finally { await browser.close() }
