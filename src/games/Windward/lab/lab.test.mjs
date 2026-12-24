import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRound } from '../core/index.js'
import { ASK } from './copy.js'
import { gameDay, openDay } from './day.js'
import { loadRun, move, newRun, newTry, orderOf, recordOf, saveRun, textOf } from './run.js'

const shelf = () => {
  const kept = {}
  return { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v }, removeItem: (k) => { delete kept[k] } }
}
const at = (...d) => () => new Date(...d)

test('the day turns at 04:00, keeps its totals over a reload, and a clock set back changes nothing', () => {
  assert.equal(gameDay(new Date(2026, 0, 1, 3, 59)), '2025-12-31')
  const store = shelf()
  const day = openDay(at(2026, 5, 2, 12), store)
  day.save({ patternedMs: 70000, rounds: 1, restUntil: 30000 })
  day.markDizzy()
  const later = openDay(at(2026, 5, 3, 3), store)
  assert.deepEqual([later.patternedMs, later.rounds, later.dizzy, later.restLeft(25000)], [70000, 1, true, 5000])
  assert.equal(openDay(at(2026, 5, 1, 12), store).dizzy, true)
  const next = openDay(at(2026, 5, 3, 4), store)
  assert.deepEqual([next.patternedMs, next.rounds, next.dizzy], [0, 0, false])
})

test('a browser that keeps nothing still remembers until the page is closed', () => {
  const no = () => { throw new Error('refused') }
  const day = openDay(at(2026, 5, 2, 12), { getItem: no, setItem: no })
  day.markDizzy()
  day.save({ rounds: 2 })
  assert.deepEqual([day.dizzy, day.rounds], [true, 2])
})

test('results as text: every kite, both answers, the order', () => {
  const round = createRound({ spec: { kind: 'own' } })
  round.begin(1000)
  round.press('in', 1500); round.release('in', 4000); round.press('out', 4200); round.release('out', 7300)
  round.advance(8000)
  round.begin(9000); round.letGo('stop', 9500)
  const own = recordOf(round.result(), round.view(9600))
  const run = {
    ...newRun(), order: ['thumb', 'flow'],
    tries: [{ ...newTry('flow'), rounds: [own], fit: 5, sure: 'skip' }, { ...newTry('thumb'), rounds: [own] }, newTry('belly')],
  }
  const text = textOf(run, { names: { flow: 'two pads', thumb: 'a track' }, day: '2026-06-02', device: 'phone', ask: ASK })
  assert.match(text, /fit your breathing: 5 of 6, very much\n {2}sure when to press: prefer not to answer/)
  assert.match(text, / 1 +0\.5 +2\.5 +0\.2 +3\.1\n/)
  assert.match(text, /let go \(stop\)/)
  assert.match(text, /1\. a track\n {2}2\. two pads$/)
  const store = shelf()
  saveRun(run, store)
  assert.deepEqual(loadRun(store), JSON.parse(JSON.stringify(run)))
  assert.deepEqual(orderOf({ ...run, order: ['thumb'] }), ['thumb', 'flow'])
  assert.deepEqual(move(['a', 'b', 'c'], 1, -1), ['b', 'a', 'c'])
})
