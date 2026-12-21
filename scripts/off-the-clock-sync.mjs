#!/usr/bin/env node
// Measures whether what you see in Off the clock lands on what you hear. Run it after ANY change to the game:
//
//   npm run sync:off-the-clock            (checks both versions)
//
// It plays the real page in Chrome, listens to the sound the page actually produces, watches what it actually
// draws, and reports how far each visual landing is from the beat you hear. It does not trust the game's own clock:
// beats come from kick-drum onsets in the recorded audio, and landings from the shapes drawn on the canvas.
// Exits 1 if anything is off the beat. The rules themselves are unit-tested in src/lib/offTheClockSync.test.mjs (CI).
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

const FILE = process.argv[2] || 'public/prototypes/off-the-clock.html'
// optional extra query, e.g. song=0: a song whose kick sits on every beat, so each landing has a kick to be measured against
const EXTRA = process.argv[3] ? `&${process.argv[3]}` : ''
const MAX_MEAN = 30, MAX_SPREAD = 30 // ms. Under about 40 ms sound and picture read as one event.
const CHROME = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium-1243/chrome-linux/chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p))
if (!CHROME) { console.error('Chrome not found. Set CHROME_PATH.'); process.exit(2) }

const server = createServer(async (_, res) => { res.setHeader('content-type', 'text/html'); res.end(await readFile(FILE)) }).listen(0)
const url = `http://localhost:${server.address().port}/?dev${EXTRA}`
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
const page = await browser.newPage()
await page.setViewport({ width: 390, height: 760 })
await page.evaluateOnNewDocument(() => {
  const M = (window.__m = { kicks: [], moves: [], ring: [], foes: [], pose: [], frames: 0 })
  const tap = `class K extends AudioWorkletProcessor{constructor(){super();this.l=0;this.last=-1}
    process(i){const c=i[0][0];if(!c)return true;for(let n=0;n<c.length;n++){this.l+=(c[n]-this.l)*.03;const a=Math.abs(this.l);
if(a>.1){const t=currentTime+n/sampleRate;if(t-this.last>.15)this.port.postMessage(t);this.last=t}}return true}};registerProcessor('kick',K)`
  const make = AudioContext.prototype.createDynamicsCompressor
  BaseAudioContext.prototype.createDynamicsCompressor = function () {
    const node = make.call(this), ac = this
    ac.audioWorklet.addModule(URL.createObjectURL(new Blob([tap], { type: 'text/javascript' }))).then(() => {
      const w = new AudioWorkletNode(ac, 'kick'); node.connect(w); M.ready = 1
      // context time -> the moment it leaves the speaker, on the same clock as the pictures
      w.port.onmessage = e => { const s = ac.getOutputTimestamp(); M.kicks.push(s.performanceTime + (e.data - s.contextTime) * 1000); M.latency = ac.outputLatency }
    })
    return node
  }
  const P = CanvasRenderingContext2D.prototype, E = P.ellipse, TR = P.translate, ARC = P.arc
  let sh = null, frame = 0
  const raf = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = f => raf(t => { frame = performance.now(); M.frames++; f(t) })
  P.ellipse = function (x, y, a, b, ...r) {
    if (Math.abs(b / a - 0.28 / 0.9) < 0.002) sh = { x, y, a }                                   // an enemy's shadow
    if (Math.abs(b / a - 0.095 / 0.077) < 0.002 && a > 5.5) M.pose.push([frame, y / a])           // the dancer's head
    return E.call(this, x, y, a, b, ...r)
  }
  P.translate = function (x, y) { if (sh) { M.foes.push([frame, Math.round(sh.a * 10), sh.x, (sh.y - sh.a - y) / sh.a]); sh = null } return TR.call(this, x, y) }
  P.arc = function (x, y, r, ...q) { if (this.lineWidth > 9.5 && this.lineWidth < 13.5 && ['#120607', '#0d0c10'].includes(this.strokeStyle)) M.ring.push([frame, r]); return ARC.call(this, x, y, r, ...q) }
})
const errors = []
page.on('pageerror', e => errors.push(e.message))
await page.goto(url)
await page.click('#start')
await page.waitForFunction('window.__m.ready', { timeout: 10000 })
await page.evaluate(() => { const S = __t.S; S.taught = true; __t.jump(1); for (const k in __m) if (Array.isArray(__m[k])) __m[k] = [] ; S.hurtFoe = () => {}; setInterval(() => { S.inv = 9 }, 50) }) // nobody gets hurt, so nothing disturbs the poses
await new Promise(r => setTimeout(r, 1500))
await page.evaluate(() => { for (const k of ['kicks', 'ring', 'foes', 'pose']) __m[k].length = 0; __m.frames = 0 })
await new Promise(r => setTimeout(r, 13000))
const m = await page.evaluate('window.__m')
await browser.close(); server.close()

// Landings, each read from what was drawn
const near = t => m.kicks.reduce((a, k) => (Math.abs(k - t) < Math.abs(a - t) ? k : a), Infinity)
const ring = m.ring.filter(([t, r], i) => m.ring[i + 1] && m.ring[i + 1][1] > r * 1.6).map(([t], i, a) => (t + m.ring.find(q => q[0] > t)[0]) / 2) // closes, then reopens
const lands = []
const byT = [...new Set(m.foes.map(f => f[0]))].map(t => [t, Math.max(...m.foes.filter(f => f[0] === t).map(f => f[3]))])
for (let i = 1; i < byT.length; i++) if (byT[i][1] < 0.02 && byT[i - 1][1] >= 0.02) lands.push((byT[i][0] + byT[i - 1][0]) / 2)
const poses = []
const still = (a, b) => Math.abs(a - b) < 0.012
for (let i = 4; i < m.pose.length - 4; i++) { const y = m.pose.map(p => p[1]); if (still(y[i], y[i + 3]) && !still(y[i], y[i - 2]) && !(poses.length && m.pose[i][0] - poses.at(-1) < 200)) poses.push(m.pose[i][0]) }

let bad = errors.length > 0
console.log(`${FILE}\nkicks heard ${m.kicks.length}, frames ${m.frames}, reported sound delay ${Math.round((m.latency || 0) * 1000)} ms`)
for (const [name, list] of [['timing ring closes', ring], ['enemies land', lands], ['dancer hits the pose', poses]]) {
  const d = list.map(t => t - near(t)).filter(Number.isFinite), mean = d.reduce((a, b) => a + b, 0) / d.length, sd = Math.sqrt(d.reduce((a, b) => a + (b - mean) ** 2, 0) / d.length)
  const ok = d.length >= 8 && Math.abs(mean) <= MAX_MEAN && sd <= MAX_SPREAD
  if (!ok) bad = true
  console.log(`${ok ? 'ok  ' : 'OFF '} ${name.padEnd(22)} ${d.length ? `${mean >= 0 ? '+' : ''}${mean.toFixed(0)} ms from the beat you hear (spread ${sd.toFixed(0)}, n ${d.length})` : 'nothing measured'}`)
}
if (errors.length) console.log('page errors:', errors)
process.exit(bad ? 1 : 0)
