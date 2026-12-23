// Plays the controls test in a muted headless Chrome with real touches and keys, then
// checks the copied results against what was played. In real time: about ten minutes.
//   node src/games/Windward/controlsTest/playthrough.mjs <url> <folder for screenshots> [full|keys|exits]
// Needs a dev server at <url>, e.g. http://localhost:5173

import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import process from 'node:process'
import puppeteer from 'puppeteer-core'
import { replayRound } from '../core/index.js'
import { fromCopy } from './results.js'

const [, , URL_BASE = 'http://localhost:5173', SHOTS = '.', ONLY] = process.argv
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
mkdirSync(SHOTS, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)))

async function open(browser, path, { touch }) {
  const page = await browser.newPage()
  await page.setViewport(touch
    ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { width: 1280, height: 800 })
  const errors = []
  const requests = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', (r) => { if (!r.url().startsWith(URL_BASE) && !/^(data|blob):/.test(r.url())) requests.push(r.url()) })
  await page.goto(`${URL_BASE}/dev/windward-controls${path}`)
  await page.waitForSelector('[data-screen]')
  const cdp = await page.createCDPSession()
  const at = async (sel) => {
    const box = await (await page.waitForSelector(sel, { visible: true })).boundingBox()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const points = new Map()
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...points.values()] })
  const finger = {
    down: async (sel, id = 1) => { points.set(id, { ...(await at(sel)), id }); await send('touchStart') },
    up: async (id = 1) => { points.delete(id); await send('touchEnd') },
    cancel: async () => { points.clear(); await send('touchCancel') },
  }
  const press = {
    begin: touch ? async () => { await finger.down('[data-begin]', 9); const t = performance.now(); await sleep(50); await finger.up(9); return t }
      : async () => { await page.keyboard.down('Enter'); const t = performance.now(); await page.keyboard.up('Enter'); return t },
    down: touch ? (pad) => finger.down(`[data-pad="${pad}"]`) : (pad) => page.keyboard.down(KEY[pad]),
    up: touch ? () => finger.up() : (pad) => page.keyboard.up(KEY[pad]),
  }
  const click = async (text) => {
    const found = await page.evaluateHandle((t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t && b.getClientRects().length), text)
    assert.ok(found.asElement(), `a button that says "${text}"`)
    if (touch) await found.asElement().tap(); else await found.asElement().click()
    await sleep(120)
  }
  const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png` })
  const screen = () => page.$eval('main', (m) => m.dataset.screen ?? 'play')
  return { page, errors, requests, finger, press, click, shot, screen, cdp }
}
const KEY = { in: 'ArrowUp', out: 'ArrowDown', one: 'Space' }

// One kite: [rest, in, pause, out], with an optional lift in the middle of the in-breath.
async function kite(ui, control, [rest, i, pause, out], { lift = 0, midway } = {}) {
  const [a, b] = control === 'one' ? ['one', 'one'] : ['in', 'out']
  const t0 = await ui.press.begin()
  let at = rest
  const until = (ms) => sleep(t0 + ms - performance.now())
  await until(at); await ui.press.down(a)
  if (lift) {
    await until(at + i / 2); await ui.press.up(a)
    await until(at + i / 2 + lift); await ui.press.down(a)
  }
  if (midway) { await until(at + i / 2); await midway() }
  await until(at += i); await ui.press.up(a)
  await until(at += pause); await ui.press.down(b)
  await until(at += out); await ui.press.up(b)
}

const near = (got, want, what) => assert.ok(Math.abs(got - want) <= 60, `${what}: played ${want}, recorded ${got}`)

async function toRound(ui, name, { wait = false } = {}) {
  await ui.page.waitForSelector(`[data-screen="card-${name}"]`, { timeout: 15000 })
  if (wait) {
    await ui.page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'start'), { timeout: 25000 })
    await ui.click('start')
  } else await ui.click((await ui.page.$$eval('button', (bs) => bs.map((b) => b.textContent))).includes('start') ? 'start' : 'skip the wait')
  await ui.page.waitForSelector('.wct-play')
}
async function flyRound(ui, control, plan, opts = {}) {
  for (let n = 0; n < 6; n++) {
    await sleep(700)
    await kite(ui, control, plan[n % plan.length], { midway: n === 1 && opts.shot ? () => ui.shot(opts.shot) : undefined, lift: opts.lifts?.[n] })
    await sleep(500)
  }
}
async function choose(ui, label) {
  await ui.page.waitForSelector('[data-screen="question"]', { timeout: 15000 })
  await ui.page.evaluate((l) => [...document.querySelectorAll('label')].find((x) => x.textContent.trim() === l).click(), label)
  await ui.click('next')
}
async function results(ui) {
  await ui.page.waitForSelector('[data-screen="end"]', { timeout: 15000 })
  await ui.page.evaluate(() => { window.copiedText = null; navigator.clipboard.writeText = async (t) => { window.copiedText = t } })
  await ui.click('copy results')
  return ui.page.evaluate(() => window.copiedText)
}
function check(text, played) {
  const run = fromCopy(text)
  assert.equal(run.rounds.length, played.length)
  run.rounds.forEach((r, i) => {
    const p = played[i]
    assert.deepEqual([r.control, r.spec.kind, r.spec.row, r.endedBy], [p.control, p.kind, p.row, 'flown'])
    const live = replayRound(r)
    live.kites.forEach((k, n) => {
      if (p.lifts?.[n]) return
      const want = p.plan[n % p.plan.length]
      ;['rest', 'in', 'pause', 'out'].forEach((part, j) => near(k[part], want[j], `round ${i + 1} kite ${n + 1} ${part}`))
    })
    if (p.met !== undefined) assert.equal(live.kites.filter((k) => k.success).length, p.met, `round ${i + 1} met`)
  })
  return run
}

// ── the whole sequence, both controls, by touch ──
async function full(browser) {
  const ui = await open(browser, '?order=ab', { touch: true })
  await ui.shot('01-intro')
  await ui.click('start')
  const own = [[500, 1800, 200, 1900]]                 // 4.4 s: the small size
  const even = [[500, 3000, 500, 3000], [600, 3300, 400, 2800]]
  const square = [[2000, 2000, 2000, 2000], [2000, 2000, 2000, 2000], [2000, 2000, 3000, 2000]] // every third is off
  const tail = [[500, 2400, 500, 3800], [500, 2400, 500, 3800], [500, 2400, 500, 2600]]
  const played = []
  for (const control of ['two', 'one']) {
    await ui.shot(`02-how-${control}`)
    await ui.click('next')
    await toRound(ui, 'own kite')
    await flyRound(ui, control, own, { shot: `03-own-${control}` })
    played.push({ control, kind: 'own', plan: own })
    await ui.page.waitForSelector('[data-screen="card-even kite"]', { timeout: 15000 })
    await ui.shot(`04-card-${control}`)
    await toRound(ui, 'even kite', { wait: control === 'two' })
    const lifts = { 3: 150 }
    await flyRound(ui, control, even, { shot: `05-even-${control}`, lifts })
    played.push({ control, kind: 'plan', row: 'even', plan: even, lifts, met: control === 'two' ? 6 : 5 })
    await toRound(ui, 'square sail')
    await flyRound(ui, control, square, { shot: `06-square-${control}` })
    played.push({ control, kind: 'plan', row: 'square', plan: square, met: 4 })
    await ui.page.waitForSelector('[data-screen="question"]', { timeout: 15000 })
    await ui.shot(`07-fit-${control}`)
    await choose(ui, control === 'two' ? 'very much' : 'prefer not to answer')
  }
  await ui.shot('08-prefer')
  await choose(ui, 'one button')
  await toRound(ui, 'long tail')
  await flyRound(ui, 'one', tail, { shot: '09-tail' })
  played.push({ control: 'one', kind: 'rule', row: 'longTail', plan: tail, met: 4 })
  await toRound(ui, 'even kite, by heart')
  await ui.shot('10-heart-before')
  await ui.press.begin()
  await sleep(2500)
  await ui.shot('11-heart-watching')
  await ui.page.waitForFunction(() => document.querySelector('[data-begin]').textContent === 'begin', { timeout: 10000 })
  await flyRound(ui, 'one', even, { shot: '12-heart' })
  played.push({ control: 'one', kind: 'heart', row: 'even', plan: even, met: 6 })
  const text = await results(ui)
  await ui.page.screenshot({ path: `${SHOTS}/13-end.png`, fullPage: true })
  const run = check(text, played)
  assert.equal(run.size, 'small')
  assert.deepEqual(run.answers, { two: 5, one: 'skip', prefer: 'one' })
  assert.deepEqual([run.device, run.screen, run.order, run.quick], ['phone', [390, 844], 'ab', false])
  assert.ok(run.rounds.every((r) => r.by === 'touch'))
  const lost = (r, rule) => replayRound(r, rule).kites.filter((k) => k.flags.pauseLost).length
  assert.deepEqual(['twoPads', 'oneButtonOrder', 'oneButton300'].map((rule) => lost(run.rounds[0], rule)), [0, 0, 6])
  assert.deepEqual([lost(run.rounds[3], 'oneButtonOrder'), lost(run.rounds[3], 'oneButton300')], [0, 6])
  assert.equal(replayRound(run.rounds[4]).kites[3].flags.splitBreath, 1)
  return report('full sequence, touch, 390 x 844', ui, text)
}

// ── the short one, by keyboard, at full size ──
async function keys(browser) {
  const ui = await open(browser, '?order=ba&quick=1', { touch: false })
  await ui.click('start')
  const own = [[600, 2500, 400, 2600]]
  const even = [[500, 5000, 500, 5000]]
  const played = []
  for (const control of ['one', 'two']) {
    await ui.click('next')
    await toRound(ui, 'own kite')
    await flyRound(ui, control, own)
    played.push({ control, kind: 'own', plan: own })
    await toRound(ui, 'even kite')
    await flyRound(ui, control, even, { shot: `20-keys-${control}` })
    played.push({ control, kind: 'plan', row: 'even', plan: even, met: 6 })
    await choose(ui, 'completely')
  }
  await choose(ui, 'no difference')
  const text = await results(ui)
  const run = check(text, played)
  assert.deepEqual([run.size, run.device, run.quick], ['full', 'computer', true])
  assert.ok(run.rounds.every((r) => r.by === 'keys'))
  return report('short sequence, keyboard, 1280 x 800', ui, text)
}

// ── stop, a hidden page, a touch taken away, a reload, dizzy ──
async function exits(browser) {
  const ui = await open(browser, '?order=ab', { touch: true })
  await ui.click('start'); await ui.click('next'); await toRound(ui, 'own kite')
  const own = [500, 2700, 400, 2800]
  await kite(ui, 'two', own); await sleep(500)
  // stop in the middle of an out-breath
  await ui.press.begin(); await sleep(500); await ui.press.down('in'); await sleep(1500); await ui.press.up('in')
  await sleep(300); await ui.press.down('out'); await sleep(800)
  await ui.finger.down('.wct-exit', 5); await ui.finger.up(5); await ui.finger.up(1); await sleep(300)
  assert.ok(await ui.page.$('dialog[open]'), 'the stop panel')
  assert.equal(await ui.page.evaluate(() => document.activeElement.textContent), 'dizzy or short of air')
  await ui.shot('30-stop')
  await ui.click('carry on')
  // the page is hidden in the middle of an in-breath
  await ui.press.begin(); await sleep(500); await ui.press.down('in'); await sleep(800)
  await ui.page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'hidden', { value: false, configurable: true })
  })
  await ui.press.up('in'); await sleep(200)
  await ui.click('carry on')
  // the phone takes a touch away
  await ui.press.begin(); await sleep(500); await ui.press.down('in'); await sleep(2000); await ui.finger.cancel()
  await sleep(300); await ui.press.down('out'); await sleep(2000); await ui.press.up('out'); await sleep(600)
  // a reload in the middle of the round
  await ui.page.reload(); await ui.page.waitForSelector('[data-screen="intro"]')
  await ui.shot('31-carry-on')
  await ui.click('carry on with it')
  await toRound(ui, 'own kite')
  await flyRound(ui, 'two', [own])
  await toRound(ui, 'even kite')
  await ui.press.begin(); await sleep(500); await ui.press.down('in'); await sleep(1500)
  await ui.click('dizzy or short of air')
  await ui.finger.up(1)
  await ui.shot('32-dizzy')
  // another reload: only the results are left
  await ui.page.reload(); await ui.page.waitForSelector('[data-screen="intro"]')
  await ui.click('show them')
  const text = await results(ui)
  await ui.shot('33-end-early')
  const run = fromCopy(text)
  assert.deepEqual(run.rounds.map((r) => r.endedBy), ['reload', 'flown', 'dizzy'])
  const first = replayRound(run.rounds[0]).kites
  assert.deepEqual(first.map((k) => [k.ended, k.scored]), [['flown', true], ['stop', false], ['hidden', false], ['flown', true]])
  assert.equal(first[3].flags.cancelled, 1)
  assert.equal(replayRound(run.rounds[2]).kites[0].ended, 'dizzy')
  await ui.click('clear the results')
  assert.equal(await ui.page.evaluate(() => localStorage.getItem('breath-controls-test')), null)
  return report('stop, hidden, cancelled touch, reload, dizzy, clear', ui, text)
}

function report(name, ui, text) {
  assert.deepEqual(ui.errors.filter((e) => !/Failed to load resource|ERR_CONNECTION/.test(e)), [])
  console.log(`ok   ${name}\n     copied text: ${text.length} characters\n     requests off this server: ${JSON.stringify([...new Set(ui.requests)])}`)
}

const parts = { full, keys, exits }
const wanted = ONLY ? [ONLY] : Object.keys(parts)
// A browser each, side by side.
const done = await Promise.allSettled(wanted.map(async (name) => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] })
  try { await parts[name](browser) } catch (e) {
    const page = (await browser.pages()).at(-1)
    await page.screenshot({ path: `${SHOTS}/failed-${name}.png` })
    console.log(await page.evaluate(() => `${document.querySelector('main')?.innerText}\n${localStorage.getItem('breath-controls-test')}`))
    throw e
  } finally { await browser.close() }
}))
done.forEach((d, i) => { if (d.status === 'rejected') { console.log(`FAIL ${wanted[i]}: ${d.reason.stack}`); process.exitCode = 1 } })
