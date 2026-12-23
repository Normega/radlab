import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRound, replayRound } from '../core/index.js'
import { createBreather } from '../core/breather.js'
import { clearRun, controlFor, loadRun, newRun, patternedOf, saveRun, stepsOf, withRound } from './run.js'
import { decodeLog, encodeLog, fromCopy, summarize, toCopy } from './results.js'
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
  const run = newRun({ order: 'ba' })
  const late = { control: 'preferred' }
  assert.equal(controlFor({ ...run, answers: { prefer: 'two' } }, late), 'two')
  for (const prefer of ['same', 'skip']) assert.equal(controlFor({ ...run, answers: { prefer } }, late), 'one')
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

test('a reload keeps the run, the cut round and the time used', () => {
  const s = store()
  let run = withRound(newRun({ order: 'ab', day: '2026-12-23' }), fly('two', own))
  run = withRound({ ...run, step: 3 }, { ...fly('two', even), open: true, endedBy: null })
  saveRun(run, s)
  const back = loadRun(s)
  assert.deepEqual([back.step, back.rounds.map((r) => r.endedBy)], [3, ['flown', 'reload']])
  assert.ok(patternedOf(back) > 50000)
  assert.equal(withRound(back, fly('two', even)).rounds.length, 3)
  saveRun(withRound(run, { ...fly('two', even), open: true, endedBy: 'dizzy' }), s)
  assert.equal(stepsOf(back)[loadRun(s).step].type, 'end')
  clearRun(s)
  assert.equal(loadRun(s), null)
  assert.equal(loadRun({ getItem: () => 'not json' }), null)
  assert.equal(loadRun(undefined), null)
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
    assert.deepEqual(r.log, run.rounds[i].log.map(({ late: _, ...e }) => ({ ...e, t: e.t - t0 })))
  })
  assert.ok(!text.includes('\n') && text.length < 4000)
  assert.deepEqual(Object.keys(JSON.parse(text).rounds[0].pace), ['kites', 'medianWhole', 'underFloor', 'underOwnMin'])
})

test('every kind of event survives the string', () => {
  const log = [{ t: 0, type: 'begin' }, { t: 5, type: 'press', pad: 'in' }, { t: 9, type: 'release', pad: 'in', cancelled: true },
    { t: 10, type: 'press', pad: 'out' }, { t: 11, type: 'release', pad: 'out' }, { t: 12, type: 'press', pad: 'one' },
    { t: 13, type: 'release', pad: 'one' }, { t: 14, type: 'close', why: 'stop' }, { t: 15, type: 'size', size: 'small' }]
  assert.equal(encodeLog(log), '0b 5i 9I* 10o 11O 12p 13P 14x:stop 15s:small')
  assert.deepEqual(decodeLog(encodeLog(log)), log)
  assert.deepEqual([encodeLog([]), decodeLog('')], ['', []])
})

test('the summary: own rounds have a pace and no result; a one-button log admits what it cannot tell', () => {
  const o = summarize(fly('two', own, { own: { rest: 300, in: 1200, pause: 200, out: 1200 }, spread: 0, spreadStill: 0 }))
  assert.deepEqual([o.succeeded, o.own], [null, { kites: 6, medianWhole: 2900, underFloor: 6, underOwnMin: 6 }])
  assert.deepEqual(o.pausesLost, { twoPads: 0, oneButtonOrder: 0, oneButton300: 6 })
  const e = summarize(fly('one', even, { spread: 0, spreadStill: 0 }))
  assert.deepEqual([e.succeeded, e.pausesLost.twoPads, e.medians.in], [6, null, 5000])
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
