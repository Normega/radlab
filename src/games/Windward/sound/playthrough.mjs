// Presses its way down the listening page in a muted headless Chrome, recording what would
// have come out of the speaker, and checks it. Nothing is played aloud. About three minutes.
//   node src/games/Windward/sound/playthrough.mjs <address of the page> <folder for screenshots>

import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import process from 'node:process'
import puppeteer from 'puppeteer-core'

const [, , PAGE = 'http://localhost:5405/dev/windward-sounds', SHOTS = '.'] = process.argv
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
mkdirSync(SHOTS, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] })
const page = await browser.newPage()
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const errors = [], outside = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location()?.url)) errors.push(`${m.text()} ${m.location()?.url ?? ''}`) })
page.on('request', (r) => { if (!r.url().startsWith(new URL(PAGE).origin) && !/^(data|blob):/.test(r.url())) outside.push(r.url()) })

// Listens in on whatever reaches the speaker, and counts what starts and what ends.
await page.evaluateOnNewDocument(() => {
  const seen = window.seen = { cards: 0, starts: [], ended: 0, blocks: [] }
  const Real = window.AudioContext
  window.AudioContext = class extends Real { constructor(o) { super(o); seen.cards++; seen.card = this } }
  const { start } = AudioBufferSourceNode.prototype
  AudioBufferSourceNode.prototype.start = function (at = 0, ...rest) {
    seen.starts.push({ at, now: this.context.currentTime, perf: performance.now(), s: this.buffer.duration })
    this.addEventListener('ended', () => { seen.ended++ })
    return start.call(this, at, ...rest)
  }
  const { connect } = AudioNode.prototype
  const ears = new WeakMap()
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to === this.context.destination && !(this instanceof ScriptProcessorNode)) {
      if (!ears.has(this.context)) {
        const ear = this.context.createScriptProcessor(4096, 1, 1)
        ear.onaudioprocess = (e) => seen.blocks.push({ at: e.playbackTime, x: e.inputBuffer.getChannelData(0).slice() })
        ears.set(this.context, ear)
        connect.call(ear, this.context.destination)
      }
      connect.call(this, ears.get(this.context))
    }
    return connect.call(this, to, ...rest)
  }
})
await page.goto(PAGE)
await page.waitForSelector('[data-sound]')
await sleep(500)
const seen = (fn, ...args) => page.evaluate(fn, ...args)
const tap = async (sel) => { const el = await page.waitForSelector(sel); await el.evaluate((n) => n.scrollIntoView({ block: 'center' })); await el.tap() }
await page.screenshot({ path: `${SHOTS}/sheet_390.png`, fullPage: true })

assert.equal(await seen(() => window.seen.cards), 0, 'no card before a press')

// Each sound: something reaches the speaker, quietly, and it stops by itself.
const names = await page.$$eval('[data-sound]', (b) => b.map((n) => n.dataset.sound))
for (const name of names) {
  await tap('[data-stop]')
  await sleep(500)
  await seen(() => { window.seen.blocks.length = 0 })
  await tap(`[data-sound="${name}"]`)
  await sleep(900)
  const peak = await seen(() => window.seen.blocks.reduce((p, b) => b.x.reduce((q, v) => Math.max(q, Math.abs(v)), p), 0))
  assert.ok(peak > 0.003 && peak < 0.2, `${name} peaks at ${peak}`)
}
assert.equal(await seen(() => window.seen.cards), 1, 'one card for the page')
await tap('[data-stop]')
await sleep(1500)

// A whole kite: the bells against the plan, from what came out.
await seen(() => { window.seen.blocks.length = 0; window.seen.starts.length = 0 })
await tap('[data-demo="bells"]')
await sleep(3000)
await page.screenshot({ path: `${SHOTS}/sheet_kite_390.png` })
await sleep(9500)
const rung = await seen(() => window.seen.starts.filter((s) => s.s === 8))
await seen(() => { window.seen.kept = window.seen.blocks.slice() })
const gaps = rung.slice(1).map((r, i) => (r.at - rung[i].at) * 1000)
console.log('bells asked for, ms apart:', gaps.map((g) => g.toFixed(3)).join(', '), '(plan: 4000, 500, 4000)')
;[4000, 500, 4000].forEach((want, i) => assert.ok(Math.abs(gaps[i] - want) < 0.01))
// The recorder runs behind the card. A single sample at a known moment says by how much.
await sleep(9000)
const behind = await seen(async () => {
  const { card, blocks } = window.seen
  blocks.length = 0
  const b = card.createBuffer(1, 1, card.sampleRate), src = card.createBufferSource()
  b.getChannelData(0)[0] = 0.5
  src.buffer = b
  src.connect(card.destination)
  const at = Math.round((card.currentTime + 0.3) * card.sampleRate) / card.sampleRate
  const kept = window.seen.kept
  src.start(at)
  await new Promise((r) => setTimeout(r, 1200))
  const from = blocks[0].at, x = blocks.flatMap((k) => Array.from(k.x))
  const i = x.findIndex((v) => Math.abs(v) > 0.3)
  blocks.splice(0, blocks.length, ...kept)
  return from + i / card.sampleRate - at
})
console.log('the recorder runs', (behind * 1000).toFixed(1), 'ms behind')
const onset = await seen((behind) => {
  const { blocks, starts, card } = window.seen
  const first = starts.find((s) => s.s === 8)
  const from = blocks[0].at, fs = card.sampleRate
  const x = blocks.flatMap((b) => Array.from(b.x))
  // When the 294 Hz of the in bell first shows above the breeze-free quiet before it.
  const w = 512
  for (let i = Math.round((first.at - from) * fs); i + w < x.length; i += 48) {
    let e = 0
    for (let k = 0; k < w; k++) e += x[i + k] ** 2
    if (Math.sqrt(e / w) > 0.002) return (from + (i + w) / fs - behind - first.at) * 1000
  }
  return null
}, behind)
console.log('the first bell is up', onset?.toFixed(1), 'ms after it was asked to start')
assert.ok(onset > 0 && onset < 60)

// Stop in the middle: nothing is left ringing.
await tap('[data-demo="bells"]')
await sleep(1600)
await tap('[data-stop]')
await sleep(1800)          // the echo's last trace
await seen(() => { window.seen.blocks.length = 0 })
await sleep(6000)
const after = await seen(() => window.seen.blocks.reduce((p, b) => b.x.reduce((q, v) => Math.max(q, Math.abs(v)), p), 0))
console.log('loudest sample in the six seconds after stop:', after)
assert.ok(after < 0.0005)

// The voice demo, with the bed, the set and a recording.
await seen(() => { window.seen.blocks.length = 0; window.seen.starts.length = 0 })
await tap('[data-demo="voice"]')
await sleep(15500)
const voiced = await seen(() => window.seen.starts.some((s) => s.s > 8.05 && s.s < 12))
assert.ok(voiced, 'the recording started')
const top = await seen(() => window.seen.blocks.reduce((p, b) => b.x.reduce((q, v) => Math.max(q, Math.abs(v)), p), 0))
console.log('peak with a voice:', top.toFixed(3))
assert.ok(top < 1)

// Beds, one after another, then away. How hard the page works while one plays.
await tap('[data-stop]')
await tap('[data-bed="hut"]')
await sleep(6000)
const m0 = await page.metrics()
await sleep(10000)
const m1 = await page.metrics()
console.log('page thread with a bed playing:', ((m1.TaskDuration - m0.TaskDuration) * 10).toFixed(1), '% (this includes the recorder)')
await tap('[data-bed="ridge"]')
await sleep(3000)
await tap('[data-stop]')
await sleep(35000)
const rest = await seen(() => ({ state: window.seen.card.state, started: window.seen.starts.length }))
console.log('half a minute after the last sound the card is', rest.state)
assert.equal(rest.state, 'suspended')
await tap('[data-sound="cut"]')
await sleep(400)
assert.equal(await seen(() => window.seen.card.state), 'running', 'and it wakes for the next one')

for (const [w, h] of [[360, 640], [1280, 800]]) {
  await page.setViewport({ width: w, height: h })
  await sleep(300)
  assert.ok(await seen(() => document.documentElement.scrollWidth <= window.innerWidth), `no sideways scroll at ${w}`)
  await seen(() => window.scrollTo(0, 0))
  await page.screenshot({ path: `${SHOTS}/sheet_${w}.png`, fullPage: w === 1280 })
}
const small = await page.$$eval('button', (b) => b.filter((n) => n.getBoundingClientRect().height < 48).map((n) => n.textContent))
assert.deepEqual(small, [])
assert.deepEqual(errors, [])
assert.deepEqual(outside, [])
console.log('all checks passed')
await browser.close()
