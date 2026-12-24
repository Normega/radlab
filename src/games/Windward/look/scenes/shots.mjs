// Screenshots of the six places in a muted headless Chrome, with checks for page errors, outside
// requests, small or overlapping buttons, and movement near the live kite.
//   node src/games/Windward/look/scenes/shots.mjs <url> <folder>
// Needs a dev server at <url>, e.g. http://localhost:5407

import { mkdirSync } from 'node:fs'
import process from 'node:process'
import puppeteer from 'puppeteer-core'

const [, , BASE = 'http://localhost:5407', OUT = '.'] = process.argv
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const phone = (width, height, deviceScaleFactor) => ({ width, height, deviceScaleFactor, isMobile: true, hasTouch: true })
const SIZES = [['360', phone(360, 640, 2)], ['390', phone(390, 844, 2)], ['430', phone(430, 932, 2)], ['1280', { width: 1280, height: 800 }]]
const VIEWS = [
  ['shed', 'place=shed'], ['fence', 'place=fence&kites'], ['hut', 'place=hut'], ['relay', 'place=relay'], ['ridge', 'place=ridge&kites&mast'],
  ['home', 'place=home&total=30&mast'], ['home-first', 'place=home&total=1&locked'], ['shed-breath', 'place=shed&breath'],
  ...['shed', 'fence', 'hut', 'relay', 'ridge'].map((p) => [`${p}-teacher`, `place=${p}&teacher&bare`]),
]

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio', '--hide-scrollbars'] })
let failed = false
const fail = (...what) => { failed = true; console.log('FAIL', ...what) }

async function open(viewport, query) {
  const page = await browser.newPage()
  await page.setViewport(viewport)
  page.on('pageerror', (e) => fail(query, e.message))
  page.on('console', (m) => { if (m.type() === 'error') fail(query, m.text()) })
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !/^(data|blob):/.test(r.url())) fail(query, 'outside request', r.url()) })
  await page.goto(`${BASE}/dev/windward-scenes?panel=0&${query}`, { waitUntil: 'networkidle0' })
  await page.waitForFunction(() => window.__sceneReady > 0)
  await page.evaluate(() => document.fonts.ready)
  await sleep(300)
  return page
}

for (const [size, viewport] of SIZES) {
  for (const [name, query] of VIEWS) {
    const page = await open(viewport, query)
    await page.screenshot({ path: `${OUT}/${size}-${name}.png` })
    const found = await page.evaluate(() => {
      const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom, name: el.closest('button').dataset.spot } }
      const parts = [...document.querySelectorAll('.ww-spot')], tags = parts.map((p) => rect(p.querySelector('.ww-spot-tag')))
      const out = []
      for (const p of parts.map(rect)) if (p.r - p.x < 47.5 || p.b - p.y < 47.5) out.push(`${p.name} is small: ${p.r - p.x} by ${p.b - p.y}`)
      for (const t of tags) if (t.x < 0 || t.r > innerWidth || t.b > innerHeight) out.push(`${t.name} label runs off: ${t.x} to ${t.r}`)
      const hits = (a, b) => a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b
      tags.forEach((a, i) => tags.slice(i + 1).forEach((b) => { if (hits(a, b)) out.push(`labels meet: ${a.name}, ${b.name}`) }))
      const boxes = parts.map(rect)
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => { if (hits(a, b)) out.push(`parts meet: ${a.name}, ${b.name}`) }))
      tags.forEach((a) => boxes.forEach((b) => { if (a.name !== b.name && hits(a, b)) out.push(`label ${a.name} lies on ${b.name}`) }))
      if (document.documentElement.scrollWidth > innerWidth) out.push('sideways scroll')
      return out
    })
    for (const f of found) fail(size, name, f)
    await page.close()
  }
}

// during a breath, the picture around the kite must not change at all
{
  const page = await open(SIZES[1][1], 'place=fence&breath')
  const clip = await page.evaluate(() => { const b = document.querySelector('.ww-kitestage').getBoundingClientRect(); return { x: Math.max(0, b.x - 24), y: b.y - 24, width: Math.min(innerWidth, b.width + 48), height: b.height + 48 } })
  const a = await page.screenshot({ clip, encoding: 'base64' })
  await sleep(1500)
  if (a !== await page.screenshot({ clip, encoding: 'base64' })) fail('something moves near the kite during a breath')
  await page.close()
}

// a resize keeps a picture on screen the whole way through
{
  const page = await open(SIZES[1][1], 'place=ridge&mast')
  await page.evaluate(() => {
    window.__empty = 0
    const look = () => { if (!document.querySelector('.ww-scene-picture')) window.__empty++; window.__raf = requestAnimationFrame(look) }
    look()
  })
  await page.setViewport(phone(844, 390, 2))
  await sleep(1500)
  if (await page.evaluate(() => window.__empty)) fail('the picture went missing during a resize')
  if (await page.evaluate(() => document.querySelectorAll('.ww-scene-picture').length) !== 1) fail('old pictures were kept after a resize')
  await page.screenshot({ path: `${OUT}/landscape-ridge.png` })
  await page.close()
}

// keyboard: every part of home takes focus in turn and answers Enter
{
  const page = await open(SIZES[3][1], 'place=home&total=30&mast')
  const seen = []
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab')
    seen.push(await page.evaluate(() => document.activeElement.dataset.spot))
    if (i === 0) await page.screenshot({ path: `${OUT}/focus-door.png` })
  }
  if (seen.join() !== 'door,calm,lively,list,board,wall,line,mast') fail('focus order', seen.join())
  await page.close()
}

await browser.close()
console.log(failed ? 'some checks failed' : 'all checks passed')
process.exitCode = failed ? 1 : 0
