// Films the prototypes in a muted headless Chrome and lays the frames out as contact
// sheets, so motion can be judged as image sequences.
//   node src/games/Windward/play/watch.mjs <url> <folder> [job ...]
// Needs a dev server at <url>, e.g. http://localhost:5402

import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import process from 'node:process'
import puppeteer from 'puppeteer-core'

const [, , BASE = 'http://localhost:5402', OUT = '.', ...ONLY] = process.argv
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PHONE = { width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true }
const SMALL = { width: 360, height: 640, deviceScaleFactor: 1, isMobile: true, hasTouch: true }
const DESK = { width: 1280, height: 800 }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
mkdirSync(OUT, { recursive: true })

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio'] })
const errors = []

async function open(query, viewport) {
  const page = await browser.newPage()
  await page.setViewport(viewport)
  page.on('pageerror', (e) => errors.push(`${query}: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${query}: ${m.text()}`) })
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !/^(data|blob):/.test(r.url())) errors.push(`${query}: asked for ${r.url()}`) })
  await page.goto(`${BASE}/dev/windward-kites?${query}`)
  await page.waitForSelector('.wwp-stage')
  return page
}
const stage = async (page, n = 0) => (await page.$$('.wwp-stage'))[n]
const frame = async (page, n = 0) => (await (await stage(page, n)).screenshot({ encoding: 'base64' }))

async function sheet(name, frames, cols) {
  const page = await browser.newPage()
  const html = `<body style="margin:0;background:#888;display:grid;grid-template-columns:repeat(${cols},max-content);gap:4px;padding:4px">${
    frames.map(([label, b64]) => `<figure style="margin:0;font:12px monospace;color:#fff"><img src="data:image/png;base64,${b64}" style="display:block"><figcaption>${label}</figcaption></figure>`).join('')}</body>`
  await page.setContent(html)
  const body = await page.$('body')
  const box = await body.boundingBox()
  await page.setViewport({ width: Math.ceil(box.width), height: Math.ceil(box.height) })
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true })
  await page.close()
}

// A finger dragged across the stage.
async function drag(page, from, to, ms = 1500) {
  const box = await (await stage(page)).boundingBox()
  const at = (p) => ({ x: box.x + box.width * p[0], y: box.y + box.height * p[1] })
  const a = at(from), b = at(to)
  await page.mouse.move(a.x, a.y); await page.mouse.down().catch(() => {})
  for (let i = 1; i <= 15; i++) { await page.mouse.move(a.x + (b.x - a.x) * i / 15, a.y + (b.y - a.y) * i / 15); await sleep(ms / 15) }
}

const JOBS = {
  // One whole round of each answer, played by the breather three times as fast.
  async rounds() {
    for (const proto of ['letgo', 'train', 'ridge']) {
      const page = await open(`proto=${proto}&shape=mixed&auto=1&speed=3`, SMALL)
      const frames = []
      for (let i = 0; i < 10; i++) { await sleep(2600); frames.push([`${proto} ${((i + 1) * 2.6).toFixed(0)}s`, await frame(page)]) }
      await page.waitForSelector('[data-state="over"]', { timeout: 60000 })
      await sleep(3500); frames.push([`${proto} over`, await frame(page)])
      await drag(page, [0.5, 0.3], [0.9, 0.2]); frames.push([`${proto} finger right`, await frame(page)])
      await drag(page, [0.9, 0.2], [0.15, 0.35]); frames.push([`${proto} finger left`, await frame(page)])
      await page.mouse.up(); await sleep(3000); frames.push([`${proto} let be`, await frame(page)])
      await sheet(`round-${proto}`, frames, 7)
      await page.close()
    }
  },
  // Motion at real speed: one launch, a frame every 400 ms.
  async launch() {
    for (const proto of ['letgo', 'train', 'ridge']) {
      const page = await open(`proto=${proto}&shape=longTail&auto=1&speed=1`, SMALL)
      await page.waitForSelector('[data-used="1"]', { timeout: 40000 })
      const frames = []
      for (let i = 0; i < 12; i++) { frames.push([`${proto} +${(i * 0.4).toFixed(1)}s`, await frame(page)]); await sleep(330) }
      await sheet(`launch-${proto}`, frames, 6)
      await page.close()
    }
  },
  // The same round in each shape, at the end.
  async shapes() {
    for (const proto of ['letgo', 'train', 'ridge']) {
      const frames = []
      for (const shape of ['own', 'even', 'longTail', 'rightWing', 'square', 'loose', 'cut']) {
        const page = await open(`proto=${proto}&shape=${shape}&auto=1&speed=12`, SMALL)
        await page.waitForSelector('[data-state="over"]', { timeout: 60000 })
        await sleep(4200); frames.push([`${proto} ${shape}`, await frame(page)])
        await page.close()
      }
      await sheet(`shapes-${proto}`, frames, 7)
    }
  },
  async winds() {
    const frames = []
    for (const wind of ['light', 'steady', 'gusty', 'west']) {
      const page = await open(`proto=letgo&shape=mixed&auto=1&speed=12&wind=${wind}`, SMALL)
      await page.waitForSelector('[data-state="over"]', { timeout: 60000 })
      for (const at of [4, 6, 8]) { await sleep(2000); frames.push([`${wind} +${at}s`, await frame(page)]) }
      await page.close()
    }
    await sheet('winds-letgo', frames, 6)
  },
  async home() {
    for (const [tag, viewport] of [['phone', SMALL], ['desk', DESK]]) {
      const frames = []
      for (const proto of ['letgo', 'train', 'ridge']) for (const rounds of [1, 8, 30]) {
        const page = await open(`proto=${proto}&view=home&rounds=${rounds}`, viewport)
        await sleep(1500); frames.push([`${proto} home ${rounds}`, await frame(page)])
        if (rounds === 30) { await sleep(3000); frames.push([`${proto} home 30 +3s`, await frame(page)]) }
        await page.close()
      }
      await sheet(`home-${tag}`, frames, tag === 'desk' ? 2 : 5)
    }
  },
  async still() {
    const frames = []
    for (const proto of ['letgo', 'train', 'ridge']) {
      const page = await open(`proto=${proto}&shape=mixed&auto=1&speed=12&still=1`, SMALL)
      await page.waitForSelector('[data-state="over"]', { timeout: 60000 })
      await sleep(1000); const a = await frame(page)
      await sleep(2500); const b = await frame(page)
      assert.equal(a, b, `${proto}: the still version moved`)
      frames.push([`${proto} still`, a])
      await page.close()
      const home = await open(`proto=${proto}&view=home&rounds=8&still=1`, SMALL)
      await sleep(800); frames.push([`${proto} home still`, await frame(home)])
      await home.close()
    }
    await sheet('still', frames, 6)
  },
  // Real presses: touch on a phone, keys on a desk. One kite each, then the page whole.
  async presses() {
    const page = await open('proto=letgo&shape=even', PHONE)
    const cdp = await page.createCDPSession()
    const mid = async (sel) => { const b = await (await page.$(sel)).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
    const touch = async (sel, ms) => {
      const p = await mid(sel)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...p, id: 1 }] })
      await sleep(ms)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await page.evaluate(() => document.querySelector('.wwp-pads').scrollIntoView({ block: 'end' })); await sleep(300)
    await touch('[data-begin]', 60); await sleep(500)
    await touch('[data-pad="in"]', 2000); await sleep(400)
    await page.screenshot({ path: `${OUT}/presses-phone-mid.png` })
    await touch('[data-pad="out"]', 2400)
    await page.waitForSelector('[data-used="1"]', { timeout: 5000 })
    await sleep(3200)
    await page.screenshot({ path: `${OUT}/presses-phone.png` })
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    assert.equal(wide, false, 'the phone page scrolls sideways')
    await page.close()

    const desk = await open('proto=train&shape=own', DESK)
    await desk.keyboard.press('Enter'); await sleep(400)
    await desk.keyboard.down('ArrowUp'); await sleep(1800); await desk.keyboard.up('ArrowUp'); await sleep(300)
    await desk.keyboard.down('ArrowDown'); await sleep(2200); await desk.keyboard.up('ArrowDown')
    await desk.waitForSelector('[data-used="1"]', { timeout: 5000 })
    await sleep(3200)
    await desk.screenshot({ path: `${OUT}/presses-desk.png` })
    await desk.close()
  },
  async pick() {
    for (const [tag, viewport] of [['phone', SMALL], ['desk', DESK]]) {
      const page = await open('proto=pick', viewport)
      const add = async () => page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'finish a kite').click())
      await add(); await sleep(1200); await add(); await sleep(3200); await add(); await sleep(1400)
      await page.screenshot({ path: `${OUT}/pick-${tag}.png`, fullPage: true })
      await page.close()
    }
  },
  // The paper kites against every hour, at three sizes.
  async hours() {
    const HOURS = ['morning', 'noon', 'overcast', 'dusk', 'night']
    for (const [tag, viewport] of [['360', SMALL], ['390', PHONE], ['1280', DESK]]) {
      const frames = []
      for (const hour of HOURS) {
        const page = await open(`proto=letgo&shape=mixed&auto=1&speed=12&hour=${hour}`, viewport)
        await page.waitForSelector('[data-state="over"]', { timeout: 60000 })
        await sleep(4200); frames.push([`${hour} six`, await frame(page)])
        await page.close()
      }
      for (const hour of HOURS) {
        const page = await open(`proto=letgo&view=home&rounds=30&hour=${hour}`, viewport)
        await sleep(1500); frames.push([`${hour} home 30`, await frame(page)])
        await page.close()
      }
      await sheet(`hours-${tag}`, frames, tag === '1280' ? 2 : 5)
    }
  },
  // One kite large, to compare with the mock-up.
  async close() {
    const page = await open('proto=pick&hour=morning', { width: 1280, height: 800, deviceScaleFactor: 2 })
    await sleep(1500)
    const el = await stage(page, 1)
    await el.screenshot({ path: `${OUT}/close-morning.png` })
    await page.close()
    const night = await open('proto=pick&hour=night', { width: 1280, height: 800, deviceScaleFactor: 2 })
    await sleep(1500)
    await (await stage(night, 1)).screenshot({ path: `${OUT}/close-night.png` })
    await night.close()
  },
  // The bench: drag a spar past its end, use the keys, name it, and fly one kite.
  async bench() {
    for (const [tag, viewport] of [['360', SMALL], ['1280', DESK]]) {
      const page = await browser.newPage()
      await page.setViewport(viewport)
      page.on('pageerror', (e) => errors.push(`bench: ${e.message}`))
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`bench: ${m.text()}`) })
      await page.goto(`${BASE}/dev/windward-kites?bench=1`)
      await page.waitForSelector('.wwb-sheet')
      await sleep(600)
      await page.screenshot({ path: `${OUT}/bench-${tag}-start.png` })
      const now = (label) => page.$eval(`[aria-label="${label}"]`, (el) => Number(el.getAttribute('aria-valuenow')))
      // the out-breath handle, dragged far off the sheet: it must stop inside the table
      const knob = await (await page.$('[aria-label="out-breath"] .wwb-knob')).boundingBox()
      await page.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2); await page.mouse.down()
      await page.mouse.move(knob.x + 40, knob.y + 900, { steps: 12 }); await page.mouse.up()
      assert.equal(await now('out-breath'), 6000, 'the out-breath stops at 6.0 s')
      await page.$eval('[aria-label="pause"]', (el) => el.focus())
      for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight')
      assert.equal(await now('pause'), 1500, 'the pause stops where the whole breath reaches 12 s')
      await page.$eval('[aria-label="rest"]', (el) => el.focus())
      await page.keyboard.press('End')
      assert.equal(await now('rest'), 500, 'the rest has no room left at 12 s')
      await page.$eval('[aria-label="in-breath"]', (el) => el.focus())
      await page.keyboard.press('Home')
      assert.equal(await now('in-breath'), 3000, 'the in-breath cannot fall under half the out-breath')
      await page.type('.wwb-name input', 'Slow Heron of the Long Evening Hours')
      assert.equal(await page.$eval('.wwb-name input', (el) => el.value), 'slow heron of the long e')
      await page.screenshot({ path: `${OUT}/bench-${tag}-drawn.png` })
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      assert.equal(wide, false, 'the bench scrolls sideways')
      await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'play it for me').click())
      await page.waitForSelector('[data-used="1"]', { timeout: 60000 })
      await sleep(3200)
      await page.screenshot({ path: `${OUT}/bench-${tag}-flying.png` })
      await page.close()
    }
  },
  // Frames a second, drawing only, on this machine. A guide, not a phone.
  async speed() {
    for (const query of ['proto=letgo&view=home&rounds=30', 'proto=train&view=home&rounds=30', 'proto=ridge&view=home&rounds=30']) {
      const page = await open(query, PHONE)
      const cdp = await page.createCDPSession()
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 })
      const fps = await page.evaluate(() => new Promise((done) => {
        let n = 0; const t0 = performance.now()
        const tick = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(tick); else done(n / 4) }
        requestAnimationFrame(tick)
      }))
      console.log(`${query}: ${fps.toFixed(0)} frames a second at 6x slower CPU`)
      await page.close()
    }
  },
}

for (const [name, job] of Object.entries(JOBS)) {
  if (ONLY.length && !ONLY.includes(name)) continue
  console.log(`· ${name}`)
  await job()
}
await browser.close()
if (errors.length) { console.error(errors.join('\n')); process.exit(1) }
console.log('done')
