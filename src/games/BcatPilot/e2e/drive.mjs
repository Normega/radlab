// The scanner pilot in a real headless Chrome. Not part of `npm test`: it needs a running dev server with Supabase
// pointed at nowhere (see BcatThreshold/e2e/drive.mjs):
//   VITE_SUPABASE_URL=http://127.0.0.1:9 VITE_SUPABASE_ANON_KEY=offline npx vite --port 5199 --strictPort
//   node src/games/BcatPilot/e2e/drive.mjs <outDir> <session 1|2> <guess|strict> <demo|full>
// A scripted participant holds W and S in time, answers (right on 3 of 4 changes), and rates confidence. Every request
// to another host is refused, so nothing can be sent anywhere. `full` runs in real time and reports the minutes.
import puppeteer from 'puppeteer-core'
import fs from 'node:fs'

const [out, session, group, length] = [process.argv[2], process.argv[3] || '1', process.argv[4] || 'strict', process.argv[5] || 'demo']
const BASE = process.env.BCAT_BASE || 'http://localhost:5199'
const CHROME = process.env.CHROME || '/usr/bin/google-chrome'
const sleep = ms => new Promise(r => setTimeout(r, ms))
fs.mkdirSync(out, { recursive: true })
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, userDataDir: process.env.PROFILE || undefined,
  args: ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost', '--window-size=1280,800', '--autoplay-policy=no-user-gesture-required'] })
const page = await browser.newPage()
await page.setViewport({ width: 1280, height: 800 })
const problems = [], blocked = []
await page.setRequestInterception(true)
page.on('request', r => { const u = new URL(r.url()); if (['localhost', '127.0.0.1'].includes(u.hostname) || ['data:', 'blob:'].includes(u.protocol)) r.continue(); else { blocked.push(u.hostname); r.abort() } })
page.on('pageerror', e => problems.push(e.message))
page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|fonts/.test(m.text())) problems.push(m.text()) })
await page.goto(`${BASE}/dev/bcat-threshold?step=bcat_pilot_${session}&instruction=${group}&circle=2${length === 'demo' ? '&demo=1' : ''}`, { waitUntil: 'domcontentloaded' })
const ui = () => page.evaluate(() => (window.__bcatPilot ? { ...window.__bcatPilot.ui, now: performance.now() } : null))
const shots = new Set(), pages = [], waits = []
const shot = async id => { if (!shots.has(id)) { shots.add(id); await page.screenshot({ path: `${out}/s${session}_${group}_${String(shots.size).padStart(2, '0')}_${id}.png` }) } }
const t0 = Date.now()
let held = null, last = null, nChange = 0, waitFrom = null, status = null
const hold = async k => { if (k === held) return; if (held) await page.keyboard.up(held); held = k; if (k) await page.keyboard.down(k) }
while (Date.now() - t0 < 60 * 60000) {
  const u = await ui()
  if (!u) { await sleep(50); continue }
  const key = `${u.what}:${u.id ?? ''}:${u.at}`
  if (u.what === 'done' || u.what === 'error') { status = u.status || `error: ${u.message}`; break }
  if (u.what === 'circle') {
    const t = u.now - u.t0 - 150
    let from = 1500, k = null
    for (const d of u.durs) { const ms = d * 1000; if (t >= from && t < from + ms) k = t < from + ms / 2 ? 'w' : 's'; from += ms }
    if (t > 3000 && t < 3200) await shot('circle')
    await hold(k)
  } else if (u.what === 'wait') { await hold(null); if (key !== last) waitFrom = u.at; await shot('wait')
  } else if (key !== last) {
    await hold(null)
    if (u.what === 'page') {
      await sleep(length === 'demo' ? 400 : 4000)
      pages.push(u.id); await shot(`page_${u.id}`); await page.keyboard.press('Space')
    } else if (u.what === 'question') {
      if (waitFrom) { waits.push(u.at - waitFrom); waitFrom = null }
      await sleep(length === 'demo' ? 200 : 900); await shot('question')
      const change = u.cell !== 'no_change'; if (change) nChange++
      await page.keyboard.press(!change || nChange % 4 === 0 ? 'ArrowUp' : u.cell === 'speeding' ? 'ArrowRight' : 'ArrowLeft')
    } else if (u.what === 'confidence') { await sleep(length === 'demo' ? 200 : 900); await shot('confidence'); await page.keyboard.press('3') }
  }
  last = key
  await sleep(15)
}
await sleep(500); await shot('done')
const text = await page.evaluate(() => document.querySelector('.bt-readout')?.textContent ?? null)
const report = { session, group, length, status, minutes: +((Date.now() - t0) / 60000).toFixed(1), pages, summary: text && JSON.parse(text), problems, blocked: [...new Set(blocked)], waits_ms: waits.map(Math.round) }
fs.writeFileSync(`${out}/s${session}_${group}_${length}.json`, JSON.stringify(report, null, 1))
console.log(JSON.stringify(report))
await browser.close()
