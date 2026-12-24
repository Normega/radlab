// A dizzy press at every step of the first session, on the card and in the air, in a muted
// headless Chrome: the day ends there, no scene follows it, and the rest waits for tomorrow.
//   node src/games/Windward/screens/scenes/dizzy.play.mjs http://localhost:5411 <folder> [small|phone|desk] [state,state]
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import process from 'node:process'
import { launch, open, sleep } from '../shell/browser.mjs'

const [, , BASE = 'http://localhost:5411', SHOTS = '.', SIZE = 'phone', ONLY] = process.argv
const HOUR = 3600000
// the state to jump to, where the press comes, and what is owed the next day
const WALK = [
  ['first', 'card', 'F2'], ['first', 'air', /^(F2|meeting)$/], ['first', 'recap', 'meeting'],
  ['even', 'card', 'F4'], ['even', 'air', 'F5'], ['slow', 'card', 'F5'], ['slow', 'air', 'lastKite'],
  ['guided', 'card', 'lastKite'], ['guided', 'air', 'lastKite'], ['lastKite', 'card', 'lastKite'], ['lastKite', 'air', /^(lastKite|closing)$/],
]
mkdirSync(SHOTS, { recursive: true })
const browser = await launch()
const wrong = []
try {
  const ui = await open(browser, BASE, '/windward?dev', SIZE)
  const owed = () => ui.dev((ww) => { const s = ww.game.step; return s?.script ?? s?.type ?? ww.game.view })
  const tap = async (sel) => { const el = (await ui.page.$$(sel)).at(-1); assert.ok(el, `${sel} is there`); await el.evaluate((b) => b.scrollIntoView({ block: 'nearest' })); if (ui.touch) await el.tap(); else await el.click() }
  const scene = () => ui.page.$('.sc')
  for (const [id, where, next] of WALK.filter(([a]) => !ONLY || ONLY.split(',').includes(a))) {
    await ui.jump(id)
    await sleep(600)
    if (await ui.dev((ww) => ww.game.view === 'home')) { await ui.dev((ww) => ww.game.fly()); await sleep(500) }
    // a scene may stand before the card
    for (let n = 0; n < 4 && await scene(); n++) { await tap('.sc [data-main]'); await sleep(700) }
    if (where !== 'card') {
      // past the break, and past the line that asks how calm you are
      for (let n = 0; n < 60 && !(await ui.page.$('.wwr-fly')); n++) {
        const no = '[data-decline][aria-pressed="false"]'
        if (await ui.page.$(no)) { await tap(no); await sleep(300) }
        const ready = await ui.page.evaluate(() => { const el = [...document.querySelectorAll('.ww [data-main]')].at(-1); return !!el && !el.disabled && el.getAttribute('aria-disabled') !== 'true' })
        if (ready) await tap('.ww [data-main]')
        await sleep(600)
      }
      assert.ok(await ui.page.$('.wwr-fly'), `${id}: the round began`)
      await ui.dev((ww) => ww.auto({ on: true, speed: 4, buttons: false }))
      if (where === 'air') await sleep(id === 'lastKite' ? 700 : 3500)
      else await ui.page.waitForFunction(() => !document.querySelector('.wwr-fly'), { timeout: 60000 })
      await ui.dev((ww) => ww.auto({ on: false }))
      await sleep(400)
    }
    await tap('[data-exit="dizzy"]')
    await ui.page.waitForSelector('.wwr-dizzy', { timeout: 5000 })
    await sleep(200)
    await ui.shot(`${SHOTS}/${SIZE}-dizzy-${id}-${where}-1`)
    await tap('dialog[open] [data-main]')
    await sleep(900)
    await ui.shot(`${SHOTS}/${SIZE}-dizzy-${id}-${where}-2`)
    const now = await owed()
    assert.equal(!!(await scene()), false, `${id}, ${where}: no scene the same day, but ${now}`)
    const words = (await ui.words()).replace(/\s+/g, ' ')
    const faults = await ui.faults()
    // whatever is on screen, the ten minutes are said as ten (S3)
    const said = /for (\d+) more min/.exec(words)
    if (said && said[1] !== '10') wrong.push(`${id}, ${where}: says ${said[1]} minutes, not 10`)
    // an hour on, and then the next day
    await ui.dev((ww, ms) => ww.wait(ms), HOUR); await sleep(700)
    assert.equal(!!(await scene()), false, `${id}, ${where}: no scene an hour later`)
    if (await ui.dev((ww) => ww.game.view === 'home')) { await ui.dev((ww) => ww.game.fly()); await sleep(500) }
    assert.equal(!!(await scene()), false, `${id}, ${where}: no scene on pressing fly the same day`)
    await ui.dev((ww, ms) => ww.wait(ms), 23 * HOUR); await sleep(700)
    if (await ui.dev((ww) => ww.game.view === 'home')) { await ui.dev((ww) => ww.game.fly()); await sleep(500) }
    const then = await owed()
    await ui.shot(`${SHOTS}/${SIZE}-dizzy-${id}-${where}-3`)
    console.log(`${id}, ${where}`.padEnd(18), `then: ${now}`.padEnd(14), `next day: ${then}`.padEnd(22), words.slice(0, 150), faults.length ? `\n    ${faults.join('\n    ')}` : '')
    if (typeof next === 'string') assert.equal(then, next); else assert.match(then, next)
  }
  assert.deepEqual(wrong, [])
  assert.deepEqual(ui.errors, [])
  assert.deepEqual(ui.away, [])
} finally { await browser.close() }
