// Plays the controls test in a muted headless Chrome with real touches and keys, then
// checks the copied results against what was played. In real time: about ten minutes.
//   node src/games/Windward/controlsTest/playthrough.mjs <url> <folder for screenshots> [full|keys|exits|dizzy]
// Needs a dev server at <url>, e.g. http://localhost:5173

import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import process from 'node:process'
import puppeteer from 'puppeteer-core'
import { replayRound } from '../core/index.js'
import { CONTROL, END, FIT, PREFER } from './copy.js'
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
    // Slides a finger that is already down onto something else, in ten steps.
    slide: async (sel, id = 1) => {
      const from = points.get(id)
      const to = await at(sel)
      for (let n = 1; n <= 10; n++) {
        points.set(id, { x: from.x + (to.x - from.x) * n / 10, y: from.y + (to.y - from.y) * n / 10, id })
        await send('touchMove')
      }
    },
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

const buttons = (ui) => ui.page.$$eval('button', (bs) => bs.map((b) => b.textContent))
async function toRound(ui, name, { wait = false } = {}) {
  await ui.page.waitForSelector(`[data-screen="card-${name}"]`, { timeout: 15000 })
  assert.deepEqual((await buttons(ui)).slice(0, 2), ['stop', 'dizzy or short of air'])
  if (wait) await ui.page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'start'), { timeout: 25000 })
  await ui.click((await buttons(ui)).includes('start') ? 'start' : 'skip the wait')
  await ui.page.waitForSelector('.wct-play')
}
// gap: from the out-breath being let go to the next begin
async function flyRound(ui, control, plan, { gap = 700, shot, lifts } = {}) {
  await sleep(700)
  for (let n = 0; n < 6; n++) {
    await kite(ui, control, plan[n % plan.length], { midway: n === 1 && shot ? () => ui.shot(shot) : undefined, lift: lifts?.[n] })
    if (n < 5) await sleep(gap)
  }
}
async function choose(ui, label) {
  await ui.page.waitForSelector('[data-screen="question"]', { timeout: 15000 })
  assert.deepEqual((await buttons(ui)).slice(0, 2), ['stop', 'dizzy or short of air'])
  await ui.page.evaluate((l) => [...document.querySelectorAll('label')].find((x) => x.textContent.trim() === l).click(), label)
  await ui.click('next')
}
async function results(ui) {
  await ui.page.waitForSelector('[data-screen="end"]', { timeout: 15000 })
  await ui.page.evaluate(() => { window.copiedText = null; navigator.clipboard.writeText = async (t) => { window.copiedText = t } })
  await ui.click('copy results')
  return ui.page.evaluate(() => window.copiedText)
}

// ── what the end screen should say, written from what was played ──
const LOST = Object.fromEntries(Object.entries(END.rule).map(([rule, name]) => [rule, `${END.lost}: ${name}`]))
const cards = (ui) => ui.page.$$eval('.wct-card', (cs) => cs.map((c) => ({
  title: c.querySelector('h2').textContent,
  rows: Object.fromEntries([...c.querySelectorAll('dl:not(.wct-parts) > div')].map((d) => [d.querySelector('dt').textContent, d.querySelector('dd').textContent])),
})))
function wanted({ control, kind, met, extra = {} }) {
  const one = control === 'one'
  const unknown = one ? END.unknown : '0'
  return {
    ...(kind === 'own' ? { [END.whole]: null, [END.under4]: '0 of 6', [END.under3]: '0 of 6' }
      : { [END.succeeded]: `${met} of 6 scored`, [END.shortStill]: '0' }),
    [END.finished]: '6 of 6', [END.unscored]: '0', [END.leftOut]: '0',
    [LOST.twoPads]: unknown, [LOST.oneButtonOrder]: '0', [LOST.oneButton300]: '0',
    [END.split]: unknown, [END.reversed]: unknown, [END.outside]: '0', [END.ignored]: '0', [END.second]: '0', [END.slides]: unknown, [END.cancelled]: '0',
    ...extra,
  }
}
async function checkScreen(ui, played, answers) {
  const shown = await cards(ui)
  assert.equal(shown.length, played.length + 1)
  played.forEach((p, i) => {
    const want = wanted(p)
    const { title, rows } = shown[i]
    assert.ok(title.endsWith(CONTROL[p.control]), title)
    if (p.kind === 'own') {
      const whole = p.plan[0].reduce((a, b) => a + b) / 1000
      assert.ok(Math.abs(parseFloat(rows[END.whole]) - whole) <= 0.1, `${title}: whole breath ${rows[END.whole]}, played ${whole}`)
      want[END.whole] = rows[END.whole]
    }
    assert.deepEqual(rows, want, `card ${i + 1}, ${title}`)
  })
  assert.deepEqual(shown.at(-1).rows, answers)
}
function check(text, played) {
  const run = fromCopy(text)
  assert.equal(run.rounds.length, played.length)
  run.rounds.forEach((r, i) => {
    const p = played[i]
    assert.deepEqual([r.control, r.spec.kind, r.spec.row, r.endedBy], [p.control, p.kind, p.row, 'flown'])
    replayRound(r).kites.forEach((k, n) => {
      if (p.lifts?.[n]) return
      const want = p.plan[n % p.plan.length]
      ;['rest', 'in', 'pause', 'out'].forEach((part, j) => near(k[part], want[j], `round ${i + 1} kite ${n + 1} ${part}`))
    })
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
    const one = control === 'one'
    await ui.shot(`02-how-${control}`)
    await ui.click('next')
    await toRound(ui, 'own kite')
    await flyRound(ui, control, own, { shot: `03-own-${control}`, gap: 60 })
    played.push({ control, kind: 'own', plan: own, extra: { [LOST.oneButton300]: one ? 'up to 6' : '6' } })
    await ui.page.waitForSelector('[data-screen="card-even kite"]', { timeout: 15000 })
    await ui.shot(`04-card-${control}`)
    await toRound(ui, 'even kite', { wait: !one })
    const lifts = { 3: 150 }
    await flyRound(ui, control, even, { shot: `05-even-${control}`, lifts })
    played.push({
      control, kind: 'plan', row: 'even', plan: even, lifts, met: one ? 5 : 6,
      extra: one ? { [END.leftOut]: '1', [END.outside]: '1', [LOST.oneButton300]: 'up to 1' } : {},
    })
    await toRound(ui, 'square sail')
    await flyRound(ui, control, square, { shot: `06-square-${control}`, gap: 60 })
    played.push({ control, kind: 'plan', row: 'square', plan: square, met: 4 })
    await ui.page.waitForSelector('[data-screen="question"]', { timeout: 15000 })
    await ui.shot(`07-fit-${control}`)
    await choose(ui, one ? 'prefer not to answer' : 'very much')
  }
  await ui.shot('08-prefer')
  await choose(ui, 'one button')
  await toRound(ui, 'long tail')
  await flyRound(ui, 'one', tail, { shot: '09-tail', gap: 60 })
  played.push({ control: 'one', kind: 'rule', row: 'longTail', plan: tail, met: 4 })
  await toRound(ui, 'even kite, by heart')
  await ui.shot('10-heart-before')
  await ui.press.begin()
  await sleep(1500)
  await ui.press.down('one'); await sleep(200); await ui.press.up('one')   // does nothing, and is written down
  await sleep(500)
  await ui.shot('11-heart-watching')
  await ui.page.waitForFunction(() => document.querySelector('[data-begin]').textContent.startsWith('begin'), { timeout: 10000 })
  await flyRound(ui, 'one', even, { shot: '12-heart' })
  played.push({ control: 'one', kind: 'heart', row: 'even', plan: even, met: 6, extra: { [END.ignored]: '1' } })
  const text = await results(ui)
  await ui.page.screenshot({ path: `${SHOTS}/13-end.png`, fullPage: true })
  const run = check(text, played)
  await checkScreen(ui, played, { [END.fit('two')]: 'very much', [END.fit('one')]: FIT.skip, [END.prefer]: 'one button' })
  assert.equal(run.size, 'small')
  assert.deepEqual(run.answers, { two: 5, one: 'skip', prefer: 'one' })
  assert.deepEqual([run.device, run.screen, run.order, run.quick, run.ended], ['phone', [390, 844], 'ab', false, null])
  assert.ok(run.rounds.every((r) => r.by === 'touch'))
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
    await flyRound(ui, control, own, { gap: 60 })
    played.push({ control, kind: 'own', plan: own })
    await toRound(ui, 'even kite')
    await flyRound(ui, control, even, { shot: `20-keys-${control}` })
    played.push({ control, kind: 'plan', row: 'even', plan: even, met: 6 })
    await choose(ui, 'completely')
  }
  await choose(ui, 'no difference')
  const text = await results(ui)
  const run = check(text, played)
  await checkScreen(ui, played, { [END.fit('two')]: 'completely', [END.fit('one')]: 'completely', [END.prefer]: PREFER.options[2][1] })
  assert.deepEqual([run.size, run.device, run.quick], ['full', 'computer', true])
  assert.ok(run.rounds.every((r) => r.by === 'keys'))
  return report('short sequence, keyboard, 1280 x 800', ui, text)
}

const panelTitle = (ui) => ui.page.evaluate(() => document.querySelector('dialog[open] h2')?.textContent ?? null)
const log = (ui) => ui.page.evaluate(() => JSON.parse(localStorage.getItem('breath-controls-test')).rounds.at(-1).log)

// ── stop, a hidden page, a touch taken away, slides, second fingers, reloads ──
async function exits(browser) {
  const ui = await open(browser, '?order=ab', { touch: true })
  await ui.click('start')
  // stop is on the screens between rounds too, and carrying on leaves everything as it was
  await ui.click('stop')
  assert.equal(await panelTitle(ui), 'stopped. breathe however it comes.')
  await ui.shot('29-stop-how')
  await ui.click('carry on')
  await ui.click('next'); await toRound(ui, 'own kite')
  const own = [500, 2700, 400, 2800]
  await kite(ui, 'two', own); await sleep(500)
  // stop in the middle of an out-breath, with the thumb still down
  await ui.press.begin(); await sleep(500); await ui.press.down('in'); await sleep(1500); await ui.press.up('in')
  await sleep(300); await ui.press.down('out'); await sleep(800)
  await ui.finger.down('[data-exit="stop"]', 5); await ui.finger.up(5); await ui.finger.up(1); await sleep(300)
  assert.equal(await panelTitle(ui), 'stopped. breathe however it comes.')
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
  // a thumb slides from one pad to the other, and a second finger rests on a held pad
  await ui.press.begin(); await sleep(500); await ui.press.down('in'); await sleep(2000); await ui.finger.slide('[data-pad="out"]')
  await sleep(900); await ui.shot('31-slid'); await ui.finger.down('[data-pad="out"]', 2); await sleep(300); await ui.finger.up(2)
  await sleep(800); await ui.finger.up(1); await sleep(600)
  const marks = (await log(ui)).filter((e) => e.how || e.type === 'note').map((e) => `${e.what ?? e.type} ${e.pad} ${e.how ?? ''}`.trim())
  assert.deepEqual(marks, ['release out forced', 'release in forced', 'release in cancelled', 'release in slide', 'press out slide', 'second out', 'secondUp out'])
  // a reload in the middle of the round flies it afresh
  await ui.page.reload(); await ui.page.waitForSelector('[data-screen="intro"]')
  await ui.shot('32-carry-on')
  await ui.click('carry on with it')
  await toRound(ui, 'own kite')
  await flyRound(ui, 'two', [own])
  // a reload just after the sixth kite does not
  await ui.page.waitForFunction(() => document.querySelector('.wct-phase')?.textContent === 'round finished')
  await ui.page.reload(); await ui.page.waitForSelector('[data-screen="intro"]')
  await ui.click('carry on with it')
  await ui.page.waitForSelector('[data-screen="card-even kite"]')
  await ui.click('stop'); await ui.click('finish for today')
  const run = fromCopy(await results(ui))
  assert.deepEqual([run.rounds.map((r) => r.endedBy), run.size, run.ended], [['reload', 'flown'], 'full', { how: 'stop', at: 'round' }])
  const first = replayRound(run.rounds[0]).kites
  assert.deepEqual(first.map((k) => [k.ended, k.scored]), [['flown', true], ['stop', false], ['hidden', false], ['flown', true], ['flown', true]])
  assert.equal(first[4].pause, 0)
  const { rows } = (await cards(ui))[0]
  assert.deepEqual([rows[END.slides], rows[END.second], rows[END.cancelled], rows[END.unscored]], ['1', '1', '1', '2'])
  await ui.click('clear the results')
  assert.equal(await ui.page.evaluate(() => localStorage.length), 0)
  return report('stop, hidden page, cancelled touch, slide, second finger, two reloads', ui, '')
}

// ── dizzy: with a thumb on a pad, from a question, and for the rest of the day ──
async function dizzy(browser) {
  const ui = await open(browser, '?order=ab&quick=1', { touch: true })
  const own = [500, 2700, 400, 2800]
  await ui.click('start'); await ui.click('next'); await toRound(ui, 'own kite')
  await flyRound(ui, 'two', [own], { gap: 60 })
  await toRound(ui, 'even kite')
  await ui.press.begin(); await sleep(500); await ui.press.down('in'); await sleep(1500)
  await ui.finger.down('[data-exit="stop"]', 5); await sleep(60); await ui.finger.up(5); await sleep(300)
  await ui.finger.down('dialog button', 6); await sleep(60); await ui.finger.up(6); await sleep(300)   // the thumb has not moved
  assert.equal(await panelTitle(ui), 'rest here until it passes.')
  await ui.shot('33-dizzy')
  await ui.finger.up(1)
  // a reload before the results: closed for the day, with the results still there
  const closed = async () => {
    await ui.page.waitForSelector('[data-screen="dizzy-day"]')
    assert.ok(!(await buttons(ui)).some((b) => ['start', 'carry on with it', 'clear it and start new'].includes(b)))
  }
  await ui.page.reload(); await closed()
  await ui.shot('34-dizzy-day')
  await ui.click('show them')
  const run = fromCopy(await results(ui))
  assert.deepEqual([run.rounds.map((r) => r.endedBy), run.ended], [['flown', 'dizzy'], { how: 'dizzy', at: 'round' }])
  await ui.click('clear the results')
  await ui.shot('35-cleared')
  await ui.page.reload(); await closed()
  assert.deepEqual(await buttons(ui), [])
  // ?reset opens it here, on localhost; then dizzy from a screen with no round on it
  await ui.page.goto(`${URL_BASE}/dev/windward-controls?order=ab&quick=1&reset`)
  await ui.page.waitForSelector('[data-screen="intro"]')
  await ui.page.goto(`${URL_BASE}/dev/windward-controls?order=ab&quick=1`)
  await ui.page.waitForSelector('[data-screen="intro"]')
  await ui.click('start')
  await ui.finger.down('[data-exit="dizzy"]', 5); await sleep(60); await ui.finger.up(5); await sleep(300)
  assert.equal(await panelTitle(ui), 'rest here until it passes.')
  await ui.click('show the results')
  assert.deepEqual(fromCopy(await results(ui)).ended, { how: 'dizzy', at: 'how' })
  await ui.page.reload(); await closed()
  return report('dizzy with a thumb held, off a round, over reloads and clearing', ui, '')
}

function report(name, ui, text) {
  assert.deepEqual(ui.errors.filter((e) => !/Failed to load resource|ERR_CONNECTION/.test(e)), [])
  console.log(`ok   ${name}${text && `\n     copied text: ${text.length} characters`}\n     requests off this server: ${JSON.stringify([...new Set(ui.requests)])}`)
}

const parts = { full, keys, exits, dizzy }
const chosen = ONLY ? [ONLY] : Object.keys(parts)
// A browser each, side by side.
const done = await Promise.allSettled(chosen.map(async (name) => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] })
  try { await parts[name](browser) } catch (e) {
    const page = (await browser.pages()).at(-1)
    await page.screenshot({ path: `${SHOTS}/failed-${name}.png` })
    throw e
  } finally { await browser.close() }
}))
done.forEach((d, i) => { if (d.status === 'rejected') { console.log(`FAIL ${chosen[i]}: ${d.reason.stack}`); process.exitCode = 1 } })
