// The store in a real Chrome: two tabs, a killed page, a full disk quota, a private
// window, and how many rounds fit. Not run by npm test. It serves these few files itself.
//
//   node src/games/Windward/store/browserCheck.mjs

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'
import { fact as make } from '../career/facts.js'
import { flyCareer } from '../core/breather.js'

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const HERE = 'http://localhost:5406/index.js'
const server = createServer(async (req, res) => {
  const name = /^\/(\w+\.js)$/.exec(req.url)?.[1]
  const from = name === 'fflate.js' ? fileURLToPath(import.meta.resolve('fflate/browser')) : name && new URL(name, import.meta.url)
  const text = (from && await readFile(from, 'utf8').catch(() => null))?.replace("from 'fflate'", "from './fflate.js'")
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

  // Whole rounds of real facts, until one cannot be saved. The page opens again every 400,
  // as it would day by day, and that is when older ones are packed.
  const choose = () => ({ spec: { kind: 'plan', row: 'even' }, size: 'full', control: 'two' })
  const rounds = flyCareer(7, { loads: 12, choose }).filter((r) => r.log).map((r) => [
    { type: 'begun', key: '2.even', spec: r.spec, size: r.size, control: r.control },
    ...r.kites.map((kite, slot) => { const { type, kite: k } = make.kite({}, { kite }); return { type, slot, kite: k } }),
    { type: 'ended', how: 'flown' },
    { type: 'rating', line: 'calm', when: 'after', value: 61 },
  ])
  const full = await back.evaluate(async (rounds) => {
    let s = store
    let saved = 0
    let low = null
    let at = Date.now()
    for (;;) {
      const round = w.newId()
      const ok = rounds[saved % rounds.length].every((f) => s.add(fact({ ...f, round, at: at += 11000 })).ok)
      if (low === null && s.status().why) low = saved
      if (!ok) break
      saved++
      if (saved % 400 === 0) { s.close(); s = w.createStore() }
    }
    const slow = (work) => { const t = performance.now(); const got = work(); return [Math.round(performance.now() - t), got] }
    const dizzy = s.add(fact({ type: 'dizzy', at: at += 1000 })).ok
    const seen = s.status()
    const [opening, again] = slow(() => w.createStore())
    const [one] = slow(() => { again.add(fact({ type: 'dizzy', at: at += 1000 })); again.facts() })
    const [shown] = slow(() => window.dispatchEvent(new Event('pageshow')))
    return { saved, low, seen, dizzy, opening, one, shown, facts: again.facts().length, inMemory: s.facts().length, status: again.status(),
      kept: again.facts().some((f) => f.type === 'dizzy') }
  }, rounds)
  assert.deepEqual([full.seen.why, full.seen.safe, full.dizzy, full.kept, full.status.why, full.status.unguarded], ['full', false, true, true, 'lost', false])
  assert.equal(full.facts, full.inMemory - full.seen.unsaved)                // the first store hears the last press too
  assert.ok(full.low >= 5000, `${full.low} rounds before the first warning`)
  console.log(`ok  full: ${full.low} rounds before the first warning, ${full.saved} before one was not whole (${full.facts} facts). A dizzy press was still saved, and the next visit says what was lost.`)
  console.log(`    With all of them there, on this computer: opening ${full.opening} ms, one save ${full.one} ms, coming back to the page ${full.shown} ms`)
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
