// Pictures of the cast sheet in a muted headless Chrome.
//   node src/games/Windward/look/cast/shots.mjs <url> <folder> [name=query ...]
import { mkdirSync } from 'node:fs'
import process from 'node:process'
import puppeteer from 'puppeteer-core'

const [, , BASE = 'http://localhost:5408', OUT = '.', ...views] = process.argv
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PAGE = process.env.CAST_PAGE ?? '/src/games/Windward/look/cast/dev.html'
mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio', '--hide-scrollbars'] })
let failed = false
for (const view of views.length ? views : ['desktop=']) {
  const [name, query = ''] = view.split(/=(.*)/s)
  const m = /(?:^|&)vp=(\d+)x(\d+)(?:@(\d))?/.exec(query)
  const viewport = m ? { width: +m[1], height: +m[2], deviceScaleFactor: +(m[3] ?? 1), isMobile: +m[1] < 600, hasTouch: +m[1] < 600 } : { width: 1280, height: 800, deviceScaleFactor: 1 }
  const page = await browser.newPage()
  await page.setViewport(viewport)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })
  await page.goto(`${BASE}${PAGE}?${query}`, { waitUntil: 'networkidle0' })
  await page.waitForSelector('.ww canvas')
  await page.evaluate(() => document.fonts.ready)
  await sleep(900)
  const report = await page.evaluate(() => ({
    sideways: document.documentElement.scrollWidth - window.innerWidth,
    tiny: [...document.querySelectorAll('.ww *')].filter((el) => el.childElementCount === 0 && el.textContent.trim() && parseFloat(getComputedStyle(el).fontSize) < 14 && !el.closest('svg')).length,
    small: [...document.querySelectorAll('.ww button, .ww input, .ww select')].filter((el) => { const b = el.getBoundingClientRect(); return b.width && (b.width < 47.5 || b.height < 47.5) }).length,
  }))
  console.log(name, JSON.stringify({ errors, ...report }))
  if (errors.length || report.sideways > 0 || report.tiny || report.small) failed = true
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true })
  if (query.split('&').includes('moves')) {
    // press every pose in turn and catch one picture part-way through a move
    const buttons = await page.$$('[aria-label="pose"] button')
    for (const [i, b] of buttons.entries()) {
      await b.click()
      await sleep(i === 3 ? 170 : 520)
      if (i === 3) await (await page.$('.ct-line')).screenshot({ path: `${OUT}/${name}-midmove.png` })
    }
    await (await page.$('.ct-line')).screenshot({ path: `${OUT}/${name}-lastpose.png` })
  }
  const sections = await page.$$('.ct-head, .ct-section')
  for (let i = 0; i < sections.length; i++) await sections[i].screenshot({ path: `${OUT}/${name}-${String(i).padStart(2, '0')}.png` })
  await page.close()
}
await browser.close()
process.exit(failed ? 1 : 0)
