// Plays the radio in a muted headless Chrome and listens to its output from inside the
// page: is each voice heard when its cue says, does it stop when told, what happens when
// a file will not load. Nothing reaches the speakers.
//   node src/games/Windward/listen/tools/check.mjs
// It serves the repo's own files on port 5404 while it runs, so it needs no dev server.

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const PORT = 5404
const BASE = `http://localhost:${PORT}`
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..')
const TYPES = { '.js': 'text/javascript', '.mp3': 'audio/mpeg' }
const server = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, BASE).pathname)
  const file = path.join(repo, url.startsWith('/src/') ? '' : 'public', url)
  const type = TYPES[path.extname(file)]
  const body = type && file.startsWith(repo) ? await readFile(file).catch(() => null) : null
  res.writeHead(body ? 200 : 404, { 'content-type': type ?? 'text/plain' })
  res.end(body)
})
await new Promise((done, fail) => { server.once('error', fail).listen(PORT, 'localhost', done) })
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${BASE}/src/games/Windward/listen/rules.js`)

  const got = await page.evaluate(async () => {
    const at = '/src/games/Windward/'
    const { createRadio, urlOf } = await import(`${at}listen/radio.js`)
    const { cueFor, passagesFor, clipFor, cutFor } = await import(`${at}listen/index.js`)
    const { clipIds } = await import(`${at}listen/clips.js`)
    const { TIMINGS } = await import(`${at}listen/timings.js`)
    const { RULES } = await import(`${at}core/index.js`)
    const { readAnchor } = await import(`${at}sound/clock.js`)
    const sleep = (ms) => new Promise((r) => { setTimeout(r, ms) })
    const out = {}

    // Every file loads, decodes, and is as long as timings.js says.
    const ctx = new AudioContext()
    out.files = 0
    out.off = []
    for (const clip of clipIds()) for (const voice of ['a', 'b']) {
      const buffer = await ctx.decodeAudioData(await (await fetch(urlOf(clip, voice))).arrayBuffer())
      out.files++
      if (Math.abs(buffer.duration * 1000 - TIMINGS[clip][voice][0]) > 60) out.off.push([clip, voice, buffer.duration])
    }

    // An ear on the radio's output: the card time of every block that has sound in it.
    const tap = `registerProcessor('tap', class extends AudioWorkletProcessor {
      process([input]) { const x = input[0]; let p = 0; if (x) for (const v of x) p = Math.max(p, Math.abs(v))
        this.port.postMessage([currentTime, p]); return true } })`
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([tap], { type: 'text/javascript' })))
    const ear = new AudioWorkletNode(ctx, 'tap')
    let blocks = []
    ear.port.onmessage = (e) => blocks.push(e.data)
    ear.connect(ctx.destination)
    const loud = () => blocks.filter(([, p]) => p > 0.006).map(([t]) => t)

    const radio = createRadio({ context: () => ctx, out: () => ear })
    const plan = RULES.plans.even.small
    const passages = passagesFor({ level: 5, seed: 1 })
    out.before = radio.ready(clipFor(passages[0], cutFor(plan)), 'a')
    const loading = radio.preload(passages.map((p) => clipFor(p, cutFor(plan))), 'a')
    out.waited = await radio.waitFor(clipFor(passages[0], cutFor(plan)), 'a')
    out.loaded = await loading

    // Heard on time, from the first word to the last.
    out.heard = []
    for (const slot of [0, 3]) {
      const cue = cueFor(plan, passages[slot], { voice: 'a', seed: 1, slot })
      blocks = []
      const begin = performance.now()
      const anchor = readAnchor(ctx, begin)
      const ok = radio.speak(cue, begin)
      const early = radio.speaking
      await sleep(cue.startsAt + 1000)
      const during = radio.speaking
      await sleep(cue.endsAt - cue.startsAt)
      const l = loud()
      out.heard.push({ ok, early, during, late: radio.speaking,
        first: Math.round((l[0] - anchor.ctx) * 1000 - cue.startsAt), last: Math.round((l.at(-1) - anchor.ctx) * 1000 - cue.endsAt) })
    }

    // Stop, and begin started over.
    const cue = cueFor(plan, passages[1], { voice: 'a', seed: 1, slot: 1 })
    blocks = []
    radio.speak(cue, performance.now())
    await sleep(cue.startsAt + 1500)
    const t = ctx.currentTime
    radio.fade()
    await sleep(700)
    out.afterFade = Math.round((loud().at(-1) - t) * 1000)
    radio.speak(cue, performance.now())
    await sleep(900)
    blocks = []
    const again = performance.now()
    const anchor = readAnchor(ctx, again)
    radio.speak(cue, again)
    await sleep(cue.startsAt + 600)
    out.over = Math.round((loud().find((x) => x > anchor.ctx + 0.2) - anchor.ctx) * 1000 - cue.startsAt)
    radio.fade()

    // A file that is missing, a page served in its place, no context, a sleeping context.
    const broken = createRadio({ context: ctx, fetchBytes: async () => { throw new Error('404') } })
    out.missing = [await broken.preload(['ferry.1.1'], 'a'), broken.ready('ferry.1.1', 'a'), broken.speak(cue, performance.now())]
    const html = createRadio({ context: ctx, fetchBytes: async () => new TextEncoder().encode('<!doctype html><p>not a sound').buffer })
    out.html = await html.preload(['ferry.1.1'], 'a')
    const slow = createRadio({ context: ctx, fetchBytes: () => new Promise(() => {}) })
    slow.preload(['ferry.1.1'], 'a')
    out.slow = await slow.waitFor('ferry.1.1', 'a', 100)
    const none = createRadio({ context: () => null })
    out.none = [await none.preload(['ferry.1.1'], 'a'), none.speak(cue, 0)]
    await ctx.suspend()
    out.asleep = [radio.ready('ferry.1.1', 'a'), radio.speak(cue, performance.now())]
    return out
  })

  console.log(JSON.stringify(got, null, 1))
  assert.deepEqual(got.off, [])
  assert.equal(got.before, false)
  assert.equal(got.waited, true)
  assert.ok(Object.values(got.loaded).every(Boolean))
  for (const h of got.heard) {
    assert.deepEqual([h.ok, h.early, h.during], [true, false, true])
    assert.ok(Math.abs(h.first) < 40 && Math.abs(h.last) < 60, JSON.stringify(h))
  }
  assert.ok(got.afterFade < 220, `still sounding ${got.afterFade} ms after a stop`)
  assert.ok(Math.abs(got.over) < 40, `after starting over: ${got.over} ms`)
  assert.deepEqual(got.missing, [{ 'ferry.1.1': false }, false, false])
  assert.deepEqual(got.html, { 'ferry.1.1': false })
  assert.equal(got.slow, false)
  assert.deepEqual(got.none, [{ 'ferry.1.1': false }, false])
  assert.deepEqual(got.asleep, [false, false])
  assert.deepEqual(errors, [])
  console.log(`ok: ${got.files} files, on time`)
} finally {
  await browser.close()
  server.close()
}
