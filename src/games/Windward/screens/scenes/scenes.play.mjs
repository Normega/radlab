// Walks every scene in playing order in a muted headless Chrome, one picture a beat, and
// reports what is cramped, missing or broken.
//   node src/games/Windward/screens/scenes/scenes.play.mjs http://localhost:5411 <folder> [small|phone|desk] [scene,scene] [keys]
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import process from 'node:process'
import { launch, open, sleep } from '../shell/browser.mjs'

const [, , BASE = 'http://localhost:5411', SHOTS = '.', SIZE = 'phone', ONLY = '', MODE = ''] = process.argv
// a state in the drawer, and whether home comes first
export const WALK = ['new', 'meeting', 'guided', 'lastKite', 'closing', 'offer2', 'level2', 'offer3', 'nineOffer', 'nine', 'picks', 'level3', 'offerHeart', 'heart', 'lastFlight', 'ending', 'after', 'level4', 'offer5', 'level5', 'relayed', 'cap']
const only = ONLY && ONLY !== 'all' ? ONLY.split(',') : null
mkdirSync(SHOTS, { recursive: true })
const browser = await launch()
let failed = false
try {
  const ui = await open(browser, BASE, '/windward?dev', SIZE)
  const known = await import('../shell/dev/states.js').then((m) => m.STATES.map((s) => s.id))
  for (const id of WALK.filter((s) => known.includes(s) && (!only || only.includes(s)))) {
    await ui.jump(id)
    if (await ui.dev((ww) => ww.game.view === 'home')) { await ui.dev((ww) => ww.game.fly()); await sleep(400) }
    for (let n = 1; n <= 14; n++) {
      await sleep(id === 'meeting' && n === 4 ? 4200 : id === 'ending' ? 2600 : 1000)
      const seen = await ui.page.evaluate(() => { const el = document.querySelector('.sc'); return el && { words: el.innerText.replace(/\s+/g, ' '), focus: document.activeElement?.textContent, tall: document.documentElement.scrollHeight - innerHeight } })
      if (!seen) break
      const name = `${SIZE}-${String(WALK.indexOf(id)).padStart(2, '0')}-${id}-${n}`
      await ui.shot(`${SHOTS}/${name}`)
      const faults = await ui.faults()
      failed ||= faults.length > 0
      console.log(name.padEnd(28), seen.words, seen.tall > 0 ? `(scrolls ${seen.tall})` : '', faults.length ? `\n    ${faults.join('\n    ')}` : '')
      if (MODE === 'keys') {
        const there = () => ui.page.evaluate(() => !!document.activeElement?.closest('.sc [data-main], .sc .ww-cell--press'))
        for (let t = 0; t < 12 && !(await there()); t++) await ui.page.keyboard.press('Tab')
        assert.ok(await there(), 'the main button can be reached with Tab')
        await ui.page.keyboard.press('Enter')
      }
      else {
        const button = await ui.page.$('.sc [data-main]') ?? await ui.page.$('.sc .ww-cell--press')
        if (!button) break
        await button.evaluate((b) => b.scrollIntoView({ block: 'nearest' }))
        if (ui.touch) await button.tap(); else await button.click()
      }
    }
  }
  if (ui.errors.length) console.log('ERRORS', ui.errors)
  assert.deepEqual(ui.errors, [])
  assert.deepEqual(ui.away, [])
} finally { await browser.close() }
process.exitCode = failed ? 1 : 0
