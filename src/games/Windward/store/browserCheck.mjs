// The store in a real Chrome: two tabs, a killed page, a full disk quota, a private
// window, and how many rounds fit. Not run by npm test. It serves these few files itself.
//
//   node src/games/Windward/store/browserCheck.mjs

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import puppeteer from 'puppeteer-core'
import { fact as make } from '../career/facts.js'
import { flyCareer } from '../core/breather.js'

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const HERE = 'http://localhost:5406/index.js'
const server = createServer(async (req, res) => {
  const name = /^\/(\w+\.js)$/.exec(req.url)?.[1]
  const text = name && await readFile(new URL(name, import.meta.url)).catch(() => null)
  res.writeHead(text ? 200 : 404, { 'Content-Type': 'text/javascript' }).end(text || '')
})
await new Promise((ready, fail) => server.once('error', fail).listen(5406, 'localhost', ready))

// Opens the module's own address: the same origin, with nothing of the site running.
async function tab(context) {
  const page = await context.newPage()
  await page.goto(HERE)
  await page.evaluate(async (url) => {
    globalThis.w = await import(url)
    globalThis.store = w.openStore()
    globalThis.fact = (more) => ({ id: w.newId(), at: Date.now(), tz: 'America/Toronto', type: 'kite', ...more })
  }, HERE)
  return page
}
const count = (page) => page.evaluate(() => store.facts().length)
const until = (page, n) => page.waitForFunction((want) => store.facts().length === want, { timeout: 5000, polling: 50 }, n)   // a tab behind another draws no frames

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] })
try {
  const [one, two] = [await tab(browser), await tab(browser)]
  await Promise.all([one, two].map((p) => p.evaluate(() => { for (let i = 0; i < 200; i++) store.add(fact({ i })) })))
  await Promise.all([until(one, 400), until(two, 400)])
  assert.deepEqual(await one.evaluate(() => store.facts().map((f) => f.id)), await two.evaluate(() => store.facts().map((f) => f.id)))
  console.log('ok  two tabs writing at once: 400 facts, the same list in both')

  // The page dies between one line and the next: no unload, no pagehide.
  await two.evaluate(() => { store.add(fact({ last: true })); setTimeout(() => { for (;;); }, 0) })
  const cdp = await browser.target().createCDPSession()
  await cdp.send('Target.closeTarget', { targetId: two.target()._targetId })
  const back = await tab(browser)
  assert.equal(await count(back), 401)
  assert.equal(await back.evaluate(() => store.facts().some((f) => f.last)), true)
  console.log('ok  a page killed in the middle of a round: its last fact is there')

  await until(one, 401)
  await back.evaluate(() => store.clear())
  await until(one, 0)
  console.log('ok  clear empties the other tab')

  // Whole rounds of real facts, with and without the log of every press.
  const choose = () => ({ spec: { kind: 'plan', row: 'even' }, size: 'full', control: 'two' })
  const flown = flyCareer(7, { loads: 6, choose }).filter((r) => r.log)
  for (const logs of [true, false]) {
    const rounds = flown.map((r) => [
      { type: 'begun', round: '0'.repeat(36), key: '2.even', spec: r.spec, size: r.size, control: r.control },
      ...r.kites.map((kite, slot) => { const { type, kite: k } = make.kite({}, { kite }); return { type, round: '0'.repeat(36), slot, kite: k } }),
      { type: 'ended', round: '0'.repeat(36), how: 'flown', ...(logs && { log: r.log }) },
    ])
    const full = await back.evaluate((rounds) => {
      store.clear()
      let saved = 0
      while (rounds[saved % rounds.length].every((f) => store.add(fact(f)).ok)) saved++
      const kept = store.facts().length - store.status().unsaved
      const last = performance.now()
      store.retry(); store.facts()
      const slowest = performance.now() - last
      const t = performance.now()
      const again = w.createStore()
      return { saved, kept, slowest, opened: performance.now() - t, status: store.status(), reopened: again.facts().length }
    }, rounds)
    assert.deepEqual([full.status.safe, full.status.why, full.status.unsaved, full.reopened], [false, 'full', 1, full.kept])
    console.log(`ok  full, logs ${logs ? 'kept' : 'left out'}: ${full.saved} whole rounds (${full.kept} facts) fit, the next is in memory and flagged. With all of them there, on this computer: one save ${full.slowest.toFixed(0)} ms, opening ${full.opened.toFixed(0)} ms`)
  }
  await back.evaluate(() => store.clear())

  const window2 = await browser.createBrowserContext()
  const hidden = await tab(window2)
  assert.equal(await count(hidden), 0)
  assert.equal((await hidden.evaluate(() => store.add(fact()))).ok, true)
  console.log('ok  a private window has its own store')

  await hidden.evaluateOnNewDocument(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError') } }))
  await hidden.goto(HERE)
  const blocked = await hidden.evaluate(async (url) => {
    const s = (await import(url)).openStore()
    return [s.status().why, s.add({ id: 'a', at: 1, tz: 'UTC', type: 'kite' }).ok, s.facts().length]
  }, HERE)
  assert.deepEqual(blocked, ['blocked', false, 1])
  console.log('ok  storage refused by the browser: play goes on, and the flag is up')
} finally { await browser.close(); server.close() }
