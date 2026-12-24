// Renders the sounds offline in a muted headless Chrome, writes them as WAV files and
// prints their loudness. Nothing is played. Beds get the most attention: overall level,
// any repeat, and how much they rise and fall at the speed of a breath.
//   node src/games/Windward/sound/measure.mjs <folder for the files>

import { mkdirSync, writeFileSync } from 'node:fs'
import process from 'node:process'
import puppeteer from 'puppeteer-core'
import { BEDS } from './beds.js'
import { filter, loudness, peakOf, toDb, weigh } from './dsp.js'
import { LEVELS } from './levels.js'
import { serve } from './serve.mjs'

const [, , OUT = '.'] = process.argv
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const FS = 48000
mkdirSync(OUT, { recursive: true })

const server = await serve(5405)
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('page error:', e.message))
await page.goto(`${server.url}/blank`)

// script: [[method, ...arguments]], run on a fresh engine before the render starts.
async function render(script, length, seed = 1) {
  const text = await page.evaluate(async (script, length, seed, fs) => {
    const { createEngine } = await import('/src/games/Windward/sound/engine.js')
    const { seeded } = await import('/src/games/Windward/sound/dsp.js')
    const ctx = new OfflineAudioContext(2, length * fs, fs)
    const e = createEngine(ctx, ctx.destination, seeded(seed))
    for (const [what, ...args] of script) {
      if (what === 'voice') {
        const bytes = await (await fetch(args[0])).arrayBuffer()
        const src = ctx.createBufferSource()
        src.buffer = await ctx.decodeAudioData(bytes)
        src.connect(e.voices); src.start(args[1])
        e.duck(args[1], args[1] + src.buffer.duration)
      } else e[what](...args)
    }
    e.extend(length)
    const t = performance.now()
    const b = await ctx.startRendering()
    window.took = performance.now() - t
    const both = new Float32Array(b.length * 2)
    for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); for (let i = 0; i < x.length; i++) both[i * 2 + c] = x[i] }
    const u = new Uint8Array(both.buffer)
    let s = ''
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768))
    return btoa(s)
  }, script, length, seed, FS)
  const buf = Buffer.from(text, 'base64')
  const both = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4)
  const mono = new Float32Array(both.length / 2)
  for (let i = 0; i < mono.length; i++) mono[i] = (both[2 * i] + both[2 * i + 1]) / 2
  return { both, mono, took: await page.evaluate(() => window.took) }
}

function save(name, { both }) {
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + both.byteLength, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16)
  h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(FS, 24); h.writeUInt32LE(FS * 8, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34)
  h.write('data', 36); h.writeUInt32LE(both.byteLength, 40)
  writeFileSync(`${OUT}/${name}.wav`, Buffer.concat([h, Buffer.from(both.buffer, both.byteOffset, both.byteLength)]))
}

// As the ear gets it from two speakers: both channels' weighted power, summed.
function lufs({ both }, from = 0) {
  let e = 0, n = 0
  for (let c = 0; c < 2; c++) {
    const x = new Float32Array(both.length / 2)
    for (let i = 0; i < x.length; i++) x[i] = both[2 * i + c]
    const y = weigh(x, FS)
    n = y.length - from * FS
    for (let i = from * FS; i < y.length; i++) e += y[i] * y[i]
  }
  return -0.691 + 10 * Math.log10(e / n + 1e-14)
}

// Roughly what a phone's own speaker lets through: little below 500 Hz.
function phone({ both }) {
  const out = new Float32Array(both.length)
  for (let c = 0; c < 2; c++) {
    let x = new Float32Array(both.length / 2)
    for (let i = 0; i < x.length; i++) x[i] = both[2 * i + c]
    x = filter(filter(x, FS, 'high', 500), FS, 'high', 500)
    for (let i = 0; i < x.length; i++) out[2 * i + c] = x[i]
  }
  return { both: out }
}

// Loudness every quarter second, and how much of its movement is between 4 and 30 a minute.
function sway({ mono }) {
  const y = weigh(mono, FS), hop = FS / 4, from = 10 * 4
  const v = []
  for (let i = 0; (i + 1) * hop <= y.length; i++) { let e = 0; for (let k = 0; k < hop; k++) e += y[i * hop + k] ** 2; v.push(10 * Math.log10(e / hop + 1e-14)) }
  const x = v.slice(from), mean = x.reduce((a, b) => a + b) / x.length
  let worst = 0, rate = 0
  for (let perMin = 4; perMin <= 30; perMin += 0.5) {
    let re = 0, im = 0
    x.forEach((d, i) => { const w = 2 * Math.PI * perMin / 60 * i / 4; const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / x.length); re += (d - mean) * h * Math.cos(w); im += (d - mean) * h * Math.sin(w) })
    const a = 4 * Math.hypot(re, im) / x.length
    if (2 * a > worst) { worst = 2 * a; rate = perMin }
  }
  const sorted = [...x].sort((a, b) => a - b)
  return { swing: worst, rate, range: sorted[Math.floor(x.length * 0.95)] - sorted[Math.floor(x.length * 0.05)] }
}

const row = (...cells) => console.log(cells.map((c, i) => String(c).padEnd(i ? 12 : 16)).join(''))

console.log('\nbeds: 150 s each. swing = quietest to loudest at the worst single speed from 4 to 30 a minute')
row('place', 'LUFS', 'aim', 'phone', 'swing dB', 'at a minute', '5-95% dB', 'peak dBFS', 'render x')
for (const place of Object.keys(BEDS)) {
  const r = await render([place === 'radio' ? ['radio', true, 0] : ['bed', place, 0]], 150)
  save(`bed_${place}`, r)
  const s = sway(r)
  row(place, lufs(r, 10).toFixed(1), place === 'radio' ? LEVELS.carrier : LEVELS.bed, lufs(phone(r), 10).toFixed(1), s.swing.toFixed(2), s.rate, s.range.toFixed(1), toDb(peakOf(r.both)).toFixed(1), Math.round(150000 / r.took))
}

console.log('\nbreeze, 4 s held')
for (const kind of ['in', 'out']) {
  const r = await render([['breeze', kind, 0.1], ['breeze', null, 4.1]], 7)
  save(`breeze_${kind}`, r)
  row(kind, loudness(r.mono, FS).toFixed(1), LEVELS.breeze, toDb(peakOf(r.both)).toFixed(1))
}

console.log('\nthrough the whole chain')
const once = { stamp: 1, flight: 2, string: 1.5, radioTune: 2, pin: 0.5 }
for (const name of ['cut', 'fold', 'tear', 'slide', 'pin', 'stitch', 'stamp', 'flight', 'string', 'pencil', 'traceDown', 'traceUp', 'radioSwitch', 'radioTune']) {
  const r = await render([['paper', name, 0.05]], once[name] ?? 1)
  save(name, r)
  row(name, loudness(r.mono, FS).toFixed(1), toDb(peakOf(r.both)).toFixed(1))
}
for (const name of ['in', 'pause', 'out', 'rest', 'stamp']) {
  const r = await render([['bell', name, 0.05]], 10)
  const far = await render([['bell', name, 0.05, { far: true }]], 10)
  save(`bell_${name}`, r); save(`bell_${name}_far`, far)
  row(`bell ${name}`, loudness(r.mono, FS).toFixed(1), `far ${loudness(far.mono, FS).toFixed(1)}`, toDb(peakOf(r.both)).toFixed(1))
}

console.log('\neverything at once, then with a voice')
const kite = (t) => [['bell', 'in', t + 0.5], ['bell', 'pause', t + 5.5], ['bell', 'out', t + 6], ['bell', 'rest', t + 11]]
const all = [['bed', 'relay', 0], ['radio', true, 0], ...kite(4), ['breeze', 'in', 4.5], ['breeze', null, 9.5], ['breeze', 'out', 10], ['breeze', null, 15], ['paper', 'flight', 15.4], ['tune', 17]]
const plain = await render(all, 20)
const spoken = await render([...all, ['voice', '/prototypes/windward-passages/audio/af_bella/T5_n.mp3', 5]], 20)
save('whole_kite', plain); save('whole_kite_voice', spoken)
row('no voice', lufs(plain).toFixed(1), toDb(peakOf(plain.both)).toFixed(1))
row('voice', lufs(spoken).toFixed(1), toDb(peakOf(spoken.both)).toFixed(1))
await browser.close()
server.close()
