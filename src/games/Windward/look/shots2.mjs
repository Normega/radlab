// The moving parts: the tracing paper lifting, a dialog open, keyboard focus, the growing kite.
//   node src/games/Windward/look/shots2.mjs <url> <folder>
import { mkdirSync } from 'node:fs'
import process from 'node:process'
import puppeteer from 'puppeteer-core'

const [, , BASE = 'http://localhost:5403', OUT = '.'] = process.argv
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio', '--hide-scrollbars'] })
const page = await browser.newPage()
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${BASE}/dev/windward-look`, { waitUntil: 'networkidle0' })
await page.evaluate(() => document.fonts.ready)
const press = (text) => page.evaluate((t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(t)).click(), text)
const first = async () => { const el = await page.waitForSelector('.ww-kitestage'); await page.evaluate((e) => e.scrollIntoView({ block: 'center' }), el); return el }
await sleep(500)
for (const ms of [600, 2500, 5200, 8600, 9800]) { await sleep(ms === 600 ? 600 : 0); await (await first()).screenshot({ path: `${OUT}/grow-${ms}.png` }); await sleep(1500) }
await press('square sail'); await sleep(7000)
await (await first()).screenshot({ path: `${OUT}/grow-square.png` })
await press('hidden under'); await press('even kite'); await sleep(5000)
const st2 = await first()
await st2.screenshot({ path: `${OUT}/hidden-down.png` })
// the sample breath closes at about 8.5 s; catch the lift in steps
for (let i = 0; i < 40; i++) { await sleep(110); await st2.screenshot({ path: `${OUT}/lift-${String(i).padStart(2, '0')}.png` }) }
await press('open a dialog'); await sleep(300)
await page.screenshot({ path: `${OUT}/dialog.png` })
const inDialog = await page.evaluate(() => !!document.activeElement.closest('dialog'))
await page.keyboard.press('Escape'); await sleep(200)
const closed = await page.evaluate(() => !document.querySelector('dialog').open)
await page.keyboard.press('Tab'); await page.keyboard.press('Tab')
await page.evaluate(() => document.activeElement.scrollIntoView({ block: 'center' }))
await page.screenshot({ path: `${OUT}/focus.png` })
// the 1 to 6 picker by keyboard, the rating line by touch
await page.focus('.ww-pick input'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight')
const picked = await page.$eval('.ww-pick input:checked', (el) => el.value)
const range = await page.$('.ww-rate input')
const box = await range.boundingBox()
await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
const rated = await page.$eval('.ww-rate input', (el) => el.getAttribute('aria-valuetext'))
await (await page.$$('.lk-section'))[5].screenshot({ path: `${OUT}/asking-used.png` })
console.log(JSON.stringify({ errors, inDialog, closed, picked, rated }))
await browser.close()
