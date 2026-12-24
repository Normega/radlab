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
async function takeOff(ui, sel = '[data-fly]') { await ui.wait(`${sel}:not(:disabled)`, 25000); await ui.tap(sel) }
async function rate(ui, lines) {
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
    for (let n = 0; n < ask; n++) { await ui.tap('[data-answer="0"]'); if (n === 0) await ui.seen(`${id}-8-said`); await ui.tap('[data-main]') }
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
  for (const text of await wordsOf(ui, ids)) assert.ok(seen.includes(text), `"${text}" never showed. shown: ${seen.join(' | ')}`)
}
async function showsNow(ui, ids) {
  const page = await ui.page.evaluate(() => document.body.textContent)
  for (const text of await wordsOf(ui, ids)) assert.ok(page.includes(text), `"${text}" is not on the screen`)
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
    await showsNow(ui, [['recap.ownQuick', { median: 2600 }]])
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
    await showsNow(ui, ['safe.1', 'safe.2', 'safe.3', 'dizzy.emergency', 'dizzy.sit', 'dizzy.wait', 'dizzy.day'])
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
    await showsNow(ui, ['first.dizzy', 'first.close', 'safe.1', 'safe.2', 'safe.3', 'dizzy.emergency'])
    const text = await ui.words()
    assert.equal(text.split('you pressed').length - 1, 1, 'said once')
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
    await ui.tap('.wwr-late [data-main]'); await ui.state('recap')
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
    await other.evaluate(() => document.querySelector('[data-fly]').click())
    await sleep(800)
    await other.screenshot({ path: `${SHOTS}/${SIZE}-two-tabs.png` })
    const [text] = await wordsOf(ui, ['away.elsewhere'])
    assert.ok((await other.evaluate(() => document.body.textContent)).includes(text))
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
