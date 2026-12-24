// Walks the places by keyboard alone in a muted headless Chrome, and checks what is written.
//   node src/games/Windward/screens/places/bench/keys.mjs <url> [part of a name]

import assert from 'node:assert/strict'
import process from 'node:process'
import puppeteer from 'puppeteer-core'

const [, , BASE = 'http://localhost:5410', ONLY = ''] = process.argv
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] })
const errors = []

async function open(book, at, { more = '', wide = false } = {}) {
  const page = await browser.newPage()
  await page.setViewport(wide ? { width: 1280, height: 800 } : { width: 390, height: 844 })
  page.on('pageerror', (e) => errors.push(`${at}: ${e.message}`))
  await page.goto(`${BASE}/src/games/Windward/screens/places/bench/index.html?book=${book}${more}&at=${encodeURIComponent(at)}`, { waitUntil: 'networkidle0', timeout: 90000 })
  await page.waitForSelector('[data-screen]')
  await sleep(200)
  const on = () => page.evaluate(() => { const e = document.activeElement; return { tag: e.tagName, text: e === document.body ? '' : (e.getAttribute('aria-label') || e.textContent).trim(), row: e.dataset.row ?? e.dataset.cell ?? null, type: e.type ?? null } })
  const seen = () => page.$eval('#bench', (e) => JSON.parse(e.textContent))
  const press = async (key) => { await page.keyboard.press(key); await sleep(180) }
  // Tab until the thing that says this has focus. No mouse anywhere.
  const to = async (words, most = 60) => {
    for (let i = 0; i < most; i++) { const now = await on(); if (now.text.startsWith(words) || now.row === words) return now; await press('Tab') }
    throw new Error(`${at}: no way to "${words}" by Tab`)
  }
  return { page, on, seen, press, to, go: async (words) => { await to(words); await press('Enter'); await page.waitForSelector('main button, main h1', { timeout: 20000 }); await sleep(60) } }
}
const step = async (name, work) => { if (name.includes(ONLY)) { await work(); console.log('ok', name) } }

await step('home: the title has focus, Tab reaches every sign and the button', async () => {
  const p = await open('both', '')
  assert.equal((await p.on()).text, 'windward')
  for (const words of ['profile', "fly today's kites", 'your calm kite', 'your lively kite', 'kite list', 'the line of kites', "the forecaster's board", 'the wind chart']) await p.to(words, 14)
  await p.press('Enter')
  assert.equal((await p.seen()).view, 'chart')
})
await step('home: the main button starts today, and is written down once', async () => {
  const p = await open('level1', '')
  const { facts } = await p.seen()
  await p.go("fly today's kites")
  const now = await p.seen()
  assert.deepEqual([now.view, now.step, now.facts], ['play', 'round', facts + 1])
})
await step('list: a row opens its card and gives the focus back', async () => {
  const p = await open('level1', 'list')
  assert.equal((await p.on()).text, 'level 1')
  await p.go('1.square')
  assert.deepEqual([(await p.on()).tag, (await p.on()).text], ['H2', 'square sail'])
  await p.go('back to the list')
  assert.equal((await p.on()).row, '1.square')
})
await step('card: the size is changed with the arrows, and the round starts at once', async () => {
  const p = await open('level2', 'list?level=2&row=longTail')
  const { facts } = await p.seen()
  await p.go('kite size')
  await p.press('Tab')
  assert.equal((await p.on()).type, 'radio')
  await p.press('ArrowDown')
  assert.equal((await p.seen()).facts, facts + 1)
  assert.ok((await p.page.$eval('[data-card]', (e) => e.textContent)).includes('in 3.2pause 0.5out 4.8rest 0.5'))
  await p.go('fly this one')
  assert.deepEqual([(await p.seen()).view, /^level|^round/.test((await p.seen()).step)], ['play', true])
})
await step('list on a wide page: the next kite is already open beside it', async () => {
  const p = await open('level1', 'list', { wide: true })
  assert.equal(await p.page.$eval('[data-card]', (e) => e.dataset.card), '1.tallTop')
  assert.equal((await p.on()).text, 'level 1')
})
await step('list: a shut row is text with its reason, and no button', async () => {
  const p = await open('level2', 'list?level=3')
  assert.equal(await p.page.$$eval('button[data-row]', (e) => e.length), 0)
  assert.equal(await p.page.$$eval('.ww-row--locked', (e) => e.every((r) => /opens/.test(r.textContent))), true)
})
await step('levels: the next level opens from the hill', async () => {
  const p = await open('ready2', 'levels')
  await p.go('open level 2')
  assert.equal((await p.seen()).view, 'list')
  assert.equal(await p.page.$eval('h1', (e) => e.textContent), 'level 2')
})
await step('chart: a pick is untied, tied elsewhere, and each is one fact', async () => {
  const p = await open('picked', 'chart')
  const { facts } = await p.seen()
  await p.go('longTail.slower')
  await p.go('untie it')
  await p.go('back')
  assert.equal((await p.on()).row, 'longTail.slower')
  await p.go('even.yours')
  await p.go('make this my calm kite')
  assert.equal((await p.seen()).facts, facts + 2)
  await p.go('back')
  assert.ok((await p.on()).text.includes('your calm kite'))
})
await step('chart: the first pass starts only from its button', async () => {
  const p = await open('nineOpen', 'chart')
  const { facts } = await p.seen()
  await p.go('fly the nine breaths')
  assert.deepEqual([(await p.seen()).view, (await p.seen()).facts], ['play', facts + 2])
})
await step('board: today is flown once', async () => {
  assert.equal(await (await open('both', 'board')).page.$$eval('[data-main], .wwh-go button', (e) => e.length), 0)
  const p = await open('nineOpen', 'board')
  await p.go('fly this one')
  assert.equal((await p.seen()).view, 'play')
})
await step('log book: an episode plays, says where it is, and stops', async () => {
  const p = await open('relay', 'log?episode=ferry.1')
  await p.go('play it')
  await p.page.waitForFunction(() => document.querySelectorAll('.is-said').length === 1, { timeout: 8000 })
  await p.page.waitForFunction(() => document.querySelectorAll('.wwh-pieces li')[1].className === 'is-said', { timeout: 20000 })
  await p.go('stop playing')
  assert.equal(await p.page.$$eval('.is-said', (e) => e.length), 0)
})
await step('settings: copy, clear, put back', async () => {
  const p = await open('level1', 'settings')
  await p.page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')) })
  const { facts } = await p.seen()
  await p.go('copy my records')
  const text = await p.page.$eval('textarea', (e) => e.value)
  assert.equal(JSON.parse(text).records.length, facts)
  await p.go('delete everything')
  assert.equal((await p.on()).text, 'leave them be')          // the safe answer has focus
  await p.press('Escape')
  assert.equal((await p.seen()).facts, facts)
  await p.go('delete everything')
  await p.press('Tab'); await p.press('Enter')
  await sleep(700)
  assert.deepEqual([(await p.seen()).facts, (await p.seen()).view, (await p.seen()).step], [0, 'play', 'welcome'])
})
async function restore(q, text) {
  await q.go('put records back')
  await q.page.$eval('textarea', (e) => e.focus())
  const paste = async (v) => q.page.evaluate((t) => { const e = document.querySelector('textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, t); e.dispatchEvent(new Event('input', { bubbles: true })) }, v)
  await paste('not kites')
  await q.go('put them back')
  assert.match(await q.page.$eval('[role=status]', (e) => e.textContent), /could not be read/)
  await paste(text)
  const { facts } = await q.seen()
  await q.go('put them back')
  assert.match(await q.page.$eval('[role=status]', (e) => e.textContent), /^put back/)
  await sleep(1000)
  return (await q.seen()).facts - facts
}
const copyOf = async (book) => {
  const p = await open(book, 'settings')
  await p.page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')) })
  await p.go('copy my records')
  return p.page.$eval('textarea', (e) => e.value)
}
await step('settings: records go back on another device', async () => {
  const text = await copyOf('one')
  assert.equal(await restore(await open('level1', 'settings'), text) >= 0, true)
})
await step('settings: records from a clock a day ahead do not stop the page', async () => {
  const text = await copyOf('level1')
  const more = await Promise.race([restore(await open('nothing', 'settings'), text), sleep(30000).then(() => Infinity)])
  assert.ok(more <= JSON.parse(text).records.length + 2, `${more} facts were written`)
})
await step('settings: all weather is asked about, and goes off with one press', async () => {
  const p = await open('relay', 'settings')
  const { facts } = await p.seen()
  await p.page.focus('input[name=wwh-dial]:checked'); await p.press('ArrowRight')
  assert.equal((await p.seen()).facts, facts)
  await p.go('turn it on')
  assert.equal((await p.seen()).facts, facts + 1)
  await p.page.focus('input[name=wwh-dial]:checked'); await p.press('ArrowLeft')
  assert.equal((await p.seen()).facts, facts + 2)
})
await step('nothing anywhere asks for an email or a password', async () => {
  for (const at of ['keep', 'profile', 'settings']) assert.equal(await (await open('everything', at)).page.$$eval('input:not([type=radio])', (e) => e.length), 0)
})
await step('saving fails: it is said, and the kites are still there', async () => {
  const p = await open('level1', '', { more: '&store=blocked' })
  assert.match(await p.page.$eval('[role=status]', (e) => e.textContent), /not saving/)
})
await step('home: with the six used, the button is the own kite', async () => {
  const p = await open('six', '')
  assert.equal(await p.page.$eval('.wwh-fly', (e) => e.textContent), 'fly my own kite')
  await p.go('fly my own kite')
  assert.deepEqual([(await p.seen()).view, (await p.seen()).key], ['play', '1.own'])
})
await step('hut: without sound the card says the words are shown, and can turn it on', async () => {
  const p = await open('quiet', 'list?level=5&row=even')
  const fold = () => p.page.$$eval('summary', (e) => e.map((x) => x.textContent).find((t) => t.startsWith('the words')))
  assert.equal(await fold(), 'the wordsshow the words instead')
  await p.go('the words')
  await p.go('go on with sound')
  assert.equal(await fold(), 'the wordsvoice only')
})
await step('sound: the set in the hut is switched off in every place', async () => {
  const p = await open('relay', 'board')
  const heard = await p.page.evaluate(async () => {
    const { game } = window.__places
    const out = []
    const { radio, bed } = game.sound
    let on = null
    game.sound.radio = (v) => { on = v; radio(v) }
    game.sound.bed = (v) => { on ??= 'left on'; bed(v) }
    for (const at of ['home', 'levels', 'list', 'chart', 'line', 'log', 'profile', 'settings', 'keep', 'board']) {
      on = null
      window.__places.game.go(at)
      for (let ms = 0; ms < 8000 && !document.querySelector(`[data-screen=${at}]`); ms += 50) await new Promise((r) => setTimeout(r, 50))
      await new Promise((r) => setTimeout(r, 150))
      out.push([at, on])
    }
    return out
  })
  assert.deepEqual(heard.filter(([, on]) => on !== false), [])
})
await step('dizzy: the button is on every place for ten minutes after a breath, and no longer', async () => {
  const up = (p) => p.page.$$eval('.wwg-unwell button', (e) => e.filter((b) => b.getBoundingClientRect().height >= 48).length)
  for (const at of ['', 'levels', 'list', 'list?level=1&row=slow', 'board', 'chart', 'line', 'log', 'profile', 'settings', 'keep']) assert.equal(await up(await open('just', at)), 1, at || 'home')
  assert.equal(await up(await open('level1', 'list')), 0)
  for (const at of ['levels', 'list', 'chart', 'line', 'profile', 'settings']) {
    const far = await open('just', at)
    const seen = await far.page.evaluate(async () => { window.scrollTo(0, 1e6); await new Promise((r) => setTimeout(r, 200)); const b = document.querySelector('.wwg-unwell button').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && document.elementFromPoint(b.x + 20, b.y + 20)?.closest('.wwg-unwell') !== null })
    assert.ok(seen, `${at}, scrolled to its end`)
  }
  const p = await open('just', 'list')
  const { facts } = await p.seen()
  await p.go('i feel dizzy or short of air')
  assert.equal((await p.seen()).facts, facts + 1)
  assert.ok(await p.page.evaluate(() => window.__places.game.state.day.dizzy))
})
await step('less motion: the switch in settings stops the scenery and the flying kites on home', async () => {
  const p = await open('both', 'settings')
  const moving = () => p.page.evaluate(async () => {
    const life = document.getAnimations().filter((a) => a.playState === 'running').length
    const sky = document.querySelector('.wwh-air canvas')
    const look = () => sky.toDataURL()
    const seen = new Set()
    for (let i = 0; i < 8; i++) { seen.add(look()); await new Promise((r) => setTimeout(r, 120)) }
    return { life, pictures: seen.size }
  })
  const home = async () => { await p.page.evaluate(() => window.__places.game.go('home')); await p.page.waitForSelector('.wwh-air canvas'); await sleep(1500) }
  await home()
  const before = await moving()
  assert.ok(before.life > 0 && before.pictures > 2, JSON.stringify(before))
  await p.page.evaluate(() => window.__places.game.set('motion', true))
  await sleep(800)
  assert.deepEqual(await moving(), { life: 0, pictures: 1 })
})
await browser.close()
assert.deepEqual(errors, [])
console.log('all clear')
