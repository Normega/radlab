// Plays rounds through the real screens in a muted headless Chrome, with real touches or
// real keys, in real time, and checks what was saved against what was played.
//   node src/games/Windward/screens/round/round.play.mjs <url> <folder> [scenes] [small|phone|desk] [touch|keys]
// scenes: a comma list of the names in SCENES, or all. Each takes from half a minute to four.

import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { mkdirSync, writeFileSync } from 'node:fs'
import process from 'node:process'
import { launch, open, sleep } from '../shell/browser.mjs'

const [, , BASE = 'http://localhost:5409', SHOTS = '.', NAMES = 'all', SIZE = 'phone', INPUT = SIZE === 'desk' ? 'keys' : 'touch'] = process.argv
mkdirSync(SHOTS, { recursive: true })
const KEY = { in: 'ArrowUp', out: 'ArrowDown' }
const RULE = { even: [700, 3600, 700, 3600], slow: [900, 5200, 900, 5200] }
const OWN = [600, 2400, 500, 2700]

async function player(browser, path = '/windward?dev') {
  const ui = await open(browser, BASE, path, SIZE)
  const { page } = ui
  const cdp = await page.createCDPSession()
  const points = new Map()
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...points.values()] })
  const spot = (sel) => page.evaluate((s) => { const el = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }, sel)
  const where = {}
  // When each press was sent, which is what the game should have written down.
  const sent = { at: 0 }
  const hold = {
    sent,
    async down(pad) {
      if (INPUT !== 'keys') where[pad] ??= await spot(`[data-pad="${pad}"]`)
      sent.at = performance.now()
      if (INPUT === 'keys') { await page.keyboard.down(KEY[pad]); return }
      points.set(1, { ...where[pad], id: 1 }); await send('touchStart')
    },
    async up(pad) {
      sent.at = performance.now()
      if (INPUT === 'keys') { await page.keyboard.up(KEY[pad]); return }
      points.delete(1); await send('touchEnd')
    },
  }
  const wait = (sel, timeout = 20000) => page.waitForSelector(sel, { visible: true, timeout })
  const state = (names, timeout = 20000) => page.waitForFunction((n) => n.includes(document.querySelector('[data-state]')?.dataset.state), { timeout }, [names].flat())
  const tap = async (sel) => { await wait(sel); const el = await page.$(sel); await el.evaluate((b) => b.scrollIntoView({ block: 'nearest' })); if (ui.touch) await el.tap(); else await el.click(); await sleep(150) }
  const facts = () => page.evaluate(() => window.__ww.game.store.facts())
  let shots = 0
  const seen = async (name) => {
    await ui.shot(`${SHOTS}/${SIZE}-${name}`)
    const faults = await ui.faults()
    if (faults.length) { ui.found.push(...faults.map((f) => `${name}: ${f}`)); console.log(`  ${name}\n    ${faults.join('\n    ')}`) }
    return ++shots
  }
  ui.found = []
  return Object.assign(ui, { hold, wait, state, tap, facts, seen, cdp, points })
}

// One round. plan(slot) -> [rest, in, pause, out]. shots: a name for its pictures.
async function fly(ui, plan, { kites = 6, called = false, shots, at = {} } = {}) {
  const { hold } = ui
  const played = []
  let t = 0
  const until = (ms) => sleep(ms - performance.now())
  const join = async (n) => {
    await ui.state('wait', 30000)
    await sleep(500)
    if (shots && n === 0) await ui.seen(`${shots}-1-wait`)
    await hold.down('out'); await sleep(shots && n === 0 ? 700 : 300)
    if (shots && n === 0) await ui.seen(`${shots}-2-join`)
    await sleep(400); await hold.up('out')
    t = hold.sent.at
  }
  for (let n = 0; n < kites; n++) {
    if (n === 0 || called) await join(n)
    const [rest, i, pause, out] = plan(n)
    const from = t
    const marks = []
    await until(from + rest); await hold.down('in'); marks.push(hold.sent.at)
    if (at[n]) { const cut = await at[n]({ from, until, rest, i, pause, out }); if (cut) return { cut, played } }
    if (shots && n === 1) { await until(from + rest + i * 0.7); await ui.seen(`${shots}-3-in`) }
    await until(from + rest + i); await hold.up('in'); marks.push(hold.sent.at)
    if (shots && n === 1 && pause > 450) await ui.seen(`${shots}-4-pause`)
    await until(from + rest + i + pause); await hold.down('out'); marks.push(hold.sent.at)
    if (shots && n === 1) { await until(from + rest + i + pause + out * 0.8); await ui.seen(`${shots}-5-out`) }
    await until(from + rest + i + pause + out); await hold.up('out')
    t = hold.sent.at
    played.push([marks[0] - from, marks[1] - marks[0], marks[2] - marks[1], t - marks[2]])
    if (called) {
      await ui.wait('[data-call]')
      if (shots && n === 1) await ui.seen(`${shots}-6-call`)
      await sleep(400)
      if (INPUT === 'keys') await ui.page.keyboard.press('4'); else await ui.tap('[data-call="4"]')
      await sleep(700)
      if (shots && n === 1) await ui.seen(`${shots}-7-reveal`)
    }
  }
  return { played }
}

const saved = async (ui) => {
  const facts = await ui.facts()
  const { round } = facts.findLast((f) => f.type === 'begun')
  return { begun: facts.findLast((f) => f.type === 'begun'), mine: facts.filter((f) => f.round === round), facts }
}
async function check(ui, played, { kites = 6, how = 'flown' } = {}) {
  const { mine } = await saved(ui)
  const flown = mine.filter((f) => f.type === 'kite')
  assert.equal(flown.length, kites, 'kites saved')
  assert.equal(mine.filter((f) => f.type === 'begun').length, 1)
  assert.equal(mine.find((f) => f.type === 'ended')?.how, how)
  played.forEach((p, n) => ['rest', 'in', 'pause', 'out'].forEach((part, i) => {
    const got = flown[n].kite[part]
    assert.ok(Math.abs(got - p[i]) < 90, `kite ${n + 1} ${part}: played ${Math.round(p[i])}, saved ${got}`)
  }))
}
// Every kite's plan, from the step.
async function planner(ui, step) {
  const all = await ui.page.evaluate((s) => window.__plans(s), step)
  return (n) => all[n]
}
const stepNow = (ui) => ui.page.evaluate(() => window.__ww.game.step)
async function toFly(ui, id, { home = false } = {}) {
  await ui.jump(id)
  await ui.page.evaluate(async () => {
    const core = await import('/src/games/Windward/core/index.js')
    window.__plans = ({ spec, size }) => Array.from({ length: core.slotsOf(spec) }, (_, n) => { const p = core.planFor(spec, size, n); return p && [p.rest, p.in, p.pause, p.out].map((ms) => Math.max(ms, 480)) })
  })
  if (home) return
  if (await ui.page.evaluate(() => window.__ww.game.view === 'home')) await ui.page.evaluate(() => window.__ww.game.fly())
  await past(ui)
}
// Through whatever scenes come before the card.
async function past(ui, done = '[data-fly]', most = 40) {
  for (let n = 0; n < most; n++) {
    if (await ui.page.$(done)) return
    const main = await ui.page.$('[data-main]:not(:disabled)')
    if (main) { await main.evaluate((b) => b.click()) }
    await sleep(450)
  }
  throw new Error(`never reached ${done}: ${await ui.words()}`)
}
// Once the break is over.
async function takeOff(ui, sel = '[data-fly]') { await ui.wait(`${sel}:not(:disabled)`, 25000); await sleep(400); await ui.tap(sel) }
async function rate(ui, lines) {
  await sleep(500)                                     // a press in the first 320 ms answers nothing (X2)
  for (const line of lines) {
    const box = await ui.page.evaluate((l) => { const b = document.querySelector(`[data-line="${l}"] input`).getBoundingClientRect(); return { x: b.x + b.width * 0.6, y: b.y + b.height / 2 } }, line)
    if (ui.touch) await ui.page.touchscreen.tap(box.x, box.y); else await ui.page.mouse.click(box.x, box.y)
    await sleep(150)
  }
}
// The card, the round, the recap, and back out.
const whole = (id, { called = false, lines = 0, plan, ask = 0 } = {}) => async (browser) => {
  const ui = await player(browser)
  await toFly(ui, id)
  await ui.seen(`${id}-0-card`)
  const step = await stepNow(ui)
  await takeOff(ui)
  const asked = lines ? step.rate.before : []
  if (asked.length) { await ui.state('before'); await rate(ui, asked); await ui.seen(`${id}-0-before`); await ui.tap('[data-main]') }
  if (step.spec.kind === 'heart' || step.spec.kind === 'lastflight') { await ui.state('watching'); await sleep(2500); await ui.seen(`${id}-0-watch`) }
  const by = plan ? () => plan : await planner(ui, step)
  const { played } = await fly(ui, by, { called, shots: id })
  if (ask) {
    await ui.wait('[data-answer]', 15000); await ui.seen(`${id}-8-ask`)
    for (let n = 0; n < ask; n++) { await sleep(450); await ui.tap('[data-answer="0"]'); await sleep(450); if (n === 0) await ui.seen(`${id}-8-said`); await ui.tap('[data-main]') }
  } else { await sleep(350); await ui.seen(`${id}-8-sixth`) }
  if (asked.length) { await ui.state('after', 8000); await rate(ui, asked); await ui.seen(`${id}-8-after`); await ui.tap('[data-main]') }
  await ui.state('recap', 8000); await sleep(3200)
  await ui.seen(`${id}-9-recap`)
  await check(ui, played)
  await ui.tap('.wwr-ways [data-main]'); await sleep(500)
  await ui.seen(`${id}-9-next`)
  return ui
}

const SCENES = {
  own: whole('first', { plan: OWN }),
  rule: whole('even', { plan: RULE.even }),
  guided: whole('guided', { lines: 1 }),
  plan: whole('level2'),
  wind: whole('changing'),
  daily: whole('wind'),
  cell: whole('cell', { lines: 2 }),
  hidden: whole('level3', { called: true }),
  heart: whole('heart'),
  lastFlight: whole('lastFlight', { called: true }),
  through: whole('level4', { called: true }),
  listen: whole('level5', { called: true, ask: 1 }),
  frames: whole('frames', { called: true, ask: 6 }),

  async flight(browser) {
    const ui = await player(browser)
    await toFly(ui, 'gate', { home: true })
    await ui.seen('flight-0-home')
    await ui.page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('your calm kite') && x.getClientRects().length); b?.setAttribute('data-calm', ''); return !!b }, { timeout: 8000 })
    await ui.tap('[data-calm]')
    await ui.wait('[data-fly="two"]:not(:disabled)')
    await rate(ui, ['calm'])
    await ui.seen('flight-0-card')
    const step = await stepNow(ui)
    await ui.tap('[data-fly="two"]')
    const all = await ui.page.evaluate((s) => window.__plans(s), step)
    const { played } = await fly(ui, () => all[0], { kites: 12, shots: 'flight' })
    await ui.state('after', 8000); await rate(ui, ['calm']); await ui.tap('[data-main]')
    await ui.state('recap'); await sleep(3000); await ui.seen('flight-9-recap')
    await check(ui, played, { kites: 12 })
    await ui.tap('.wwr-ways [data-main]'); await sleep(500)
    assert.equal(await ui.page.evaluate(() => window.__ww.game.view), 'home')
    return ui
  },

  async stop(browser) {
    const ui = await player(browser)
    await toFly(ui, 'level2'); await takeOff(ui)
    const by = await planner(ui, await stepNow(ui))
    // With the finger still on the pad, stop is pressed with another.
    await fly(ui, by, { at: { 1: async ({ from, until, rest }) => {
      await until(from + rest + 1200)
      if (INPUT === 'keys') await ui.page.keyboard.press('Escape')
      else {
        const b = await (await ui.page.$('[data-exit="stop"]')).boundingBox()
        ui.points.set(2, { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 2 })
        await ui.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [...ui.points.values()] })
        ui.points.clear(); await ui.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
      return 'stop'
    } } })
    if (INPUT === 'keys') await ui.page.keyboard.up('ArrowUp')
    await ui.wait('[data-stop="on"]'); await sleep(300); await ui.seen('stop-1-panel')
    await ui.tap('[data-stop="smaller"]'); await ui.state('wait'); await sleep(300); await ui.seen('stop-2-smaller')
    assert.equal(await ui.page.evaluate(() => window.__ww.live.current.round.view(performance.now()).slots.filter(Boolean).join()), 'yes,dash')
    await fly(ui, by, { kites: 1 })
    if (INPUT === 'keys') await ui.page.keyboard.press('Escape'); else await ui.tap('[data-exit="stop"]')
    await ui.tap('[data-stop="end"]')
    await ui.state('recap'); await sleep(1500); await ui.seen('stop-3-recap')
    const { mine } = await saved(ui)
    assert.deepEqual(mine.filter((f) => f.type === 'kite').map((f) => f.kite.ended), ['flown', 'stop', 'flown'])
    assert.equal(mine.find((f) => f.type === 'ended').how, 'stop')
    return ui
  },

  async dizzy(browser) {
    const ui = await player(browser)
    await toFly(ui, 'level2'); await takeOff(ui)
    const by = await planner(ui, await stepNow(ui))
    await fly(ui, by, { at: { 1: async ({ from, until, rest }) => { await until(from + rest + 900); await ui.hold.up('in'); await ui.tap('[data-exit="dizzy"]'); return 'dizzy' } } })
    await sleep(400); await ui.seen('dizzy-1-panel')
    assert.ok(await ui.page.evaluate(() => document.querySelector('dialog[open] h2').getBoundingClientRect().top >= 0), 'the panel opens at its first line')
    const { mine } = await saved(ui)
    assert.equal(mine.find((f) => f.type === 'ended').how, 'dizzy')
    await ui.tap('dialog [data-main]'); await sleep(600); await ui.seen('dizzy-2-home')
    assert.equal(await ui.page.evaluate(() => window.__ww.game.view), 'home')
    assert.equal(await ui.page.evaluate(() => window.__ww.game.state.day.dizzy), true)
    await ui.page.evaluate(() => window.__ww.game.fly()); await sleep(500); await ui.seen('dizzy-3-free')
    return ui
  },

  // Another tab comes to the front in the middle of a kite, and the player comes back.
  async hiddenPage(browser) {
    const ui = await player(browser)
    await toFly(ui, 'level2'); await takeOff(ui)
    const by = await planner(ui, await stepNow(ui))
    await fly(ui, by, { at: { 1: async ({ from, until, rest }) => {
      await until(from + rest + 900)
      await ui.page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')) })
      return 'hidden'
    } } })
    await ui.hold.up('in')
    await sleep(1500)
    await ui.page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')) })
    await ui.wait('[data-stop="on"]'); await sleep(300); await ui.seen('away-1-back')
    await showsNow(ui, ['away.back'])
    await ui.tap('[data-stop="on"]')
    const { played } = await fly(ui, (n) => by(n + 2), { kites: 4 })
    await ui.state('recap', 8000)
    const { mine } = await saved(ui)
    assert.deepEqual(mine.filter((f) => f.type === 'kite').map((f) => f.kite.ended), ['flown', 'hidden', 'flown', 'flown', 'flown', 'flown'])
    assert.equal(played.length, 4)
    return ui
  },

  async reload(browser) {
    const ui = await player(browser)
    await toFly(ui, 'level2'); await takeOff(ui)
    const by = await planner(ui, await stepNow(ui))
    await fly(ui, by, { at: { 2: async ({ from, until, rest }) => { await until(from + rest + 900); return 'reload' } } })
    await ui.page.reload({ waitUntil: 'load' })
    ui.points.clear()
    if (INPUT === 'keys') await ui.page.keyboard.up(KEY.in); else await ui.cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await ui.wait('[data-stop="on"]'); await sleep(400); await ui.seen('reload-1-back')
    await ui.tap('[data-stop="on"]')
    const { mine: before } = await saved(ui)
    const left = 6 - before.filter((f) => f.type === 'kite').length
    await fly(ui, by, { kites: left })
    await ui.state('recap', 8000)
    const { mine } = await saved(ui)
    assert.equal(mine.filter((f) => f.type === 'kite').length, 6)
    assert.equal(mine.filter((f) => f.type === 'begun').length, 1)
    return ui
  },

  // From the first tap to home, on the real store: no drawer, no jumps.
  async firstSession(browser) {
    const ui = await player(browser, '/windward')
    await ui.page.evaluate(async () => {
      const [{ derive, nextStep }, { openStore }, core] = await Promise.all(['career', 'store', 'core'].map((d) => import(`/src/games/Windward/${d}/index.js`)))
      window.__plans = ({ spec, size }) => Array.from({ length: 6 }, (_, n) => { const p = core.planFor(spec, size, n); return p && [p.rest, p.in, p.pause, p.out] })
      window.__next = () => { const s = openStore(); return nextStep(derive(s.facts(), { now: s.now(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone })) }
    })
    const began = performance.now()
    const next = () => ui.page.evaluate(() => window.__next())
    for (let n = 0; n < 6; n++) {
      await past(ui)
      const step = await next()
      console.log(`  ${Math.round((performance.now() - began) / 1000)} s: ${step.script ?? step.type}`)
      await ui.wait('[data-fly]:not(:disabled)', 25000)
      await ui.seen(`session-${n}-card`)
      await sleep(450)
      await ui.tap('[data-fly]')
      if (step.type === 'lastKite') { await fly(ui, () => OWN, { kites: 1 }); break }
      if (step.rate.before.length) { await ui.state('before'); await rate(ui, step.rate.before); await ui.tap('[data-main]') }
      const all = step.script === 'F6' ? await ui.page.evaluate((s) => window.__plans(s), step) : null
      await fly(ui, (k) => all?.[k] ?? RULE[step.row] ?? OWN)
      if (step.rate.after.length) { await ui.state('after', 8000); await rate(ui, step.rate.after); await ui.tap('[data-main]') }
      await ui.state('recap', 8000)
      await ui.tap('.wwr-ways [data-main]')
    }
    await sleep(2500)
    await past(ui, '[data-screen="home"]')
    await sleep(500)
    await ui.seen('session-9-home')
    console.log(`  home after ${Math.round((performance.now() - began) / 1000)} s`)
    const script = await ui.page.evaluate(async () => { const [{ derive }, { openStore }] = await Promise.all([import('/src/games/Windward/career/index.js'), import('/src/games/Windward/store/index.js')]); const s = openStore(); const st = derive(s.facts(), { now: s.now(), tz: 'UTC' }); return { done: st.script.done, used: st.day.sixUsed } })
    assert.deepEqual(script, { done: true, used: 3 })
    return ui
  },
}

// The safety lines have to be seen, not only written. Every line under the kite is noted.
const listen = (ui) => ui.page.evaluate(() => {
  window.__lines = new Set()
  setInterval(() => document.querySelectorAll('.wwr-line, .wwr-join p').forEach((p) => p.textContent.trim() && window.__lines.add(p.textContent.trim())), 60)
})
const wordsOf = (ui, ids) => ui.page.evaluate((list) => list.map(([id, data]) => window.__ww.game.say(id, data)), ids.map((x) => [x].flat()))
async function sawLines(ui, ids) {
  const seen = await ui.page.evaluate(() => [...window.__lines])
  for (const text of await wordsOf(ui, ids)) assert.ok(seen.some((l) => l.includes(text)), `"${text}" never showed. shown: ${seen.join(' | ')}`)
}
async function showsNow(ui, ids) {
  const page = await ui.page.evaluate(() => document.body.textContent)
  for (const text of await wordsOf(ui, ids)) assert.ok(page.includes(text), `"${text}" is not on the screen`)
}
// Y4: first what to do, then when to call for help, then when flying opens; the rest is folded away.
async function dizzyShort(ui, where) {
  const got = await ui.page.evaluate((w) => {
    const root = document.querySelector(w === 'dialog' ? 'dialog[open]' : w)
    const bar = root.querySelector('.ww-dialog-actions')?.getBoundingClientRect().top ?? innerHeight
    return [...root.querySelectorAll('[data-line^="dizzy."]')].filter((p) => p.getClientRects().length && !p.closest('.wwr-more')).map((p) => [p.dataset.line, p.getBoundingClientRect().bottom <= bar + 1, p.textContent])
  }, where)
  assert.deepEqual(got.map(([id, seen]) => [id, seen]), ['now', 'emergency', '3', 'opens'].map((id) => [`dizzy.${id}`, true]))
  assert.match(got[3][2], /at \d+:\d\d [ap]m/, 'the time is a clock time')
  assert.equal(await ui.page.evaluate(() => document.querySelector('.wwr-more').open), false)
}
const career = (from) => async (browser) => {
  const ui = await player(browser)
  await ui.jump(from)
  await ui.page.evaluate(() => { window.__ww.quick(true); window.__ww.auto({ on: true, speed: 16, skill: 1, buttons: true }) })
  const seen = new Set()
  for (let n = 0; n < 2400; n++) {
    await sleep(500)
    const at = await ui.page.evaluate(() => {
      const { game, wait } = window.__ww
      const { view, step, state } = game
      if (view === 'play' && step?.type === 'free') { game.go('home'); window.__done = true }     // done for that day
      else if (view === 'home' && (window.__done || state.day.sixLeft === 0)) { window.__done = false; wait(24 * 3600000) }
      else if (view === 'home') game.fly()
      return { view, type: step?.type, level: step?.level ?? null, career: state.career, rounds: state.rounds.length }
    })
    const name = `${at.type} ${at.level ?? ''}`
    if (at.view === 'play' && at.type && !seen.has(name)) { seen.add(name); console.log(`  ${at.career.padEnd(10)} ${String(at.rounds).padStart(3)} rounds  ${name}`) }
    if (at.career === 'relayed') break
  }
  return ui
}
Object.assign(SCENES, {
  // Own breaths under 3 s: "slow down a bit", and a plain line at the end.
  async quickBreaths(browser) {
    const ui = await player(browser)
    await toFly(ui, 'first'); await takeOff(ui); await listen(ui)
    await fly(ui, () => [350, 900, 320, 1000])
    await ui.state('recap', 8000)
    await sawLines(ui, ['cue.slowDown'])
    await ui.seen('quick-recap')
    // Y8: in the first round nothing is said of a mark to meet. From the next own round on it is.
    const quickly = () => ui.page.evaluate(() => window.__ww.game.say('recap.ownQuick', { median: 1 }).split('. ')[1])
    assert.ok(!(await ui.words()).includes(await quickly()))
    await showsNow(ui, [['recap.own', { median: await ui.page.evaluate(() => { const { rounds } = window.__ww.game.look(); return rounds.at(-1).own.median }) }]])
    await toFly(ui, 'level1', { home: true })
    await ui.page.evaluate(async () => { const { roundFor } = await import('/src/games/Windward/career/index.js'); const { game } = window.__ww; game.start(roundFor(game.look(), '1.own')) })
    await sleep(600); await past(ui); await takeOff(ui); await fly(ui, () => [350, 900, 320, 1000]); await ui.state('recap', 8000)
    assert.ok((await ui.words()).includes(await quickly()))
    return ui
  },
  // A long pause cut short, twice: a smaller kite is offered. And small breaths, once.
  async shortOfAir(browser) {
    const ui = await player(browser)
    await toFly(ui, 'level2')
    await ui.page.evaluate(async () => { const { roundFor } = await import('/src/games/Windward/career/index.js'); const { game } = window.__ww; game.start(roundFor(game.look(), '2.square')) })
    await sleep(600); await past(ui); await takeOff(ui); await listen(ui)
    await fly(ui, () => [500, 2400, 500, 2400], { kites: 4 })
    await sleep(300); await ui.seen('air-cue')
    await sawLines(ui, ['cue.smallBreaths', 'cue.air'])
    return ui
  },
  // The first card of a later day, and the lines after a dizzy press.
  async safetyLines(browser) {
    const ui = await player(browser)
    await toFly(ui, 'level1', { home: true })
    await ui.page.evaluate(() => window.__ww.game.fly()); await past(ui)
    await showsNow(ui, ['safe.daily'])
    await ui.seen('daily-card')
    await takeOff(ui); await sleep(800)
    await ui.tap('[data-exit="dizzy"]'); await sleep(400)
    await dizzyShort(ui, 'dialog'); await ui.seen('dizzy-short')
    await ui.tap('dialog summary'); await sleep(300); await ui.seen('dizzy-more')
    await showsNow(ui, ['dizzy.drive', 'safe.1', 'safe.2', 'safe.3'])
    await ui.tap('dialog [data-main]'); await sleep(600)
    await ui.page.evaluate(() => window.__ww.game.fly()); await sleep(700)
    assert.equal(await ui.page.$('[data-own], [data-fly]:not(:disabled)'), null, 'nothing breathes for ten minutes')
    await ui.seen('dizzy-ten-minutes')
    return ui
  },
  // Dizzy in the very first round: one calm page, with nothing to press on it.
  async dizzyFirst(browser) {
    const ui = await player(browser)
    await toFly(ui, 'first'); await takeOff(ui)
    await fly(ui, () => OWN, { at: { 1: async ({ from, until, rest }) => { await until(from + rest + 900); await ui.hold.up('in'); await ui.tap('[data-exit="dizzy"]'); return 'dizzy' } } })
    await sleep(400); await ui.tap('dialog [data-main]'); await sleep(700)
    await ui.seen('dizzy-first')
    await showsNow(ui, ['first.close', 'safe.1', 'safe.2', 'safe.3'])
    await dizzyShort(ui, 'main')
    assert.equal(await ui.page.$('main button, [data-fly]'), null)
    return ui
  },
  // A browser that keeps nothing: only breathing as you like is open, and it says why.
  async unguarded(browser) {
    const ui = await player(browser)
    await toFly(ui, 'level2')
    await ui.page.evaluate(() => {
      localStorage.removeItem('windward/reserve')            // what the store holds back for safety facts
      Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
      window.__ww.game.add('seen', { what: 'nothing' })
    })
    await sleep(400)
    assert.equal(await ui.page.evaluate(() => window.__ww.game.store.status().unguarded), true)
    await showsNow(ui, ['blocked.unguarded'])
    assert.equal(await ui.page.$('[data-fly]'), null)
    await ui.seen('unguarded')
    return ui
  },
  // Pressing with no kite to show for it: how to press after two, a pause after six (F5).
  async lostHands(browser) {
    const ui = await player(browser)
    await toFly(ui, 'first'); await takeOff(ui); await ui.state('wait')
    for (let n = 0; n < 6; n++) {
      await ui.hold.down('in'); await sleep(900); await ui.hold.up('in'); await sleep(700)
      if (n === 2) { await ui.wait('[data-how]'); await ui.seen('how-to-press') }
    }
    await ui.wait('[data-stop="on"]'); await sleep(300); await ui.seen('six-goes')
    await showsNow(ui, ['press.flow.how.2'])
    return ui
  },
  // Level 4 aloud: every kite's voice is given as a voice, and none is asked of another site.
  async voiced(browser) {
    const ui = await player(browser)
    await toFly(ui, 'level4')
    await ui.page.evaluate(() => { window.__ww.game.set('sound', true) })
    await takeOff(ui)
    const by = await planner(ui, await stepNow(ui))
    await fly(ui, by, { called: true, kites: 3 })
    const { mine } = await saved(ui)
    assert.deepEqual(mine.filter((f) => f.type === 'kite').map((f) => f.voice.given), ['voice', 'voice', 'voice'])
    return ui
  },
  // One of the nine, breathed much too quickly: three kites and it is set aside.
  async tooQuick(browser) {
    const ui = await player(browser)
    await toFly(ui, 'cell'); await takeOff(ui)
    await ui.state('before'); await rate(ui, ['calm', 'energy']); await ui.tap('[data-main]')
    await fly(ui, () => [400, 1000, 400, 1100], { kites: 3 })
    await ui.state('after', 8000); await rate(ui, ['calm', 'energy']); await ui.tap('[data-main]')
    await ui.state('recap', 8000); await sleep(800); await ui.seen('too-quick')
    await showsNow(ui, ['nine.shortDone'])
    return ui
  },
  // The day's twelve minutes run out in a kite: it is flown to its end, and then the round is over.
  async twelveMinutes(browser) {
    const ui = await player(browser)
    await toFly(ui, 'level2'); await ui.wait('[data-fly]:not(:disabled)', 25000)
    await ui.page.evaluate(() => {
      const { game } = window.__ww
      const r = game.state.rounds.findLast((x) => x.day === game.state.day.number && x.patterned)
      for (let left = 715000 - game.state.day.patternedMs; left > 0; left -= 100000) game.add('time', { round: r.id, ms: Math.min(100000, left) })
    })
    await sleep(300)
    assert.ok(await ui.page.evaluate(() => window.__ww.game.state.day.patternedMs) > 700000, 'the day is nearly used')
    await takeOff(ui)
    const by = await planner(ui, await stepNow(ui))
    await fly(ui, by, { kites: 1 })
    await ui.state('recap', 8000); await sleep(800); await ui.seen('twelve-minutes')
    await showsNow(ui, ['cap.minutes'])
    return ui
  },
  // Level 5, and a kite over long before the voice is: the voice finishes, then the call.
  async voiceEnding(browser) {
    const ui = await player(browser)
    await toFly(ui, 'level5'); await takeOff(ui); await listen(ui)
    await fly(ui, () => [400, 1300, 400, 1300], { kites: 1, called: true })
    await sawLines(ui, ['relay.stillTalking'])
    return ui
  },
  // Away for more than half an hour in the middle of a round.
  async lateAway(browser) {
    const ui = await player(browser)
    await toFly(ui, 'level2'); await takeOff(ui)
    const by = await planner(ui, await stepNow(ui))
    await fly(ui, by, { kites: 2 })
    await ui.page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')) })
    await sleep(300)
    await ui.page.evaluate(() => { const { clock } = window.__ww.game; clock.shift(clock.offset + 31 * 60000); delete document.hidden; document.dispatchEvent(new Event('visibilitychange')) })
    await sleep(500); await ui.seen('late-away')
    await showsNow(ui, [['away.late', { n: 2 }]])
    assert.ok(await ui.page.$('dialog[open] [data-exit="dizzy"]'), 'dizzy is on the card that covers it')
    await ui.tap('[data-late]'); await ui.state('recap')
    return ui
  },
  // The other ways of pressing, each through a whole round at speed, and what they look like.
  async ways(browser) {
    const ui = await player(browser)
    for (const way of ['begin', 'thumb', 'touches']) {
      await toFly(ui, 'level2')
      await ui.page.evaluate((id) => window.__ww.game.set('control', id), way)
      await takeOff(ui); await ui.state('wait'); await sleep(500); await ui.seen(`way-${way}-wait`)
      await ui.page.evaluate(() => window.__ww.auto({ on: true, speed: 4, skill: 1 }))
      await sleep(1600); await ui.seen(`way-${way}-kite`)
      await ui.state('recap', 60000)
      await ui.page.evaluate(() => window.__ww.auto({ on: false }))
      const { mine } = await saved(ui)
      assert.deepEqual(mine.filter((f) => f.type === 'kite').map((f) => f.kite.success), Array(6).fill(true), way)
    }
    return ui
  },
  // From the first visit on, the breather plays and presses the main button, 16 times as
  // fast. Nothing may break, and days have to pass. About a quarter of an hour.
  career: career('new'),
  careerFromThePicks: career('picks'),
  careerFromTheEnding: career('ending'),
  // Less motion: the bead steps from part to part, and a finished kite is simply in the sky.
  async still(browser) {
    const ui = await player(browser)
    await ui.page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
    await toFly(ui, 'level2'); await takeOff(ui)
    await fly(ui, await planner(ui, await stepNow(ui)), { kites: 2, shots: 'still' })
    return ui
  },
  // A film of a round at its real speed, about ten pictures a second, to see a finished kite leave.
  async film(browser) {
    const ui = await player(browser)
    await toFly(ui, 'level2'); await takeOff(ui); await ui.state('wait')
    const by = await planner(ui, await stepNow(ui))
    let n = 0
    ui.cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      ui.cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
      if (n++ % 3 === 0) writeFileSync(`${SHOTS}/film-${SIZE}-${Math.round(metadata.timestamp * 1000) % 10000000}.jpg`, Buffer.from(data, 'base64'))
    })
    await ui.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, everyNthFrame: 2 })
    const { played } = await fly(ui, by)
    await sleep(2800)
    await ui.cdp.send('Page.stopScreencast')
    await ui.state('recap', 8000)
    await check(ui, played)
    return ui
  },
  // How even the frames are while a kite is drawn, on a processor four times slower.
  async smooth(browser) {
    const ui = await player(browser)
    await toFly(ui, 'level2'); await takeOff(ui); await ui.state('wait')
    await ui.page.emulateCPUThrottling(4)
    const by = await planner(ui, await stepNow(ui))
    await ui.page.evaluate(() => { window.__gaps = []; let was = performance.now(); const f = (t) => { window.__gaps.push(t - was); was = t; requestAnimationFrame(f) }; requestAnimationFrame(f) })
    await fly(ui, by, { kites: 3 })
    const gaps = (await ui.page.evaluate(() => window.__gaps)).slice(5).sort((a, b) => a - b)
    const at = (share) => gaps[Math.floor(gaps.length * share)].toFixed(0)
    console.log(`  frames: ${gaps.length}, middle ${at(0.5)} ms, 95 in 100 under ${at(0.95)} ms, 99 under ${at(0.99)} ms, longest ${at(0.9999)} ms`)
    return ui
  },
  // A second tab: one flies at a time (F12).
  async twoTabs(browser) {
    const ui = await player(browser)
    await toFly(ui, 'level2'); await takeOff(ui); await ui.state('wait')
    const other = await ui.context.newPage()
    await other.goto(`${BASE}/windward/play?dev`, { waitUntil: 'load' })
    await other.waitForSelector('[data-fly]:not(:disabled)', { timeout: 25000 })
    await sleep(450)
    await other.evaluate(() => document.querySelector('[data-fly]').click())
    await sleep(800)
    await other.screenshot({ path: `${SHOTS}/${SIZE}-two-tabs.png` })
    const [text] = await wordsOf(ui, ['away.elsewhere'])
    assert.ok((await other.evaluate(() => document.body.textContent)).includes(text))
    return ui
  },
})

// ── faults found by the second review, each with the check that finds it again ──

const hide = (ui) => ui.page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')) })
const show = (ui) => ui.page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')) })
const flyFast = (ui, on = true) => ui.page.evaluate((o) => window.__ww.auto({ on: o, speed: o ? 8 : 1, skill: 1, buttons: false }), on)
// Two taps on one spot, as a thumb that bounces.
async function twice(ui, sel, gap = 170) {
  await ui.wait(sel); await sleep(500)
  const p = await ui.page.evaluate((q) => { const el = [...document.querySelectorAll(q)].filter((x) => x.getClientRects().length).at(-1); el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }, sel)
  const tap = () => (ui.touch ? ui.page.touchscreen.tap(p.x, p.y) : ui.page.mouse.click(p.x, p.y))
  await tap(); await sleep(gap); await tap(); await sleep(500)
}
const named = (facts, type) => facts.filter((f) => f.type === type)
const within = (ui, sel) => ui.page.evaluate((s) => { const b = document.querySelector(s)?.getBoundingClientRect(); return !!b && b.width > 0 && b.height > 0 && b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight + 1 && b.right <= innerWidth + 1 }, sel)

Object.assign(SCENES, {
  // X1. Away for a second with the sixth kite waiting for its call, and at a question.
  async awayAtTheEnd(browser) {
    let ui = await player(browser)
    await toFly(ui, 'level3'); await takeOff(ui); await ui.state('wait'); await flyFast(ui)
    await ui.page.waitForFunction(() => window.__ww.live.current?.round.kites.length === 6, { polling: 5, timeout: 90000 })
    await flyFast(ui, false); await hide(ui); await sleep(900); await show(ui); await sleep(400)
    assert.equal(await ui.page.$('[data-late]'), null, 'the round is still open')
    if (await ui.page.$('[data-stop="on"]')) await ui.tap('[data-stop="on"]')
    await sleep(500)
    await ui.tap('[data-call="4"]'); await ui.state('recap', 9000)
    assert.equal(named((await saved(ui)).mine, 'call').length, 6)
    ui = await player(browser)
    await toFly(ui, 'level5'); await takeOff(ui); await ui.state('wait'); await flyFast(ui)
    await ui.wait('[data-answer]', 90000); await flyFast(ui, false)
    await hide(ui); await sleep(900); await show(ui); await sleep(400)
    assert.equal(await ui.page.$('[data-late]'), null, 'the question is still open')
    if (await ui.page.$('[data-stop="on"]')) await ui.tap('[data-stop="on"]')
    await sleep(500)
    await sleep(500); await ui.tap('[data-answer="0"]'); await sleep(500); await ui.tap('[data-main]'); await ui.state('recap', 9000)
    return ui
  },
  // X2. One bouncing tap answers one thing: a waiting question, a question, a breath set aside.
  async bounce(browser) {
    let ui = await player(browser)
    await toFly(ui, 'waiting', { home: true })
    await ui.page.evaluate(async () => { const { roundFor } = await import('/src/games/Windward/career/index.js'); const { game } = window.__ww; game.start(roundFor(game.look(), '5.even'), { carded: true }) })
    await twice(ui, '.wwr-sheet [data-main]')
    assert.equal(named(await ui.facts(), 'answer').filter((f) => f.round === 'dev-waiting').length, 0, 'opening the question does not answer it')
    await twice(ui, '[data-answer="0"]')
    assert.ok(await ui.page.$('.wwr-said'), 'what was said is still up')
    ui = await player(browser)
    await toFly(ui, 'cell')
    await twice(ui, '[data-choice="aside"]')
    assert.equal(named(await ui.facts(), 'aside').length, 1)
    return ui
  },
  // X3. Back in the browser in the middle of a round, and forward again.
  async backAndForward(browser) {
    const ui = await player(browser)
    await ui.jump('level1')
    await ui.page.evaluate(() => window.__ww.game.fly()); await sleep(500)
    await ui.tap('[data-choice="skip"]'); await sleep(600); await takeOff(ui)
    await fly(ui, () => RULE.even, { kites: 1 })
    const begun = named(await ui.facts(), 'begun').length
    await ui.page.goBack(); await sleep(900)
    assert.equal(await ui.page.evaluate(() => window.__ww.game.view), 'home')
    await ui.page.goForward()
    await ui.wait('[data-stop="on"]', 8000); await sleep(400); await ui.seen('forward')
    await ui.tap('[data-stop="on"]'); await fly(ui, () => RULE.even, { kites: 1 })
    assert.equal(named(await ui.facts(), 'begun').length, begun, 'one round, gone on with')
    return ui
  },
  // X4. The page left open through the ten minutes after a dizzy press in the first round.
  async afterTen(browser) {
    const ui = await player(browser)
    await toFly(ui, 'first'); await takeOff(ui)
    await fly(ui, () => OWN, { kites: 2 })
    await ui.tap('[data-exit="dizzy"]'); await sleep(400); await ui.tap('dialog [data-main]'); await ui.state('resting')
    await ui.page.evaluate(() => { const { clock } = window.__ww.game; clock.shift(clock.offset + 11 * 60000); document.dispatchEvent(new Event('visibilitychange')) })
    await ui.wait('[data-own]'); await sleep(400); await ui.tap('[data-own]'); await ui.wait('[data-fly], .wwr-fly')
    return ui
  },
  // X5. A phone on its side: everything to be seen and pressed is on the screen.
  async sideways(browser) {
    const ui = await player(browser)
    for (const [width, height] of [[640, 360], [740, 360], [844, 390], [932, 430]]) {
      await ui.page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true })
      for (const way of ['flow', 'begin', 'thumb', 'touches']) {
        await ui.jump('level2'); await ui.page.evaluate((id) => window.__ww.game.set('control', id), way)
        await past(ui); await takeOff(ui); await ui.state('wait'); await sleep(700)
        if (way === 'flow' || width === 640) await ui.seen(`side-${width}-${way}`)
        for (const sel of ['[data-exit="dizzy"]', '[data-exit="stop"]', '.wwr-stage', '.wwr-line', way === 'thumb' ? '[data-track]' : `[data-pad="${way === 'touches' ? 'bottom' : 'out'}"]`, ...(way === 'begin' ? ['[data-begin]'] : [])]) {
          assert.ok(await within(ui, sel), `${sel} is on the screen at ${width}x${height}, ${way}`)
        }
        assert.ok(await ui.page.evaluate(() => document.querySelector('.wwr-stage').getBoundingClientRect().height) > 180, 'the sheet has room')
      }
    }
    await ui.jump('level3'); await ui.page.evaluate(() => window.__ww.game.set('control', 'flow')); await past(ui); await takeOff(ui); await ui.state('wait'); await flyFast(ui)
    await ui.page.waitForFunction(() => window.__ww.live.current?.round.kites.length === 1, { polling: 5, timeout: 30000 }); await flyFast(ui, false); await ui.wait('[data-call]'); await sleep(300)
    await ui.seen('side-call')
    for (const n of [1, 6]) assert.ok(await within(ui, `[data-call="${n}"]`))
    // The smallest one again: what a dizzy person is told, and the way on from a recap.
    await ui.page.setViewport({ width: 640, height: 360, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true })
    await ui.jump('even'); await past(ui); await sleep(300); await ui.seen('side-card'); assert.equal(await ui.page.evaluate(() => getComputedStyle(document.querySelector('.wwh-go')).position), 'static', 'the foot leaves room for the card'); await takeOff(ui); await ui.state('wait'); await flyFast(ui); await ui.state('recap', 60000); await flyFast(ui, false); await sleep(1500)
    await ui.seen('side-recap')
    assert.ok(await within(ui, '.wwr-ways [data-main]') && await within(ui, '.wwr-ways .ww-btn--quiet') && await within(ui, '.wwr-recap-head'))
    await ui.tap('[data-exit="dizzy"]'); await sleep(500); await ui.seen('side-dizzy')
    await dizzyShort(ui, 'dialog')
    return ui
  },
  // X7. A mark made, the round stopped before a breath, and the mark made again.
  async markedAgain(browser) {
    const ui = await player(browser)
    const mark = (share) => ui.page.evaluate((s) => { const el = document.querySelector('[data-line="calm"] input'); const b = el.getBoundingClientRect(); return { x: b.x + b.width * s, y: b.y + b.height / 2 } }, share).then(async (p) => { await sleep(400); if (ui.touch) await ui.page.touchscreen.tap(p.x, p.y); else await ui.page.mouse.click(p.x, p.y); await sleep(200) })
    await toFly(ui, 'guided'); await takeOff(ui); await ui.state('before'); await mark(0.2); await ui.tap('[data-main]'); await ui.state('wait')
    await ui.tap('[data-exit="stop"]'); await sleep(300); await ui.tap('[data-stop="end"]'); await ui.state('card')
    await takeOff(ui); await ui.state('before'); await mark(0.8); await ui.tap('[data-main]'); await ui.state('wait')
    await fly(ui, () => [600, 1500, 600, 1500], { kites: 1 })
    const { before } = await ui.page.evaluate(() => window.__ww.game.look().rounds.at(-1).ratings.calm)
    assert.ok(before.value > 70, `the later mark is the one kept: ${before.value}`)
    return ui
  },
  // X8. The game's own "less motion", with the phone asking for nothing: turned on and off again.
  async lessMotion(browser) {
    const ui = await player(browser)
    const moving = () => ui.page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)
    await ui.jump('level1'); await sleep(1200)
    assert.ok(await moving() > 0, 'the hill moves')
    await ui.page.evaluate(() => window.__ww.game.set('motion', true)); await sleep(500)
    assert.equal(await moving(), 0)
    await ui.page.evaluate(() => window.__ww.game.set('motion', false)); await sleep(500)
    assert.ok(await moving() > 0, 'and moves again')
    await toFly(ui, 'level2'); await ui.page.evaluate(() => window.__ww.game.set('motion', true)); await takeOff(ui); await sleep(600)
    assert.equal(await moving(), 0)
    return ui
  },
  // X10. The keyboard's place is kept after an answer and after a call.
  async focusKept(browser) {
    const ui = await player(browser)
    const at = () => ui.page.evaluate(() => { const a = document.activeElement; return a.matches('[data-main]') ? 'next' : a.matches('h1') ? 'heading' : a.matches('.wwr-call') ? 'call' : a.tagName })
    await toFly(ui, 'frames'); await takeOff(ui); await ui.state('wait'); await flyFast(ui)
    await ui.wait('[data-answer]', 90000); await flyFast(ui, false); await sleep(500)
    assert.equal(await at(), 'heading')
    await ui.page.focus('[data-answer="1"]'); await ui.page.keyboard.press('Enter'); await sleep(500)
    assert.equal(await at(), 'next')
    await ui.page.keyboard.press('Enter'); await sleep(500)
    assert.equal(await at(), 'heading')
    await toFly(ui, 'level3'); await takeOff(ui); await ui.state('wait'); await flyFast(ui)
    await ui.page.waitForFunction(() => window.__ww.live.current?.round.kites.length === 1, { polling: 5, timeout: 30000 }); await flyFast(ui, false)
    await ui.wait('[data-call]'); await sleep(500); assert.equal(await at(), 'call')
    await ui.page.keyboard.press('4'); await sleep(400)
    assert.equal(await at(), 'heading')
    return ui
  },
  // X13. For ten minutes after a breath "dizzy or short of air" is on every screen, and works there.
  async unwell(browser) {
    const ui = await player(browser)
    const missing = []
    const has = async (name) => { await sleep(700); if (!(await within(ui, '[data-exit="dizzy"]'))) missing.push(name); await ui.seen(`unwell-${name}`) }
    for (const id of ['meeting', 'closing', 'offer2', 'cap', 'picks', 'ending']) { await ui.jump(id); await has(id) }
    await ui.jump('six')
    for (const view of ['home', 'list', 'levels', 'chart', 'line', 'board', 'profile', 'settings', 'log']) { await ui.page.evaluate((v) => window.__ww.game.go(v), view); await has(view) }
    assert.deepEqual(missing, [])
    await ui.page.evaluate(() => window.__ww.game.go('list')); await sleep(600)
    const round = await ui.page.evaluate(() => window.__ww.game.state.rounds.at(-1).id)
    await ui.tap('[data-exit="dizzy"]'); await sleep(400)
    await dizzyShort(ui, 'dialog')
    assert.equal(named(await ui.facts(), 'dizzy').at(-1).round, round)
    await ui.tap('dialog [data-main]'); await sleep(600)
    assert.equal(await ui.page.evaluate(() => `${window.__ww.game.view} ${window.__ww.game.state.day.dizzy}`), 'home true')
    // And gone when the ten minutes are.
    await ui.jump('six'); await ui.page.evaluate(() => { const { clock } = window.__ww.game; clock.shift(clock.offset + 11 * 60000); document.dispatchEvent(new Event('visibilitychange')) }); await sleep(700)
    assert.equal(await ui.page.$('[data-exit="dizzy"]'), null)
    return ui
  },
  // X14. What a screen reader is told in two kites: no ordinary phase; with a voice, nothing but safety.
  async toldAloud(browser) {
    const ui = await player(browser)
    const told = async (id) => {
      await toFly(ui, id); await takeOff(ui); await ui.state('wait')
      await ui.page.evaluate(() => { window.__told = []; const o = new MutationObserver((ms) => { for (const m of ms) { const at = (m.target.nodeType === 1 ? m.target : m.target.parentElement)?.closest('[role=status], [aria-live]'); const t = at?.textContent.trim(); if (t && !at.closest('.wwd') && window.__told.at(-1) !== t) window.__told.push(t) } }); o.observe(document.body, { subtree: true, childList: true, characterData: true }) })
      const by = await planner(ui, await stepNow(ui))
      await fly(ui, by, { kites: 2, called: id === 'level4' })
      return ui.page.evaluate(() => window.__told)
    }
    const phases = await wordsOf(ui, ['rest', 'in', 'pause', 'out'].flatMap((p) => [`press.flow.hint.${p}`, `play.phase.${p}`]))
    const plan = await told('level2')
    assert.deepEqual(plan.filter((t) => phases.includes(t)), [])
    assert.ok(plan.length > 0, 'the facts and the way in are still told')
    const voiced = await told('level4')
    const whole = await ui.page.evaluate(() => [...window.__told].filter((t) => t.length > 45))
    assert.deepEqual(voiced.filter((t) => !whole.includes(t)), [], 'nothing but the passage itself')
    return ui
  },
})

// ── faults found by a stranger's play ──

const shut = (ui) => ui.page.evaluate(() => {           // every button of the foot is on the screen, "next" first and widest (Y7, Y14)
  const all = [...document.querySelectorAll('.wwr-ways .ww-btn')].map((b) => b.getBoundingClientRect())
  return { seen: all.every((b) => b.top >= 0 && b.bottom <= innerHeight + 1), under: all.every((b, n) => !n || b.top >= all[n - 1].bottom), main: document.querySelector('.wwr-ways .ww-btn').matches('[data-main]') }
})
const goodFoot = { seen: true, under: true, main: true }
const flyAll = async (ui, id, skill) => {
  await toFly(ui, id); await takeOff(ui); await sleep(500)
  await ui.page.evaluate((k) => window.__ww.auto({ on: true, speed: 8, skill: k, buttons: false }), skill)
}

Object.assign(SCENES, {
  // Y2. Taps, and "breathe in" first: the line answers the first one.
  async tapping(browser) {
    const ui = await player(browser)
    await toFly(ui, 'first'); await takeOff(ui); await ui.state('wait'); await sleep(400)
    const line = () => ui.page.evaluate(() => (document.querySelector('.wwr-join p') ?? document.querySelector('.wwr-line')).textContent.trim())
    const [hold, first] = await wordsOf(ui, ['press.flow.tip.hold', 'press.flow.tip.outFirst'])
    await ui.hold.down('out'); await sleep(120); await ui.hold.up('out'); await sleep(200)
    assert.equal(await line(), hold); await ui.seen('tapped')
    await ui.hold.down('out'); await sleep(1500); assert.notEqual(await line(), hold, 'gone once they hold'); await ui.hold.up('out')
    await toFly(ui, 'first'); await takeOff(ui); await ui.state('wait'); await sleep(400)
    await ui.hold.down('in'); await sleep(600); assert.equal(await line(), first); await ui.hold.up('in')
    return ui
  },
  // Y3, Y7, Y14. A level 1 round with nothing met: its numbers, and no verdict in words.
  async noVerdict(browser) {
    const ui = await player(browser)
    await toFly(ui, 'even'); await takeOff(ui)
    await fly(ui, () => [500, 1500, 500, 3300]); await ui.state('recap', 8000); await sleep(2500)
    const text = await ui.words()
    assert.ok(!/of 6|\bmet\b/.test(text), text)
    assert.ok(await ui.page.$('[data-line="recap.shape"]') && await ui.page.$('[data-line="recap.fine"]'))
    assert.deepEqual(await shut(ui), goodFoot)
    await ui.seen('no-verdict')
    return ui
  },
  // Y6 and Y9. The note of the last kite is never on the sheet with the big instruction, and what
  // to do now is on the screen whatever else is said.
  async oneThing(browser) {
    const ui = await player(browser)
    await toFly(ui, 'first'); await takeOff(ui)
    await ui.page.evaluate(() => {
      window.__both = 0; window.__alone = 0; window.__slow = 0
      setInterval(() => {
        if (document.querySelector('.wwr-join') && document.querySelector('.wwr-fact p')) window.__both++
        const note = document.querySelector('[data-note]')
        if (note?.textContent === window.__ww.game.say('cue.slowDown')) window.__slow++
        if (note && !note.previousSibling && !document.querySelector('.wwr-join')) window.__alone++
      }, 40)
    })
    await fly(ui, () => [350, 900, 320, 1000], { kites: 3 })
    await ui.seen('slow-down')
    await ui.tap('[data-exit="stop"]'); await ui.tap('[data-stop="on"]'); await sleep(4000); await ui.seen('after-stop')
    const got = await ui.page.evaluate(() => [window.__both, window.__alone, window.__slow > 0])
    assert.deepEqual(got, [0, 0, true])
    return ui
  },
  // Y7, Y12, Y14, Y18. The recaps of levels 3 to 5: the way on is always in sight.
  async feet(browser) {
    const ui = await player(browser)
    for (const id of ['level3', 'level4', 'heart', 'frames']) {
      await flyAll(ui, id, id === 'frames' ? 1 : 0.6)
      for (let n = 0; n < 900 && !(await ui.page.$('[data-state="recap"]')); n++) {
        await sleep(100)
        const call = await ui.page.$('[data-call="5"]'); if (call) { await sleep(350); await ui.page.evaluate(() => document.querySelector('[data-call="5"]')?.click()) }
        const ask = await ui.page.$('[data-answer="0"], .wwr-ask [data-main]'); if (ask) { await sleep(400); await ui.page.evaluate(() => {
          const all = document.querySelectorAll('[data-answer]')         // the first question is answered "i didn't catch it"
          if (all.length) { all[window.__asked ? 0 : all.length - 1].click(); window.__asked = true } else document.querySelector('.wwr-ask [data-main]')?.click()
        }) }
      }
      await ui.state('recap'); await flyFast(ui, false); await sleep(3000)
      assert.deepEqual(await shut(ui), goodFoot, id)
      await ui.seen(`foot-${id}`)
      if (id === 'level3' || id === 'level4') assert.equal(await ui.page.evaluate(() => document.querySelectorAll('[data-under]').length), 6, id)
      if (id === 'frames') {
        const view = await ui.page.evaluate(() => { const r = window.__ww.game.look().rounds.at(-1); const said = Object.values(r.answers); return { slots: r.slots, right: said.filter((a) => a.right).length, of: said.length, fit: r.kites.map((k) => k.fit) } })
        assert.deepEqual(view.slots, view.fit.map((f) => (f ? 'yes' : 'no')), 'a kite that fit is filled, whatever was answered')
        assert.ok(view.right < view.of, `one answer at least was not right: ${view.right} of ${view.of}`)
        await showsNow(ui, [['relay.answers', { k: view.right, n: view.of }]])
      }
    }
    return ui
  },
})

let failed = 0
for (const name of NAMES === 'all' ? Object.keys(SCENES).filter((n) => !n.startsWith('career')) : NAMES.split(',')) {
  const browser = await launch()
  try {
    const ui = await SCENES[name](browser)
    assert.deepEqual(ui.errors, [], 'errors on the page')
    assert.deepEqual(ui.away, [], 'something was asked of another site')
    if (ui.found.length) failed++
    console.log(`ok    ${name} ${SIZE} ${INPUT}${ui.found.length ? ` (${ui.found.length} faults)` : ''}`)
  } catch (e) {
    failed++
    console.log(`FAIL  ${name} ${SIZE} ${INPUT}: ${e.message}`)
    const [page] = (await browser.browserContexts().at(-1).pages()).slice(-1)
    await page?.screenshot({ path: `${SHOTS}/FAIL-${name}.png` }).catch(() => {})
  } finally { await browser.close() }
}
process.exitCode = failed ? 1 : 0
