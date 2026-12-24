// Screenshots of the style sheet in a muted headless Chrome, with a check for page errors,
// outside requests, small touch targets and sideways scroll.
//   node src/games/Windward/look/shots.mjs <url> <folder> [freeze ms]
// Needs a dev server at <url>, e.g. http://localhost:5403

import { mkdirSync } from 'node:fs'
import process from 'node:process'
import puppeteer from 'puppeteer-core'

const [, , BASE = 'http://localhost:5403', OUT = '.', FREEZE = '6400'] = process.argv
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const SIZES = [
  ['phone390x2', { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ['phone360', { width: 360, height: 640, deviceScaleFactor: 1, isMobile: true, hasTouch: true }],
  ['phone390', { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true }],
  ['desktop', { width: 1280, height: 800, deviceScaleFactor: 1 }],
]

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio', '--hide-scrollbars'] })
let failed = false
for (const [name, viewport] of SIZES) {
  const page = await browser.newPage()
  await page.setViewport(viewport)
  const errors = [], outside = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !/^(data|blob):/.test(r.url())) outside.push(r.url()) })
  await page.goto(`${BASE}/dev/windward-look?freeze=${FREEZE}`, { waitUntil: 'networkidle0' })
  await page.waitForSelector('.ww.lk')
  await page.evaluate(() => document.fonts.ready)
  await sleep(600)
  const report = await page.evaluate(() => {
    const small = [...document.querySelectorAll('.ww button, .ww input')].filter((el) => {
      const b = el.getBoundingClientRect()
      return b.width && (b.width < 47.5 || b.height < 47.5)
    }).map((el) => `${el.tagName} ${el.textContent.trim().slice(0, 20)} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`)
    const tiny = [...document.querySelectorAll('.ww *')].filter((el) => el.childElementCount === 0 && el.textContent.trim() && parseFloat(getComputedStyle(el).fontSize) < 14 && !el.closest('svg')).map((el) => `${el.className} ${getComputedStyle(el).fontSize}`)
    return {
      small, tiny,
      sideways: document.documentElement.scrollWidth - window.innerWidth,
      fonts: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight}`),
    }
  })
  console.log(name, JSON.stringify({ errors, outside, ...report }))
  if (errors.length || outside.length || report.small.length || report.tiny.length || report.sideways > 0) failed = true
  await page.screenshot({ path: `${OUT}/${name}-full.png`, fullPage: true })
  const sections = await page.$$('.lk-head, .lk-section')
  for (let i = 0; i < sections.length; i++) await sections[i].screenshot({ path: `${OUT}/${name}-${String(i).padStart(2, '0')}.png` })
  await page.close()
}
await browser.close()
process.exit(failed ? 1 : 0)
