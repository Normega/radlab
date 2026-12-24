// Pictures of every place in every state worth designing for, in a muted headless Chrome,
// with a check for page errors, outside requests, small targets and text, sideways scroll,
// words cut off, and buttons with no name.
//   node src/games/Windward/screens/places/bench/shots.mjs <url> <folder> [part of a name] [size]
// Needs a dev server at <url>, e.g. http://localhost:5410

import { mkdirSync, writeFileSync } from 'node:fs'
import process from 'node:process'
import puppeteer from 'puppeteer-core'

const [, , BASE = 'http://localhost:5410', OUT = '.', ONLY = '', SIZE = ''] = process.argv
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
mkdirSync(OUT, { recursive: true })
const PAGE = `${BASE}/src/games/Windward/screens/places/bench/index.html`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// name, book, place, and more for the address
const LOOKS = [
  ['home-first', 'firstDay', ''], ['home-nothing', 'nothing', ''], ['home-mid', 'level2', ''], ['home-both', 'both', ''], ['home-six', 'six', ''], ['home-thirty', 'thirty', ''],
  ['home-dizzy', 'dizzy', ''], ['home-dizzyLater', 'dizzyLater', ''], ['home-ended', 'ended', ''], ['home-everything', 'everything', ''], ['home-blocked', 'one', '', '&store=blocked'],
  ['levels-first', 'firstDay', 'levels'], ['levels-ready', 'ready2', 'levels'], ['levels-everything', 'everything', 'levels'],
  ['list-nothing', 'nothing', 'list'], ['list-one', 'one', 'list'], ['list-level1', 'level1', 'list'], ['list-ready', 'ready2', 'list'],
  ['list-level2', 'level2', 'list'], ['list-shut', 'level2', 'list?level=3'], ['list-ranks', 'everything', 'list?level=1'],
  ['list-heart', 'ended', 'list?level=heart'], ['list-relay', 'relay', 'list?level=5'],
  ['card-own', 'one', 'list?level=1&row=own'], ['card-slow', 'firstDay', 'list?level=1&row=slow'], ['card-square', 'level1', 'list?level=1&row=square'],
  ['card-tail2', 'level2', 'list?level=2&row=longTail'], ['card-rank', 'everything', 'list?level=2&row=even'], ['card-last', 'ended', 'list?level=heart&row=lastFlight'],
  ['card-six', 'six', 'list?level=2&row=even'], ['card-dizzy', 'dizzy', 'list?level=3&row=square'], ['card-story', 'everything', 'list?level=5&row=even'], ['card-relay4', 'relay', 'list?level=4&row=even'],
  ['board-open', 'both', 'board'], ['board-new', 'nineOpen', 'board'], ['board-heart', 'heartDay', 'board'], ['board-shut', 'firstDay', 'board'],
  ['chart-new', 'nineOpen', 'chart'], ['chart-half', 'chart', 'chart'], ['chart-wait', 'chartHalf', 'chart'], ['chart-picked', 'picked', 'chart'], ['chart-shut', 'one', 'chart'],
  ['cell-calm', 'picked', 'chart?cell=longTail.slower'], ['cell-own', 'picked', 'chart?cell=own'], ['cell-new', 'chart', 'chart?cell=even.quicker'],
  ['line-one', 'one', 'line'], ['line-mid', 'picked', 'line'], ['line-everything', 'everything', 'line'], ['line-none', 'nothing', 'line'],
  ['log-none', 'ended', 'log'], ['log-some', 'relay', 'log'], ['log-read', 'relay', 'log?episode=ferry.1'],
  ['profile-first', 'firstDay', 'profile'], ['profile-everything', 'everything', 'profile'],
  ['settings-first', 'firstDay', 'settings'], ['settings-everything', 'everything', 'settings'], ['settings-dizzy', 'dizzy', 'settings'], ['settings-dizzyNext', 'dizzyNext', 'settings'],
  ['keep', 'one', 'keep'],
  ['just-home', 'just', ''], ['just-list', 'just', 'list'], ['just-card', 'just', 'list?level=1&row=slow'], ['just-chart', 'just', 'chart'], ['just-levels', 'just', 'levels'], ['just-line', 'just', 'line'], ['just-profile', 'just', 'profile'],
]
const SIZES = {
  small: { width: 360, height: 640, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  wide: { width: 1280, height: 800, deviceScaleFactor: 1 },
}

let failed = 0
const todo = new Set()
const jobs = Object.entries(SIZES).filter(([size]) => !SIZE || size === SIZE).flatMap(([size, viewport]) => LOOKS.filter(([name]) => name.includes(ONLY)).map((look) => ({ size, viewport, look })))
// A page that dies under load is taken once more before it counts as wrong.
async function worker() {
  // a browser each: pages behind another in one browser wait their turn to be drawn
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio', '--hide-scrollbars'] })
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    try { await shoot(browser, job) } catch (e) {
      if (job.twice) { failed++; console.log(job.size, job.look[0], e.message.slice(0, 200)) } else jobs.push({ ...job, twice: true })
    }
  }
  await browser.close()
}
async function shoot(browser, { size, viewport, look: [name, book, at, more = ''] }) {
    const page = await browser.newPage()
    await page.setViewport(viewport)
    const wrong = []
    page.on('pageerror', (e) => wrong.push(`error ${e.message}`))
    page.on('console', (m) => { if (m.type() === 'error') wrong.push(`console ${m.text().slice(0, 300)}`) })
    page.on('request', (r) => { if (!r.url().startsWith(BASE) && !/^(data|blob):/.test(r.url())) wrong.push(`outside ${r.url()}`) })
    await page.goto(`${PAGE}?book=${book}${more}&at=${encodeURIComponent(at)}`, { waitUntil: 'networkidle0', timeout: 90000 })
    await page.waitForSelector('[data-screen]', { timeout: 30000 }).catch(() => wrong.push('no screen'))
    await page.evaluate(() => document.fonts.ready)
    await sleep(name.startsWith('home') ? 900 : 350)
    const seen = await page.evaluate(() => {
      const show = (el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} "${el.textContent.trim().slice(0, 30)}"`
      const up = (el) => { const b = el.getBoundingClientRect(); return b.width > 1 && b.height > 1 && getComputedStyle(el).visibility !== 'hidden' }
      const all = [...document.querySelectorAll('.ww *')].filter(up)
      const words = all.filter((el) => !el.closest('svg') && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
      return {
        small: all.filter((el) => el.matches('button, input, textarea, summary') && (el.getBoundingClientRect().width < 47.5 || el.getBoundingClientRect().height < 47.5)).map(show),
        tiny: words.filter((el) => parseFloat(getComputedStyle(el).fontSize) < 14).map(show),
        cut: words.filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline' && !el.closest('.ww-sr') && getComputedStyle(el).clipPath === 'none').map(show),
        off: words.filter((el) => { const b = el.getBoundingClientRect(); return b.left < -1 || b.right > innerWidth + 1 }).map(show),
        onTop: (() => {
          const tags = [...document.querySelectorAll('.ww-spot-tag, .wwh-door, .wwh-home-top button')].map((el) => [el, el.getBoundingClientRect()])
          return tags.flatMap(([a, x], i) => tags.slice(i + 1).filter(([, y]) => x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1).map(([b]) => `${show(a)} on ${show(b)}`))
        })(),
        unnamed: all.filter((el) => el.matches('button') && !(el.getAttribute('aria-label') || el.textContent.trim())).map(show),
        headings: document.querySelectorAll('h1').length === 1 ? [] : [`${document.querySelectorAll('h1').length} h1`],
        sideways: document.documentElement.scrollWidth > innerWidth ? [document.documentElement.scrollWidth - innerWidth] : [],
        todo: [...new Set(document.body.innerText.match(/\[[\w.]+\]/g) ?? [])],
      }
    })
    seen.todo.forEach((t) => todo.add(t)); delete seen.todo
    wrong.push(...Object.entries(seen).filter(([, v]) => v.length).map(([k, v]) => `${k}: ${v.join(' | ')}`))
    if (wrong.length) { failed++; console.log(size, name, '\n  ', wrong.join('\n   ')) }
    await page.screenshot({ path: `${OUT}/${name}-${size}.png` })
    if (await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 4)) {
      const h = await page.evaluate(() => Math.min(3600, document.documentElement.scrollHeight))
      await page.setViewport({ ...viewport, height: h })
      await sleep(250)
      await page.screenshot({ path: `${OUT}/${name}-${size}-long.png` })
    }
    if (size === 'phone') {
      const lines = []
      const walk = (n, d) => { lines.push(`${'  '.repeat(d)}${n.role}${n.name ? ` "${n.name}"` : ''}${n.checked !== undefined ? ` checked=${n.checked}` : ''}${n.disabled ? ' disabled' : ''}`); (n.children ?? []).forEach((c) => walk(c, d + 1)) }
      const tree = await page.accessibility.snapshot()
      if (tree) walk(tree, 0)
      mkdirSync(`${OUT}/spoken`, { recursive: true })
      writeFileSync(`${OUT}/spoken/${name}.txt`, lines.join('\n'))
    }
    await page.close()
}
await Promise.all([worker(), worker(), worker()])
if (todo.size) console.log('words to write:', [...todo].sort().join(' '))
console.log(failed ? `${failed} with something wrong` : 'all clear')
process.exit(failed ? 1 : 0)
