// "dizzy or short of air" on the scenes that follow a round (X13), in a muted headless
// Chrome. On every beat it must be there, on top, and clear of everything else that can be
// pressed; it goes ten minutes after the last breath; and a press ends the day.
//   node src/games/Windward/screens/scenes/unwell.play.mjs http://localhost:5411 <folder> [360x640,...]
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import process from 'node:process'
import { launch, open, sleep } from '../shell/browser.mjs'

const [, , BASE = 'http://localhost:5411', SHOTS = '.', ONLY] = process.argv
const SIZES = [[360, 640], [390, 844], [844, 390], [640, 360], [1280, 800]]
const SCENES = ['meeting', 'closing', 'offer2', 'offerHeart', 'picks', 'ending', 'offer5', 'relayed', 'cap']
const MINUTE = 60000
mkdirSync(SHOTS, { recursive: true })
const browser = await launch()
const wrong = []
try {
  const ui = await open(browser, BASE, '/windward?dev', 'phone')
  const { page } = ui
  const arrive = async (id) => {
    await ui.jump(id)
    if (await ui.dev((ww) => ww.game.view === 'home')) { await ui.dev((ww) => ww.game.fly()); await sleep(500) }
    await page.waitForSelector('.sc', { timeout: 8000 }).catch(async () => { throw new Error(`no scene at ${id}: ${(await ui.words()).slice(0, 120)} ${ui.errors}`) })
    await sleep(500)
  }
  // minutes since the last breath, and what the button and its corner look like
  const look = () => page.evaluate(() => {
    const ww = window.__ww
    const last = ww.game.store.facts().findLast((f) => f.type === 'kite' || f.type === 'time' || (f.type === 'script' && f.kite))
    const el = document.querySelector('.sc .is-corner button')
    const box = el?.getBoundingClientRect()
    const inside = (b) => b.width > 0 && b.left < box.right && b.right > box.left && b.top < box.bottom && b.bottom > box.top
    return {
      since: last ? ww.game.now() - last.at : Infinity,
      there: !!el,
      onTop: !!el && el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)),
      inPicture: !!el && box.left >= 0 && box.right <= innerWidth && box.top >= 0,
      over: el ? [...document.querySelectorAll('.sc-card, .sc .ww-btn')].filter((x) => x !== el && inside(x.getBoundingClientRect())).map((x) => x.className.slice(0, 40)) : [],
      cut: [...document.querySelectorAll('.sc-card, .sc-front .ww-btn')].filter((x) => x.getBoundingClientRect().top + scrollY < 0 || x.getBoundingClientRect().bottom + scrollY > document.documentElement.scrollHeight + 1).map((x) => x.textContent.slice(0, 30)),
    }
  })
  for (const [width, height] of SIZES) {
    const at = `${width}x${height}`
    if (ONLY && !ONLY.split(',').includes(at)) continue
    await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: width < 900, hasTouch: true })
    for (const id of SCENES) {
      await arrive(id)
      let beats = 0
      for (; beats < 9 && await page.$('.sc'); beats++) {
        const l = await look()
        const due = l.since < 10 * MINUTE
        if (l.there !== due) wrong.push(`${at} ${id} ${beats}: ${due ? 'no button' : 'a button'}, ${Math.round(l.since / MINUTE)} min after the last breath`)
        if (l.there && !l.onTop) wrong.push(`${at} ${id} ${beats}: something lies over the button`)
        if (l.there && !l.inPicture) wrong.push(`${at} ${id} ${beats}: the button leaves the picture`)
        if (l.over.length) wrong.push(`${at} ${id} ${beats}: the button meets ${l.over}`)
        if (l.cut.length) wrong.push(`${at} ${id} ${beats}: cut off: ${l.cut}`)
        if (beats === 0) await page.screenshot({ path: `${SHOTS}/unwell-${at}-${id}.png` })
        const next = await page.$('.sc-front [data-main]') ?? await page.$('.sc .ww-cell--press')
        if (!next) break
        await next.evaluate((b) => b.click())
        await sleep(450)
      }
      console.log(at.padEnd(10), id.padEnd(12), beats)
    }
  }
  // it goes after ten minutes, and a press ends the day
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
  for (const id of SCENES) {
    await arrive(id)
    if (!(await look()).there) { console.log(id, 'not due'); continue }
    await page.tap('.sc .is-corner button')
    await page.waitForSelector('.wwr-dizzy')
    const day = await ui.dev((ww) => ({ dizzy: ww.game.state.day.dizzy, rest: Math.round((ww.game.state.restUntil - ww.game.now()) / 1000) }))
    if (!day.dizzy || day.rest < 590 || day.rest > 600) wrong.push(`${id}: a press left ${JSON.stringify(day)}`)
    await (await page.$$('dialog[open] [data-main]')).at(-1).tap()
    await sleep(900)
    if (await page.$('.sc')) wrong.push(`${id}: the scene went on after a dizzy press`)
    await arrive(id)
    await ui.dev((ww, ms) => ww.wait(ms), 10 * MINUTE)
    await sleep(700)
    if (await page.$('.is-corner button')) wrong.push(`${id}: the button is still there after ten minutes`)
    console.log('pressed', id, JSON.stringify(day))
  }
  assert.deepEqual(wrong, [])
  assert.deepEqual(ui.errors, [])
  assert.deepEqual(ui.away, [])
} finally { await browser.close() }
