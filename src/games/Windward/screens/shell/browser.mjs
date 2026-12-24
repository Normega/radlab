// A muted headless Chrome for checks of the screens. Used by the *.play.mjs scripts here
// and in the folders beside this one.
import process from 'node:process'
import puppeteer from 'puppeteer-core'

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
export const SIZES = { small: [360, 640], phone: [390, 844], desk: [1280, 800] }
export const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)))
export const launch = () => puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio', '--no-first-run', '--autoplay-policy=user-gesture-required'] })

// A page on the game, in a fresh browser profile. path: '/windward?dev'.
export async function open(browser, base, path, size = 'phone') {
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  const [width, height] = SIZES[size]
  const touch = size !== 'desk'
  await page.setViewport({ width, height, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch })
  const errors = []
  const away = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', (r) => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) away.push(r.url()) })
  await page.goto(`${base}${path}`, { waitUntil: 'load' })
  await page.waitForSelector('.ww')
  return {
    page, errors, away, touch, context,
    shot: (file) => page.screenshot({ path: `${file}.png` }),
    jump: async (id) => { await page.waitForFunction(() => window.__ww); await page.evaluate((x) => window.__ww.jump(x), id); await sleep(500) },
    dev: (fn, arg) => page.evaluate(`(${fn})(window.__ww, ${JSON.stringify(arg)})`),
    // Presses the button whose words are exactly these.
    press: async (text) => {
      const found = await page.waitForFunction((t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t && b.getClientRects().length && !b.closest('.wwd')), { timeout: 8000 }, text)
      await found.asElement().evaluate((b) => b.scrollIntoView({ block: 'nearest' }))
      if (touch) await found.asElement().tap(); else await found.asElement().click()
      await sleep(120)
    },
    words: () => page.evaluate(() => document.querySelector('.ww')?.innerText ?? ''),
    // What is cramped: text under 14 px, targets under 48 px, sideways scroll, ids with no words.
    faults: () => page.evaluate(() => {
      const seen = (el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && !el.closest('.wwd, .ww-sr')
      const out = []
      for (const el of document.querySelectorAll('.ww button, .ww a, .ww select')) {
        if (!seen(el)) continue
        const { width, height } = el.getBoundingClientRect()
        if (width < 47.5 || height < 47.5) out.push(`target ${Math.round(width)}x${Math.round(height)}: ${el.textContent.trim().slice(0, 30)}`)
      }
      for (const el of document.querySelectorAll('.ww *')) {
        if (!seen(el) || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue
        if (parseFloat(getComputedStyle(el).fontSize) < 14) out.push(`text ${getComputedStyle(el).fontSize}: ${el.textContent.trim().slice(0, 30)}`)
        if (/^\[[\w.]+\]$/.test(el.textContent.trim())) out.push(`no words: ${el.textContent.trim()}`)
        const box = el.getBoundingClientRect()
        if (box.right > innerWidth + 1 || box.left < -1) out.push(`off the side: ${el.textContent.trim().slice(0, 30)}`)
      }
      if (document.documentElement.scrollWidth > innerWidth) out.push(`scrolls sideways: ${document.documentElement.scrollWidth}`)
      return [...new Set(out)]
    }),
  }
}
