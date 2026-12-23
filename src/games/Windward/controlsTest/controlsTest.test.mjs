import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRound, createLoad, replayRound } from '../core/index.js'
import { createBreather } from '../core/breather.js'
import {
  clearRun, controlFor, endRun, isDizzyDay, lastStep, loadRun, markDizzy, mayReset, newRun, patternedOf, resetAll, saveRun, stepsOf, withRound,
} from './run.js'
import { decodeLog, encodeLog, fromCopy, summarize, toCopy } from './results.js'
import { rowsOf } from './rows.js'
import * as copy from './copy.js'

const store = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }
}
const fly = (control, spec, traits = {}, size = 'full') => {
  const round = createRound({ control, spec, size })
  createBreather(3, traits).fly(round, 5000)
  const { log, endedBy, patternedMs } = round.result()
  return { control, spec, size, endedBy, log, patternedMs, by: 'touch' }
}
const own = { kind: 'own' }
const even = { kind: 'plan', row: 'even' }

test('the sequence: three rounds a control, then two on the preferred one', () => {
  const rounds = (o) => stepsOf(o).filter((s) => s.type === 'round').map((s) => `${s.control} ${s.spec.row ?? 'own'}`)
  assert.deepEqual(rounds({ order: 'ba' }), ['one own', 'one even', 'one square', 'two own', 'two even', 'two square', 'preferred longTail', 'preferred even'])
  assert.deepEqual(rounds({ order: 'ab', quick: true }), ['two own', 'two even', 'one own', 'one even'])
})

test('no preference goes to the control met first, whichever that was', () => {
  const late = { control: 'preferred' }
  for (const [order, first] of [['ab', 'two'], ['ba', 'one']]) {
    const run = newRun({ order })
    for (const prefer of ['same', 'skip', undefined]) assert.equal(controlFor({ ...run, answers: { prefer } }, late), first)
    for (const prefer of ['two', 'one']) assert.equal(controlFor({ ...run, answers: { prefer } }, late), prefer)
    assert.equal(controlFor(run, { control: 'one' }), 'one')
  }
})

test('the size comes from the first own round and is kept for both controls', () => {
  let run = newRun({ order: 'ab' })
  const quick = fly('two', own, { own: { rest: 400, in: 1800, pause: 300, out: 1800 }, spread: 0, spreadStill: 0 })
  run = withRound(run, { ...quick, open: true })
  assert.equal(run.size, null)
  run = withRound(run, quick)
  assert.deepEqual([run.size, run.c0, run.rounds.length], ['small', 4300, 1])
  run = withRound(run, fly('one', own, { own: { rest: 600, in: 4000, pause: 500, out: 4000 } }))
  assert.equal(run.size, 'small')
})

test('a reload mid-round keeps the run, the cut round and the time used', () => {
  const s = store()
  let run = withRound(newRun({ order: 'ab', day: '2026-12-23' }), fly('two', own))
  run = withRound({ ...run, step: 3 }, { ...fly('two', even), open: true, endedBy: null })
  saveRun(run, s)
  const back = loadRun(s)
  assert.deepEqual([back.step, back.rounds.map((r) => r.endedBy)], [3, ['flown', 'reload']])
  assert.ok(patternedOf(back) > 50000)
  assert.equal(withRound(back, fly('two', even)).rounds.length, 3)
  // A cut own round does not set the size.
  saveRun(withRound({ ...newRun({ order: 'ab' }), step: 2 }, { ...fly('two', own), open: true, endedBy: null }), s)
  assert.deepEqual([loadRun(s).size, loadRun(s).step], [null, 2])
  clearRun(s)
  assert.equal(loadRun(s), null)
  assert.equal(loadRun({ getItem: () => 'not json' }), null)
  assert.equal(loadRun(undefined), null)
})

test('a reload just after the sixth kite does not fly the round over', () => {
  const s = store()
  saveRun(withRound({ ...newRun({ order: 'ab' }), step: 2 }, { ...fly('two', own), open: true }), s)
  const back = loadRun(s)
  assert.deepEqual([back.step, back.rounds.map((r) => [r.endedBy, r.open]), back.size !== null], [3, [['flown', undefined]], true])
  // and after dizzy only the results are left
  saveRun(withRound({ ...newRun({ order: 'ab' }), step: 3 }, { ...fly('two', even), open: true, endedBy: 'dizzy' }), s)
  assert.deepEqual([loadRun(s).step, loadRun(s).ended], [lastStep(back), { how: 'dizzy', at: 'round' }])
  assert.equal(endRun(endRun(back, 'dizzy', 'fit'), 'stop', 'round').ended.how, 'dizzy')
})

test('dizzy closes the test until the day turns at 04:00; clearing does not open it', () => {
  const s = store()
  const at = (day, h, m = 0) => new Date(2026, 11, day, h, m)
  resetAll(s)
  assert.equal(isDizzyDay(at(23, 14), s), false)
  markDizzy(at(23, 23, 50), s)
  clearRun(s)
  for (const [day, h, closed] of [[23, 23, true], [24, 0, true], [24, 3, true], [24, 4, false], [22, 12, true]]) {
    assert.equal(isDizzyDay(at(day, h), s), closed, `${day} ${h}:00`)
  }
  resetAll(s)
  assert.equal(isDizzyDay(at(23, 23, 55), s), false)
  // a browser that keeps nothing still holds it until the page is closed
  const none = { getItem() { throw new Error() }, setItem() { throw new Error() }, removeItem() { throw new Error() } }
  markDizzy(at(23, 14), none)
  assert.equal(isDizzyDay(at(23, 15), none), true)
  resetAll(none)
  assert.ok(createLoad({ dizzy: true }).blocks(even))
  assert.deepEqual(['localhost', 'radlab.zone', 'dev.radlab.zone', 'localhost.evil.com'].map(mayReset), [true, false, false, false])
})

test('copied results read back to the same kites', () => {
  const traits = { tap: 0.4, lift: 0.4, stop: 0.2, stuck: 0.1 }
  let run = newRun({ order: 'ab', day: '2026-12-23' })
  for (const [c, spec] of [['two', own], ['two', even], ['one', { kind: 'rule', row: 'longTail' }]]) run = withRound(run, fly(c, spec, traits))
  const text = toCopy(run, { device: 'phone', screen: [390, 844] })
  const back = fromCopy(text)
  back.rounds.forEach((r, i) => {
    const t0 = run.rounds[i].log[0].t
    const strip = (k) => ({ ...k, begin: 0, end: 0 })
    assert.deepEqual(replayRound(r).kites.map(strip), replayRound(run.rounds[i]).kites.map(strip))
    assert.deepEqual(r.log, run.rounds[i].log.map((e) => ({ ...e, t: e.t - t0 })))
  })
  assert.ok(!text.includes('\n') && text.length < 4000)
  assert.deepEqual(Object.keys(JSON.parse(text).rounds[0].pace), ['kites', 'leftOut', 'medianWhole', 'underFloor', 'underOwnMin'])
})

test('every kind of event and mark survives the string', () => {
  const log = [{ t: 0, type: 'begin' }, { t: 5, type: 'press', pad: 'in' }, { t: 9, type: 'release', pad: 'in', how: 'cancelled' },
    { t: 10, type: 'press', pad: 'out', how: 'slide' }, { t: 11, late: 12, type: 'release', pad: 'out', how: 'forced' }, { t: 12, type: 'press', pad: 'one' },
    { t: 12, type: 'note', what: 'second', pad: 'one' }, { t: 13, late: 3, type: 'note', what: 'secondUp', pad: 'one', how: 'cancelled' },
    { t: 13, type: 'release', pad: 'one' }, { t: 14, type: 'close', why: 'stop' }, { t: 15, type: 'size', size: 'small' },
    { t: 16, late: 7, type: 'begin' }, { t: 17, type: 'note', what: 'ignored' }, { t: 18, type: 'note', what: 'ignored', pad: 'in' }]
  assert.equal(encodeLog(log), '0b 5i 9I* 10o~ 11O!+12 12p 12p2 13P2*+3 13P 14x:stop 15s:small 16b+7 17b0 18i0')
  assert.deepEqual(decodeLog(encodeLog(log)), log)
  assert.deepEqual([encodeLog([]), decodeLog('')], ['', []])
})

// ── fairness ────────────────────────────────────────────────────────────────
// One person's fingers, on both controls. Steps: 'b' begin · a number, a wait · 'stop'
// · ['in' | 'out', ms], a hold on the pad for that breath, or on the one button.
function play(control, spec, script) {
  const round = createRound({ control, spec, size: 'small' })
  let t = 1000
  const wait = (ms) => { for (const end = t + ms; t < end;) { t = Math.min(end, t + 16); round.advance(t) } }
  for (const s of script) {
    if (s === 'b') round.begin(t)
    else if (s === 'stop') round.letGo('stop', t)
    else if (typeof s === 'number') wait(s)
    else {
      const pad = control === 'one' ? 'one' : s[0]
      round.press(pad, t); wait(s[1]); round.release(pad, t)
    }
  }
  wait(3000)
  const { log, endedBy, patternedMs } = round.result()
  return { control, spec, size: 'small', endedBy, log, patternedMs, by: 'touch' }
}
const breath = (pause = 500, rest = 500) => ['b', rest, ['in', 3000], pause, ['out', 3000], 900]
const six = (...kite) => Array(6).fill(kite).flat()

const L = copy.END
const LOST = Object.fromEntries(Object.entries(L.rule).map(([rule, name]) => [rule, `${L.lost}: ${name}`]))
const table = (round) => Object.fromEntries(rowsOf(round))
// Rows that report the outcome. The controls may differ here: that is what is compared.
const OUTCOME = [L.succeeded, L.shortStill, L.finished, L.unscored, L.leftOut, L.whole, L.under4, L.under3, L.outside]

// Does the one-button row agree with what the pads show, or say that it cannot?
function agrees(two, one) {
  if (one === L.unknown || one === two) return true
  const n = Number(/\d+/.exec(one))
  if (one === L.atMost(n)) return Number(two) <= n
  return one === L.atLeast(n) && Number(two) >= n
}

test('fairness: with nothing going wrong, every row is the same under both controls or says it cannot be told', () => {
  for (const spec of [own, even]) for (const pause of [80, 200, 299, 500]) {
    const [two, one] = ['two', 'one'].map((c) => table(play(c, spec, six(...breath(pause)))))
    assert.deepEqual(Object.keys(two), Object.keys(one))
    for (const row of Object.keys(two)) assert.ok(agrees(two[row], one[row]), `${pause} ms, ${row}: ${two[row]} | ${one[row]}`)
    for (const row of OUTCOME) assert.equal(two[row], one[row], row)
  }
})

test('fairness: the same trouble never gets a different name', () => {
  // [script, rows two pads show, rows one button shows]; rows not listed are the same in both.
  const cases = {
    'a turn of 40 ms, then 11 s of easy breathing': [six('b', 500, ['in', 3000], 40, ['out', 3000], 11000),
      { [L.succeeded]: '6 of 6 scored', [L.finished]: '6 of 6', [L.unscored]: '0', [LOST.oneButtonOrder]: '6', [LOST.oneButton300]: '6' },
      { [L.succeeded]: '0 of 0 scored', [L.finished]: '0 of 6', [L.unscored]: '6', [LOST.oneButtonOrder]: 'up to 6', [LOST.oneButton300]: 'up to 6' }],
    'a turn of 40 ms, and the next breath pressed as the screen asks': [['b', 500, ['in', 2500], 40, ['out', 2500], 2000, ['in', 2500], 500, ['out', 2500]],
      { [L.finished]: '1 of 1', [L.leftOut]: '0', [L.outside]: '2', [LOST.oneButtonOrder]: '1', [LOST.oneButton300]: '1', [L.succeeded]: '1 of 1 scored' },
      { [L.finished]: '1 of 1', [L.leftOut]: '1', [L.outside]: '1', [LOST.oneButtonOrder]: 'up to 1', [LOST.oneButton300]: 'up to 1', [L.succeeded]: '0 of 1 scored' }],
    'begin forgotten': [[...breath(), ['in', 3000], 500, ['out', 3000]],
      { [L.outside]: '2', [L.leftOut]: '1', [L.succeeded]: '1 of 1 scored' }, { [L.outside]: '2', [L.leftOut]: '1', [L.succeeded]: '1 of 1 scored' }],
    'pressing along before begin': [[['out', 1500], 300, ...breath(), 1500, ['in', 1500], 300, ...breath()],
      { [L.outside]: '2', [L.leftOut]: '0', [L.succeeded]: '2 of 2 scored' }, { [L.outside]: '2', [L.leftOut]: '0', [L.succeeded]: '2 of 2 scored' }],
    'a lift of 350 ms in the in-breath': [['b', 500, ['in', 1500], 350, ['in', 1500], 500, ['out', 3000]],
      { [L.split]: '1', [L.outside]: '0', [L.leftOut]: '1', [L.succeeded]: '1 of 1 scored' },
      { [L.split]: L.unknown, [L.outside]: '1', [L.leftOut]: '1', [L.succeeded]: '0 of 1 scored' }],
    'a lift of 150 ms in the in-breath': [['b', 500, ['in', 1500], 150, ['in', 1500], 500, ['out', 3000]],
      { [L.split]: '0', [L.outside]: '0', [L.leftOut]: '0', [L.succeeded]: '1 of 1 scored', [LOST.oneButton300]: '0' },
      { [L.split]: L.unknown, [L.outside]: '1', [L.leftOut]: '1', [L.succeeded]: '0 of 1 scored', [LOST.oneButton300]: 'up to 1' }],
    'a lift of 350 ms in the out-breath': [['b', 500, ['in', 3000], 500, ['out', 1500], 350, ['out', 1500]],
      { [L.outside]: '1', [L.leftOut]: '1', [L.succeeded]: '0 of 1 scored' }, { [L.outside]: '1', [L.leftOut]: '1', [L.succeeded]: '0 of 1 scored' }],
    'begin forgotten, and the next breath at once': [['b', 500, ['in', 3000], 500, ['out', 3000], 150, ['in', 3000], 500, ['out', 3000]],
      { [L.outside]: '2', [L.leftOut]: '1', [L.succeeded]: '1 of 1 scored' }, { [L.outside]: '1 or more', [L.leftOut]: '1', [L.succeeded]: '0 of 1 scored' }],
    'started on the out-breath': [['b', 500, ['out', 3000], 500, ['in', 3000], 500, ['out', 3000]],
      { [L.reversed]: '1', [L.outside]: '0', [L.leftOut]: '1', [L.succeeded]: '0 of 1 scored' },
      { [L.reversed]: L.unknown, [L.outside]: '1', [L.leftOut]: '1', [L.succeeded]: '1 of 1 scored' }],
    'stop in the middle of a kite': [['b', 500, ['in', 3000], 500, 'stop', 1000, ...breath()],
      { [L.unscored]: '1', [L.finished]: '1 of 2', [L.succeeded]: '1 of 1 scored' }, { [L.unscored]: '1', [L.finished]: '1 of 2', [L.succeeded]: '1 of 1 scored' }],
    'begin pressed in the pause': [['b', 500, ['in', 3000], 200, 'b', 300, ['out', 3000]],
      { [L.ignored]: '1', [L.finished]: '1 of 1', [L.succeeded]: '1 of 1 scored' }, { [L.ignored]: '1', [L.finished]: '1 of 1', [L.succeeded]: '1 of 1 scored' }],
  }
  for (const [name, [script, wantTwo, wantOne]] of Object.entries(cases)) {
    const [two, one] = ['two', 'one'].map((c) => table(play(c, even, script)))
    assert.deepEqual(Object.keys(two), Object.keys(one), name)
    for (const row of Object.keys(two)) {
      if (row in wantTwo) { assert.deepEqual([two[row], one[row]], [wantTwo[row], wantOne[row]], `${name}, ${row}`); continue }
      assert.ok(agrees(two[row], one[row]), `${name}, ${row}: ${two[row]} | ${one[row]}`)
    }
  }
})

test('the size does not depend on the control when a lift cuts kites short', () => {
  const whole = breath(500, 500)
  const lifted = ['b', 500, ['in', 1500], 150, ['in', 1500], 500, ['out', 3000], 900]
  const script = [...whole, ...whole, ...lifted, ...whole, ...lifted, ...whole]
  const sizes = ['two', 'one'].map((c) => withRound(newRun({ order: 'ab' }), play(c, own, script)).size)
  assert.deepEqual(sizes, ['full', 'full'])
})

test('every count in the summary counts', () => {
  const round = play('two', even, [...breath(), 'b', 500, ['in', 1500], 350, ['in', 1500], 500, ['out', 3000], 900, 'b', 300, 'stop', ['in', 400], 'b', 200, ['out', 500], 200, ['in', 3000], 500, ['out', 3000]])
  const s = summarize(round)
  assert.deepEqual([s.kites, s.flown, s.scored, s.unscored, s.split, s.reversed, s.outside, s.leftOut],
    [4, 3, 3, 1, { n: 1 }, { n: 1 }, { n: 1 }, 2])
  const o = summarize(play('two', own, six(...breath(200, 300).map((x) => (Array.isArray(x) ? [x[0], 1200] : x)))))
  assert.deepEqual([o.succeeded, o.own], [null, { kites: 6, leftOut: 0, medianWhole: 2900, underFloor: 6, underOwnMin: 6 }])
  // A natural 200 ms pause is inside every limit of the long tail but the 0.3 s floor.
  const tail = summarize(fly('two', { kind: 'rule', row: 'longTail' }, { always: { pause: 200 }, spread: 0, spreadStill: 0 }))
  assert.deepEqual([tail.succeeded, tail.shortStillOnly], [0, 6])
})

test('the words: lower case, no praise, no verdicts, no claims', () => {
  const words = []
  const walk = (v) => {
    if (typeof v === 'string') { if (!v.includes('NaN')) words.push(v) }
    else if (typeof v === 'function') { try { walk(v('two', 1000)) } catch { /* needs a round */ } }
    else if (v) Object.values(v).forEach(walk)
  }
  walk(copy)
  for (const spec of [own, even, { kind: 'plan', row: 'square' }, { kind: 'heart', row: 'even' }, { kind: 'rule', row: 'longTail' }]) walk(copy.roundCard(spec, 'full'))
  assert.ok(words.length > 80)
  for (const w of words) {
    assert.doesNotMatch(w, /\b(good|great|well done|nice|almost|try|again|wrong|miss|missed|fail|failed|keep going|better|best|calm|relax|energy|focus|stress)\b/i, w)
    if (w !== copy.PLAY.dizzyLabel) assert.equal(w, w.toLowerCase())
  }
})
