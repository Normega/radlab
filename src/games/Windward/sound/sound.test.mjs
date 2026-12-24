import assert from 'node:assert/strict'
import { test } from 'node:test'
import { guideSchedule } from '../core/index.js'
import { BEDS, PLACES, bedFor, makeNear, planBed } from './beds.js'
import { ATTACK, BELLS, bellTimes, makeBell, mayRing } from './bells.js'
import { cardTime, readAnchor } from './clock.js'
import { createSound } from './createSound.js'
import { filter, fromDb, loudness, peakOf, pinkLoop, seeded, toDb } from './dsp.js'
import { LEVELS, PAPER_PEAK, VOICE } from './levels.js'
import { SOUNDS } from './names.js'
import { PAPER, makePaper } from './paper.js'

const FS = 24000
const close = (a, b, by, why) => assert.ok(Math.abs(a - b) <= by, `${why ?? ''} ${a} is not within ${by} of ${b}`)

test('loudness agrees with the standard: a full 997 Hz sine is -3.0 LUFS', () => {
  for (const fs of [24000, 44100, 48000]) {
    const x = Float32Array.from({ length: fs }, (_, i) => Math.sin(2 * Math.PI * 997 * i / fs))
    close(loudness(x, fs), -3.01, 0.1, `at ${fs}`)
  }
})

test('every paper sound starts and ends on silence, holds its level and stays under its peak', () => {
  for (const [name, { lufs }] of Object.entries(PAPER)) {
    for (let seed = 1; seed <= 5; seed++) {
      const x = makePaper(name, FS, seeded(seed))
      assert.ok(x.every(Number.isFinite), name)
      assert.equal(Math.abs(x[0]), 0, name)
      assert.ok(Math.abs(x.at(-1)) < 1e-4, name)
      close(loudness(x, FS), lufs, 0.6, name)
      assert.ok(toDb(peakOf(x)) <= PAPER_PEAK, name)
      assert.ok(x.length / FS <= 1.7, name)
    }
  }
})

test('levels: paper well under the bells, everything well under a voice', () => {
  const paper = Math.max(...Object.values(PAPER).map((p) => p.lufs))
  assert.ok(LEVELS.bell - paper >= 8)
  assert.ok(LEVELS.stampBell <= LEVELS.bell)
  assert.ok(VOICE - LEVELS.bell >= 9)
  for (const quiet of ['bed', 'carrier', 'breeze']) assert.ok(LEVELS[quiet] <= paper - 3, quiet)
})

test('the same seed is the same sound; another seed is another take', () => {
  const a = makePaper('tear', FS, seeded(3)), b = makePaper('tear', FS, seeded(3)), c = makePaper('tear', FS, seeded(4))
  assert.deepEqual(a, b)
  let dot = 0, aa = 0, cc = 0
  for (let i = 0; i < Math.min(a.length, c.length); i++) { dot += a[i] * c[i]; aa += a[i] ** 2; cc += c[i] ** 2 }
  assert.ok(Math.abs(dot / Math.sqrt(aa * cc)) < 0.2)
})

test('no kite is louder, longer or brighter than another: only its outline is heard', () => {
  const kites = [[500, 5000, 500, 5000], [3000, 3000, 3000, 3000], [2500, 4000, 500, 4000], [500, 1500, 500, 1500], [4000, 1000, 4000, 1000]]
  const bright = (x) => loudness(filter(x, FS, 'high', 1500), FS) - loudness(x, FS)
  const all = kites.map((parts) => [1, 2, 3].map((s) => makePaper('flight', FS, seeded(s), { parts })))
  const lengths = new Set(all.flat().map((x) => x.length))
  assert.equal(lengths.size, 1)
  const loud = all.flat().map((x) => loudness(x, FS))
  assert.ok(Math.max(...loud) - Math.min(...loud) < 0.5)
  const tone = all.map((takes) => takes.reduce((a, x) => a + bright(x), 0) / 3)
  assert.ok(Math.max(...tone) - Math.min(...tone) < 3, String(tone))
})

test('bells: right pitch, slow attack, and still there on a phone speaker', () => {
  for (const [name, { hz }] of Object.entries(BELLS)) {
    const x = makeBell(name, FS)
    // The strongest pitch near where it should be.
    const at = (f) => { let re = 0, im = 0; for (let i = 0; i < FS; i++) { const w = 2 * Math.PI * f * i / FS; re += x[i + 4800] * Math.cos(w); im += x[i + 4800] * Math.sin(w) } return Math.hypot(re, im) }
    let best = 0, found = 0
    for (let f = hz - 10; f <= hz + 10; f += 0.5) { const v = at(f); if (v > best) { best = v; found = f } }
    close(found, hz, 0.75, name)
    assert.ok(peakOf(x.subarray(0, Math.round(0.005 * FS))) < 0.1 * peakOf(x), `${name} begins gently`)
    assert.equal(ATTACK, 0.12)
    const phone = filter(filter(x, FS, 'high', 500), FS, 'high', 500)
    assert.ok(loudness(phone, FS) > -46, `${name} on a phone: ${loudness(phone, FS)}`)
  }
})

test('the bells of a kite follow the plan, and nothing rings on begin', () => {
  const even = guideSchedule('even', 'full')
  assert.deepEqual(bellTimes(even), [
    { bell: 'in', at: 500 }, { bell: 'pause', at: 5500 }, { bell: 'out', at: 6000 }, { bell: 'rest', at: 11000 }])
  assert.deepEqual(bellTimes(guideSchedule('square', 'small')).map((b) => b.at), [2000, 4000, 6000, 8000])
})

test('nothing may ring where a kite is flown from memory or has no plan', () => {
  for (const kind of ['heart', 'lastflight', 'own', 'rule', undefined]) assert.equal(mayRing({ kind }), false, kind)
  for (const kind of ['plan', 'wind', 'hidden', 'through', 'listen']) assert.equal(mayRing({ kind }), true, kind)
  assert.equal(mayRing(undefined), false)
})

test('beds: chunks join up, and nothing in them keeps time', () => {
  for (const place of PLACES) {
    const whole = planBed(place, seeded(5), 0, 3600, {})
    for (const [k, recipe] of BEDS[place].near.entries()) {
      const times = whole.near.filter((n) => n.name === recipe.name).map((n) => n.at)
      const gaps = times.slice(1).map((t, i) => t - times[i])
      assert.ok(Math.min(...gaps) >= recipe.wait[0] && Math.max(...gaps) <= recipe.wait[1], `${place} ${k}`)
      const mean = gaps.reduce((a, b) => a + b) / gaps.length
      const spread = Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length)
      assert.ok(spread / mean > 0.2, `${place} ${recipe.name} is too even`)
    }
    const state = {}, rand = seeded(5), moves = []
    for (let t = 0; t < 600; t += 30) moves.push(...planBed(place, rand, t, t + 30, state).moves)
    BEDS[place].air.forEach((a, layer) => {
      const at = moves.filter((m) => m.layer === layer).map((m) => m.at)
      assert.ok(at.every((t, i) => i === 0 || (t > at[i - 1] && t - at[i - 1] <= 26)), place)
    })
    for (const n of BEDS[place].near) close(loudness(makeNear(n.name, FS, seeded(2), -50), FS), -50, 0.8, n.name)
  }
  assert.equal(bedFor('home'), 'shed')
  assert.equal(bedFor('nowhere'), null)
})

test('the wind joins its own end without a step', () => {
  const x = pinkLoop(3, FS, seeded(1))
  let step = 0
  for (let i = 1; i < x.length; i++) step = Math.max(step, Math.abs(x[i] - x[i - 1]))
  assert.ok(Math.abs(x[0] - x.at(-1)) <= step)
})

test('clocks: a good stamp is used, a bad one is not', () => {
  const good = { currentTime: 10.1, outputLatency: 0.02, getOutputTimestamp: () => ({ contextTime: 10, performanceTime: 5000 }) }
  const a = readAnchor(good, 5010)
  close(cardTime(a, 6010), 11.01, 1e-9)
  for (const stamp of [() => ({ contextTime: 0, performanceTime: 0 }), () => ({ contextTime: 3, performanceTime: 5000 }), () => { throw new Error('no') }]) {
    close(cardTime(readAnchor({ ...good, getOutputTimestamp: stamp }, 5010), 5010), 10.08, 1e-9)
  }
})

test('every sound on the sheet exists, and every sound is on the sheet', () => {
  const listed = SOUNDS.flatMap((g) => g.items.map((i) => i.name)).sort()
  const real = [...Object.keys(PAPER), ...Object.keys(BELLS).filter((b) => b !== 'stamp').map((b) => `bell.${b}`)].sort()
  assert.deepEqual(listed, real)
})

// ── a pretend card, to check what is asked of it and when ──
function pretend() {
  const time = { ms: 1000 }
  const started = []
  const param = (v) => ({ value: v, setValueAtTime() {}, setTargetAtTime() {}, setValueCurveAtTime() {}, cancelScheduledValues() {} })
  const node = (more = {}) => ({ connect(to) { return to }, disconnect() {}, gain: param(1), frequency: param(1), Q: param(1), pan: param(0), delayTime: param(0), ...more })
  const cards = []
  const makeContext = () => {
    const c = {
      state: 'suspended', base: 0, sampleRate: 48000, destination: node(), outputLatency: 0.05,
      get currentTime() { return c.state === 'running' ? (time.ms - c.base) / 1000 : c.held ?? 0 },
      go(state) { if (state === 'running') c.base = time.ms - (c.held ?? 0) * 1000; else c.held = c.currentTime; c.state = state; c.onstatechange?.() },
      resume() { if (c.state !== 'running' && !c.taken) c.go('running'); return Promise.resolve() },
      suspend() { if (c.state === 'running') c.go('suspended'); return Promise.resolve() },
      close() { c.state = 'closed'; return Promise.resolve() },
      createGain: () => node(), createDelay: () => node(), createBiquadFilter: () => node(), createStereoPanner: () => node(),
      createBuffer: (_, n, rate) => ({ length: n, duration: n / rate, copyToChannel() {} }),
      createBufferSource() {
        const s = node({ playbackRate: param(1), start(at = 0) { s.at = at; started.push(s) }, stop(at) { s.stopped = at ?? c.currentTime } })
        s.card = c
        return s
      },
    }
    cards.push(c)
    return c
  }
  const listeners = {}
  const on = (name, fn) => { (listeners[name] ??= []).push(fn) }
  const off = (name, fn) => { listeners[name] = (listeners[name] ?? []).filter((f) => f !== fn) }
  const win = { addEventListener: on, removeEventListener: off, navigator: { audioSession: { type: 'auto' } }, document: { hidden: false, addEventListener: on, removeEventListener: off } }
  const fire = (name) => (listeners[name] ?? []).forEach((f) => f({}))
  const bells = () => started.filter((s) => s.buffer.duration === 8)
  const sound = createSound({ now: () => time.ms, makeContext, win, rand: seeded(1) })
  return { time, started, cards, win, fire, bells, sound, listeners }
}

test('nothing starts before a press, or while sound is off', () => {
  const p = pretend()
  assert.equal(p.sound.play('cut'), false)
  p.sound.bed('shed'); p.sound.ring(guideSchedule('even', 'full'), 1000)
  assert.equal(p.cards.length, 0)
  p.sound.set({ on: false })
  assert.equal(p.sound.unlock(), false)
  assert.equal(p.cards.length, 0)
  p.sound.set({ on: true })
  assert.equal(p.sound.unlock(), true)
  assert.equal(p.cards.length, 1)
  assert.equal(p.sound.play('cut'), true)
  assert.throws(() => p.sound.play('fanfare'))
  p.sound.close()
})

test('bells are placed exactly, all at once, ahead of the delay to the ear', () => {
  const p = pretend()
  p.sound.unlock()
  const begun = p.time.ms
  p.time.ms += 7
  p.sound.ring(guideSchedule('even', 'full'), begun)
  assert.deepEqual(p.bells().map((s) => Math.round((s.at + 0.05) * 1e6) / 1e6), [0.5, 5.5, 6, 11])
  p.sound.close()
})

test('stop takes every bell away', () => {
  const p = pretend()
  p.sound.unlock()
  p.sound.ring(guideSchedule('square', 'full'), p.time.ms)
  p.time.ms += 2990
  p.sound.quiet()
  assert.equal(p.bells().length, 4)
  assert.ok(p.bells().every((s) => s.stopped !== undefined && s.stopped <= 3.08))
  p.sound.close()
})

test('begin early: the last plan stops, but a bell already ringing dies away by itself', () => {
  const p = pretend()
  p.sound.unlock()
  p.sound.ring(guideSchedule('even', 'small'), p.time.ms)          // 500, 3500, 4000, 7000
  p.time.ms += 5000
  p.sound.ring(guideSchedule('even', 'small'), p.time.ms)
  assert.deepEqual(p.bells().slice(0, 4).map((s) => s.stopped !== undefined), [false, false, false, true])
  p.sound.close()
})

test('a phone call: bells still to come are taken off, and only those not yet due come back', () => {
  const p = pretend()
  p.sound.unlock()
  const card = p.cards[0]
  p.sound.ring(guideSchedule('even', 'full'), p.time.ms)
  p.time.ms += 3000
  card.taken = true; card.go('interrupted')
  assert.ok(p.bells().every((s) => s.stopped !== undefined))
  p.time.ms += 2800                                                // past the pause bell
  card.taken = false; p.fire('pointerup')
  const back = p.bells().slice(4)
  assert.equal(back.length, 2)
  close(back[0].at, card.currentTime + 0.2 - 0.05, 1e-6)           // the out bell, 200 ms away
  p.sound.close()
})

test('a card that says it runs and does not is replaced at the next press', async () => {
  const p = pretend()
  p.sound.unlock()
  p.sound.bed('ridge')
  await new Promise((r) => setTimeout(r, 800))                      // the pretend clock never moved
  p.fire('pointerup')
  assert.equal(p.cards.length, 2)
  assert.equal(p.cards[0].state, 'closed')
  assert.ok(p.started.some((s) => s.card === p.cards[1] && s.loop), 'the bed is back')
  p.sound.close()
})

test('hidden: quiet, then asleep, and awake again on return', async () => {
  const p = pretend()
  p.sound.unlock()
  p.sound.ring(guideSchedule('even', 'full'), p.time.ms)
  p.win.document.hidden = true; p.fire('visibilitychange')
  assert.ok(p.bells().every((s) => s.stopped !== undefined))
  await new Promise((r) => setTimeout(r, 200))
  assert.equal(p.cards[0].state, 'suspended')
  assert.equal(p.sound.play('cut'), false)
  p.win.document.hidden = false; p.fire('visibilitychange')
  assert.equal(p.cards[0].state, 'running')
  assert.equal(p.bells().length, 4)
  p.sound.close()
})

test('the phone\'s silent switch is obeyed unless asked otherwise', () => {
  const p = pretend()
  p.sound.unlock()
  assert.equal(p.win.navigator.audioSession.type, 'ambient')
  p.sound.set({ throughSilent: true })
  assert.equal(p.win.navigator.audioSession.type, 'playback')
  p.sound.close()
})

test('close leaves nothing behind', async () => {
  const p = pretend()
  p.sound.unlock(); p.sound.bed('hut'); p.sound.radio(true)
  p.sound.close()
  await new Promise((r) => setTimeout(r, 200))
  assert.equal(p.cards[0].state, 'closed')
  assert.ok(Object.values(p.listeners).every((l) => l.length === 0))
  assert.equal(p.sound.unlock(), false)
})

test('a level of 0 dB is 1', () => { assert.equal(fromDb(0), 1) })
