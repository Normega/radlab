// Plays the lab in a muted headless Chrome with real touches, one browser for each
// control, and checks the copied text against what was played. About two minutes.
//   node src/games/Windward/lab/playthrough.mjs <url> <folder for screenshots> [part ...]

import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import process from 'node:process'
import puppeteer from 'puppeteer-core'

const [, , BASE = 'http://localhost:5401', SHOTS = '.', ...ONLY] = process.argv
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
mkdirSync(SHOTS, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)))
const NAMES = { begin: 'two pads and begin', flow: 'two pads', thumb: 'one thumb on a track', touches: 'touch at each turn', belly: 'phone on the belly' }

async function open(browser, { width = 390, height = 844, touch = true } = {}) {
  const page = await browser.newPage()
  await page.setViewport(touch ? { width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width, height })
  const errors = []
  const away = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !/^(data|blob):/.test(r.url())) away.push(r.url()) })
  // Someone else saving a file must not reload the page in the middle of a round.
  await page.evaluateOnNewDocument(() => { window.WebSocket = class extends EventTarget { send() {} close() {} } })
  await page.goto(`${BASE}/dev/windward-lab`)
  await page.waitForSelector('[data-screen]')
  const cdp = await page.createCDPSession()
  const points = new Map()
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...points.values()] })
  const spot = async (sel) => {
    const b = await (await page.waitForSelector(sel, { visible: true })).boundingBox()
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  }
  const ui = {
    page, errors, away, spot,
    down: async (sel, id = 1) => { points.set(id, { ...(typeof sel === 'string' ? await spot(sel) : sel), id }); await send('touchStart') },
    move: async (to, id = 1) => { points.set(id, { ...to, id }); await send('touchMove') },
    up: async (id = 1) => { points.delete(id); await send('touchEnd') },
    // Waits for the button: a start is not ready until the break is over.
    click: async (text) => {
      await page.waitForFunction((t) => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === t && !b.disabled), { timeout: 25000 }, text)
      const found = await page.evaluateHandle((t) => [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === t && b.getClientRects().length).at(-1), text)
      assert.ok(found.asElement(), `a button that says "${text}"`)
      if (touch) await found.asElement().tap(); else await found.asElement().click()
      await sleep(150)
    },
    shot: (name) => page.screenshot({ path: `${SHOTS}/${name}.png` }),
    text: () => page.$eval('textarea', (el) => el.value),
    at: (screen) => page.waitForSelector(`[data-screen="${screen}"]`, { timeout: 20000 }),
    said: () => page.$eval('main', (m) => m.innerText),
    fits: async (what) => {
      const wide = await page.evaluate(() => {
        const w = document.documentElement.clientWidth
        return [...document.querySelectorAll('main *')].filter((el) => { const r = el.getBoundingClientRect(); return r.width && (r.right > w + 1 || r.left < -1) }).map((el) => el.className || el.tagName)
      })
      assert.deepEqual(wide, [], `${what}: wider than the screen`)
    },
  }
  return ui
}
const choose = async (ui, id) => {
  if (await ui.page.$('[data-screen="intro"]')) await ui.click('start')
  await (await ui.page.waitForSelector(`[data-control="${id}"]`)).tap()
  await ui.at('how')
}

// Plays kites at set times. Each control says its own four moments.
const HANDS = {
  begin: {
    moments: (ui) => [() => ui.down('[data-begin]', 9).then(() => ui.up(9)), () => ui.down('[data-pad="in"]'), () => ui.up(), () => ui.down('[data-pad="out"]'), () => ui.up()],
  },
  flow: { moments: (ui) => [null, () => ui.down('[data-pad="in"]'), () => ui.up(), () => ui.down('[data-pad="out"]'), () => ui.up()] },
  touches: {
    moments: (ui) => [null, () => ui.up(), () => ui.down('[data-pad="top"]'), () => ui.up(), () => ui.down('[data-pad="bottom"]')],
  },
}
async function fly(ui, id, [rest, i, pause, o], { midway } = {}) {
  const [begin, inAt, inEnd, outAt, end] = HANDS[id].moments(ui)
  let t = performance.now()
  const after = (ms) => { t += ms; return sleep(t - performance.now()) }
  if (id === 'touches') await end()
  else if (id === 'flow') { await outAt(); await after(1000); await end() }   // an out-breath to join
  for (let n = 0; n < 6; n++) {
    if (begin) { await after(400); await begin() }
    await after(rest); await inAt()
    if (n === 1 && midway) await midway()
    await after(i); await inEnd(); await after(pause); await outAt(); await after(o); await end()
  }
  if (id === 'touches') await ui.up()
}
// The two that follow movement: x runs 0 to 1 and back, told to `move` every 16 ms.
async function breathe([rest, i, pause, o], breaths, move) {
  const whole = rest + i + pause + o
  const t0 = performance.now()
  for (let t = 0; t < whole * breaths; t = performance.now() - t0) {
    const s = t % whole
    await move(s < rest ? 0 : s < rest + i ? (s - rest) / i : s < rest + i + pause ? 1 : 1 - (s - rest - i - pause) / o)
    await sleep(12)
  }
}
const OWN = [300, 1900, 250, 2100]
const EVEN = [500, 3000, 500, 3000]                    // the small size, which OWN leads to

function check(text, name, want, near) {
  const block = text.slice(text.indexOf(`\n${name}\n`))
  const rows = [...block.matchAll(/^ +([1-6]) +([\d.]+) +([\d.]+) +([\d.]+) +([\d.]+)( .*)?$/gm)].slice(0, 12)
  assert.equal(rows.length, 12, block)
  rows.forEach((r, n) => (n < 6 ? OWN : want).forEach((ms, k) => assert.ok(Math.abs(Number(r[k + 2]) * 1000 - ms) <= near, `${name}: ${r[0]} played ${n < 6 ? OWN : want}`)))
}
async function finish(ui, id, near) {
  await ui.at('parts')
  await ui.shot(`${id}-3-measured`)
  await ui.click('go to the questions')
  await ui.at('ask')
  await ui.page.evaluate(() => ['very much', 'quite sure'].forEach((l) => [...document.querySelectorAll('label')].find((x) => x.textContent === l).click()))
  await ui.click('next')
  await ui.click('finish')
  await ui.at('end')
  const text = await ui.text()
  check(text, NAMES[id], EVEN, near)
  assert.match(text, /fit your breathing: 5 of 6, very much\n {2}sure when to press: 4 of 6, quite sure/)
  await ui.shot(`${id}-4-end`)
  return text
}
const pressed = (id) => async (browser) => {
  const ui = await open(browser)
  await ui.shot('0-intro')
  await choose(ui, id)
  await ui.shot(`${id}-0-how`)
  await ui.click('fly your own kites')
  await sleep(600)
  await ui.shot(`${id}-1-waiting`)
  await fly(ui, id, OWN)
  await ui.at('parts')
  await ui.click('fly to the plan')
  await sleep(400)
  await fly(ui, id, EVEN, { midway: () => ui.shot(`${id}-2-plan`) })
  return [ui, await finish(ui, id, 150)]
}

const parts = {
  begin: pressed('begin'), flow: pressed('flow'), touches: pressed('touches'),
  thumb: async (browser) => {
    const ui = await open(browser)
    await choose(ui, 'thumb')
    await ui.click('fly your own kites')
    const { x, y } = await ui.spot('[data-track]')
    const go = async (shape, shot) => {
      await ui.down({ x, y: y - 80 })
      let n = 0
      // it starts at the top of the track, as a breath goes out
      const from = performance.now()
      while (performance.now() - from < 1000) { await ui.move({ x, y: y - 80 + 160 * (performance.now() - from) / 1000 }); await sleep(12) }
      await breathe(shape, 6, async (p) => { await ui.move({ x, y: y + 80 - 160 * p }); if (++n === 60 && shot) await ui.shot(shot) })
      await ui.up()
    }
    await go(OWN)
    await ui.at('parts')
    await ui.click('fly to the plan')
    await sleep(400)
    await go(EVEN, 'thumb-2-plan')
    return [ui, await finish(ui, 'thumb', 260)]
  },
  // A made-up sensor: the page's own events, with numbers from a script.
  belly: async (browser) => {
    const ui = await open(browser)
    await ui.page.evaluate(() => {
      window.breathNow = 0
      const g = () => ({ x: 0.1, y: 1 + 0.2 * window.breathNow, z: 9.7 - 0.4 * window.breathNow })
      setInterval(() => window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: g() })), 16)
    })
    const lungs = (p) => ui.page.evaluate((v) => { window.breathNow = v }, (1 - Math.cos(Math.PI * p)) / 2)
    await choose(ui, 'belly')
    await ui.click('fly your own kites')
    await ui.shot('belly-1-ask')
    await ui.click('use the motion sensor')
    await ui.page.waitForSelector('[data-pad="teach"]')
    await ui.shot('belly-1-teach')
    const [rest, i, pause, o] = OWN
    let held = false
    await breathe([rest, i, pause, o], 3, async (p) => {
      const rising = p > 0 && p >= (breathe.last ?? 0) && p < 1
      breathe.last = p
      await lungs(p)
      if (rising && !held) { held = true; await ui.down('[data-pad="teach"]') } else if (!rising && held) { held = false; await ui.up() }
    })
    assert.match(await ui.said(), /hands off/)
    await ui.shot('belly-2-ready')
    await breathe([300, 2400, 300, 2400], 8, lungs)
    await ui.at('parts')
    const kites = await ui.page.$$eval('tbody tr', (rows) => rows.slice(0, 6).map((r) => [...r.querySelectorAll('td')].map((c) => Number(c.textContent))))
    kites.forEach((k) => assert.ok(Math.abs(k.reduce((a, b) => a + b) - 5.4) < 0.4, `${kites}`))
    await ui.shot('belly-3-measured')
    return [ui, '']
  },
  // A laptop: no sensor, keys, and the plain facts said.
  keys: async (browser) => {
    const ui = await open(browser, { width: 1280, height: 800, touch: false })
    await ui.click('start')
    await ui.page.click('[data-control="belly"]')
    await ui.click('fly your own kites')
    await ui.click('use the motion sensor')
    await sleep(1800)
    assert.match(await ui.said(), /this device has no motion sensor the page can use/)
    await ui.shot('belly-none')
    await ui.page.keyboard.press('Escape'); await sleep(200)
    await ui.click('end this round'); await ui.click('go to the questions'); await sleep(200)
    await ui.page.evaluate(() => document.querySelectorAll('.is-skip').forEach((l) => l.click()))
    await ui.click('next')
    await ui.page.click('[data-control="flow"]')
    await ui.click('fly your own kites')
    const kb = ui.page.keyboard
    await kb.down('ArrowDown'); await sleep(800); await kb.up('ArrowDown'); await sleep(300)
    await kb.down('ArrowUp'); await sleep(1500); await ui.shot('flow-keys'); await kb.up('ArrowUp'); await sleep(200)
    await kb.down('ArrowDown'); await sleep(1500); await kb.up('ArrowDown'); await sleep(4600)
    assert.match(await ui.said(), /kite 2 of 6[\s\S]*resting/)
    await kb.press('Escape'); await sleep(200)
    await ui.click('end this round'); await ui.click('go to the questions'); await sleep(200)
    await ui.page.evaluate(() => document.querySelectorAll('.is-skip').forEach((l) => l.click()))
    await ui.click('next')
    await ui.click('finish, and put them in order')
    await ui.page.click('[aria-label="move two pads up"]')
    await ui.shot('rank')
    await ui.click('next')
    const text = await ui.text()
    assert.match(text, /put away while resting: 1/)
    assert.match(text, /1\. two pads\n {2}2\. phone on the belly$/)
    return [ui, text]
  },
  // What a phone does: a second finger, a stray touch, a call, a hidden page, stop, dizzy.
  phone: async (browser) => {
    const ui = await open(browser, { width: 360, height: 640 })
    await ui.fits('intro')
    await choose(ui, 'flow')
    await ui.fits('how')
    await ui.click('fly your own kites')
    const join = async () => { await ui.down('[data-pad="out"]'); await sleep(900); await ui.up(); await sleep(300) }
    await join()
    await ui.down('[data-pad="in"]'); await sleep(700)
    // Chrome's test touches cannot lift one finger of several, so these two are made in the page.
    const extra = (pad, id) => ui.page.evaluate(async (sel, pointerId) => {
      const send = (type) => document.querySelector(sel).dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', bubbles: true }))
      send('pointerdown'); await new Promise((r) => setTimeout(r, 100)); send('pointerup')
    }, `[data-pad="${pad}"]`, id)
    await extra('in', 77)                               // a second finger on the held pad
    await extra('out', 78); await sleep(1000)           // a stray touch on the other
    await ui.shot('flow-360')
    await ui.fits('play')
    await ui.up(); await sleep(200)
    await ui.down('[data-pad="out"]'); await sleep(1800); await ui.up(); await sleep(400)
    assert.match(await ui.said(), /kite 2 of 6/)
    // a call: the page is hidden with the thumb down
    await ui.down('[data-pad="in"]'); await sleep(900)
    await ui.page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
      Object.defineProperty(document, 'hidden', { value: false, configurable: true })
    })
    await sleep(200)
    assert.match(await ui.page.$eval('dialog', (d) => d.innerText), /stopped/)
    await ui.up(); await ui.click('go on')
    assert.match(await ui.said(), /kite 3 of 6/)
    // stop in the rest takes no kite; dizzy with a thumb still down
    await join(); await ui.down('[data-exit="stop"]', 5); await ui.up(5); await sleep(200)
    await ui.shot('stop-360')
    await ui.click('go on')
    assert.match(await ui.said(), /kite 3 of 6/)
    await join(); await ui.down('[data-pad="in"]'); await sleep(800)
    await ui.down('[data-exit="dizzy"]', 6); await ui.up(6); await ui.up(); await sleep(300)
    await ui.shot('dizzy-360')
    await ui.click('show the results')
    const text = await ui.text()
    assert.match(text, /ended by dizzy/)
    assert.match(text, / 1 +0\.3 +(1\.[89]|2\.[0-2]) +0\.2 +1\.8\n +2 .*let go \(hidden\)\n +3 .*let go \(dizzy\)/)
    await ui.page.reload(); await ui.at('closed')
    assert.ok(!/start|try another/.test(await ui.said()))
    await ui.click('clear the results'); await ui.page.reload(); await ui.at('closed')
    await ui.shot('closed-360')
    return [ui, text]
  },
  // Only ever breathing out: told how to press, then paused. And a thumb that stays on "in".
  stuck: async (browser) => {
    const ui = await open(browser, { width: 360, height: 640 })
    await choose(ui, 'flow')
    await ui.click('fly your own kites')
    const out = async (ms) => { await ui.down('[data-pad="out"]'); await sleep(ms); await ui.up() }
    for (let n = 0; n < 3; n++) { await out(1300); await sleep(700) }
    assert.match(await ui.said(), /a kite needs both pads/)
    await ui.shot('stuck-360-how')
    for (let n = 0; n < 4; n++) { await out(1300); await sleep(700) }
    assert.match(await ui.page.$eval('dialog', (d) => d.innerText), /stopped[\s\S]*a kite needs both pads/)
    await ui.shot('stuck-360-paused')
    await ui.click('go on')
    const hold = (pad, id, type) => ui.page.evaluate((sel, pointerId, name) => document.querySelector(sel).dispatchEvent(new PointerEvent(name, { pointerId, pointerType: 'touch', bubbles: true })), `[data-pad="${pad}"]`, id, type)
    await hold('out', 60, 'pointerdown'); await sleep(1500); await hold('out', 60, 'pointerup')
    for (let n = 0; n < 6; n++) {
      await sleep(400); await hold('in', 61, 'pointerdown'); await sleep(1500)
      await hold('out', 62, 'pointerdown'); await sleep(1700); await hold('out', 62, 'pointerup')
      await sleep(150); await hold('in', 61, 'pointerup')
    }
    await ui.at('parts')
    await ui.click('go to the questions'); await sleep(200)
    await ui.page.evaluate(() => document.querySelectorAll('.is-skip').forEach((l) => l.click()))
    await ui.click('next'); await ui.click('finish')
    const text = await ui.text()
    assert.equal([...text.matchAll(/^ +[1-6] +0\.[4-7] +1\.[4-8] +0\.0 +1\.[6-9]$/gm)].length, 6, text)
    return [ui, text]
  },
  // Someone who reads nothing: quick taps, then "breathe in" held first. Every control answers.
  tapper: async (browser) => {
    const ui = await open(browser, { width: 360, height: 640 })
    const line = () => ui.page.$eval('.wwl-hint', (el) => el.textContent)
    const away = async () => {
      await ui.down('[data-exit="stop"]', 5); await ui.up(5); await sleep(200)
      await ui.click('end this round'); await ui.click('go to the questions'); await sleep(200)
      await ui.page.evaluate(() => document.querySelectorAll('.is-skip').forEach((l) => l.click()))
      await ui.click('next')
    }
    const pads = { begin: ['in', 'out'], flow: ['in', 'out'], thumb: ['track'], touches: ['bottom', 'top'] }
    for (const [id, names] of Object.entries(pads)) {
      await choose(ui, id)
      await ui.click('fly your own kites')
      const at = (n) => (n === 'track' ? '[data-track]' : `[data-pad="${n}"]`)
      for (let n = 0; n < 6; n++) { await ui.down(at(names[n % names.length])); await sleep(120); await ui.up(); await sleep(200) }
      const want = { begin: 'begin first, as an out-breath ends.', thumb: /thumb down/, touches: /one touch at each end/, flow: /finger down/ }[id]
      assert.match(await line(), new RegExp(want), id)
      await ui.shot(`tip-360-${id}`)
      if (id === 'flow') {
        await ui.down('[data-pad="in"]'); await sleep(600)
        assert.match(await line(), /an out-breath is the way in/)
        await ui.shot('tip-360-flow-in-first')
        await ui.up(); await ui.down('[data-pad="out"]'); await sleep(1200)
        assert.equal(await line(), '')
        await ui.up()
      }
      await away()
    }
    return [ui, '']
  },
  sizes: async (browser) => {
    for (const [width, height] of [[360, 640], [390, 844], [1280, 800], [740, 360]]) {
      const page = await browser.newPage()
      await page.close()
      for (const id of Object.keys(NAMES)) {
        const ui = await open(browser, { width, height })
        await choose(ui, id)
        await ui.click('fly your own kites')
        await sleep(300)
        await ui.fits(`${id} ${width}`)
        const small = await ui.page.$$eval('main button', (bs) => bs.filter((b) => { const r = b.getBoundingClientRect(); return r.height < 48 || r.bottom > innerHeight }).map((b) => b.textContent))
        assert.deepEqual(small, [], `${id} at ${width} × ${height}: under 48 px, or off the screen`)
        await ui.shot(`size-${width}-${id}`)
        await ui.page.close()
      }
    }
    return [{ errors: [], away: [] }, '']
  },
}

const chosen = ONLY.length ? ONLY : Object.keys(parts)
const done = await Promise.allSettled(chosen.map(async (name) => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] })
  try {
    const [ui, text] = await parts[name](browser)
    assert.deepEqual(ui.errors.filter((e) => !/Failed to load resource|ERR_CONNECTION/.test(e)), [])
    console.log(`ok   ${name}   requests off this server: ${JSON.stringify([...new Set(ui.away)])}`)
    if (name === 'flow') console.log(text)
  } catch (e) {
    await (await browser.pages()).at(-1).screenshot({ path: `${SHOTS}/failed-${name}.png` })
    throw e
  } finally { await browser.close() }
}))
done.forEach((d, i) => { if (d.status === 'rejected') { console.log(`FAIL ${chosen[i]}: ${d.reason.stack}`); process.exitCode = 1 } })
