// The thirty worked examples of RULES_OPEN_PLAY.md, section 10, by number. E20, E21, E22 and
// E30 are as SAFETY_CHANGES.md and RULE_FIXES.md have since changed them.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { judgeRound, canStillEarn, slotMarks, fitOf, planOf, uncleanBy, ownPace, preselectSize } from '../core/index.js'
import { createBook, kite, kitesFor } from './testkit.js'
import { mayBegin, roundFor, flightFor, nextStep } from './next.js'
import { baseSequence, windOf, dailyKind, heartPlanOf, seedOf, PLAN_ORDER } from './wind.js'
import { cellPlan, isComplete } from './nine.js'
import { dayOfIso, dateOf } from './days.js'
import { homeView, listView, recapView, chartView } from './views.js'

const EVEN = { kind: 'plan', row: 'even' }
const flown = (letters, spec = EVEN) => judgeRound(spec, kitesFor(spec, letters))
const cannotAfter = (letters, spec = EVEN) => [...letters].findIndex((_, n) => {
  const { marks, earned } = flown(letters.slice(0, n + 1), spec)
  return !earned && !canStillEarn(marks, letters.length - n - 1)
}) + 1                                                 // 0: never

test('E1 earning at kite 5', () => {
  assert.deepEqual([flown('SMSSSS').earnedSlot, cannotAfter('SMSSSS')], [4, 0])
})
test('E2 earning at kite 6 with two misses', () => {
  assert.deepEqual([flown('MSMSS').earned, flown('MSMSSS').earnedSlot], [false, 5])
})
test('E3 a round that can no longer earn', () => {
  assert.deepEqual([flown('SMSMSS').earned, cannotAfter('SMSMSS')], [false, 4])
  const book = createBook().upTo('level2').round('2.even', 'SMSMSS')
  assert.equal(book.state().rounds.at(-1).kites.length, 6)
})
test('E4 an unscored kite in the round', () => {
  const r = flown('SSUSMS')
  assert.equal(r.earnedSlot, 5)
  assert.deepEqual(slotMarks(EVEN, r.kites), ['yes', 'yes', 'dash', 'yes', 'no', 'yes'])
})
test('E5 four straight', () => { assert.equal(flown('SSSSMM').earnedSlot, 3) })

const ownKites = (wholes) => wholes.map((w) => kite(500, (w - 1000) * 0.45, 500, (w - 1000) * 0.55))
test('E6 the size from the first round', () => {
  const kites = ownKites([3900, 5200, 4800, 5000, 4600, 5400])
  assert.equal(preselectSize(kites).size, 'medium')
  assert.ok(Math.abs(ownPace(kites).medianWhole - 4900) < 1)
  assert.deepEqual(uncleanBy(kites[0]), ['wholeShort'])
  const book = createBook().add('script', { step: 'F1' }).round('1.own', kites)
  assert.deepEqual([book.state().rows['1.own'].earned, book.next().type, book.next().size], [true, 'meeting', 'medium'])
})
test('E7 a fast natural breather', () => {
  const s = createBook().add('script', { step: 'F1' }).round('1.own', ownKites(Array(6).fill(3200))).state()
  assert.deepEqual([s.rows['1.own'].earned, s.size, s.explore.count], [true, 'small', 1])
})
test('E8 tapping does not count', () => {
  const s = createBook().add('script', { step: 'F1' }).round('1.own', Array(6).fill(kite(100, 500, 100, 500))).state()
  assert.deepEqual([s.rows['1.own'].earned, s.explore.count, s.strip.at(-1).flown], [false, 0, true])
})
test('E9, E10 a long tail that is not one', () => {
  const tail = (k) => judgeRound({ kind: 'rule', row: 'longTail' }, [k]).kites[0]
  const nine = tail(kite(800, 3000, 600, 4000))
  assert.deepEqual([nine.success, nine.failed, nine.relations.clean, nine.relations.even], [false, ['shape'], true, false])
  const ten = tail(kite(500, 1500, 500, 2400))
  assert.deepEqual([ten.success, ten.failed, ten.relations.clean], [false, ['shape'], true])
  assert.equal(tail(kite(500, 1500, 500, 2500)).success, true)
})
test('E11 fit', () => {
  assert.deepEqual(fitOf(kite(1200, 4100, 1000, 5900), planOf('even', 'full')).off, ['rest'])
})
test('E12 by heart, medium square', () => {
  const plan = planOf('square', 'medium')
  assert.deepEqual(fitOf(kite(2600, 2000, 3200, 2500), plan).off, ['pause'])
  assert.equal(plan.rest + plan.in + plan.pause + plan.out, 10000)
})

test('E13 the first session uses three', () => {
  const book = createBook().met().round('1.even').round('1.slow', 'SMS', { end: 'stop' })
  assert.equal(book.next().key, 'guided')
  const s = book.round('guided').state()
  assert.deepEqual([s.day.sixUsed, s.rows['1.even'].count, s.rows['1.slow'].count, s.hill.count, s.explore.count], [3, 1, 0, 1, 1])
  assert.equal(book.next().type, 'lastKite')
})
test('E14 ending rounds early does not buy more', () => {
  const book = createBook().upTo('met')
  for (let n = 0; n < 6; n++) book.round('1.longTail', 'SMMMS', { end: 'stop' })
  const s = book.state()
  assert.deepEqual([s.day.sixUsed, mayBegin(s, roundFor(s, '1.longTail')), mayBegin(s, roundFor(s, '1.own'))], [6, 'six', null])
})
test('E15 own rounds do not use the six', () => {
  const book = createBook().upTo('met')
  const before = book.state()
  for (let n = 0; n < 8; n++) book.round('1.own')
  const s = book.state()
  assert.deepEqual([s.day.sixUsed, s.explore.count - before.explore.count, s.hill.count - before.hill.count], [0, 6, 0])
})
test('E16 exploration after the six', () => {
  const book = createBook().upTo('met')
  for (let n = 0; n < 6; n++) book.round('1.tallTop')
  const before = book.state().explore.count
  assert.equal(book.round('1.own').round('1.own').state().explore.count, before)
})

// A second pass on list 6, so that a pick can be there before it: the first was on list 2.
function secondPass() {
  const book = createBook().upTo('level3').add('pass', { list: 2 })
  book.add('fly').round(book.next())                   // its own round fixes N at 6.0 s
  for (const c of book.state().nine.pass.cells) book.add('aside', { cell: c.cell })
  return book.add('seen', { what: 'picks.1' }).add('pick', { which: 'lively', cell: 'longTail.quicker' })
}
test('E17 quicker rounds across a flight and a pass', () => {
  const book = secondPass()
  assert.equal(book.state().nine.n, 6000)
  book.at('2027-03-10T14:00:00Z').add('pass')
  assert.equal(book.state().nine.pass.list, 6)
  const lively = flightFor(book.state(), 'lively')
  assert.deepEqual(lively.spec.plan, { rest: 500, in: 1400, pause: 500, out: 2400 })
  book.round(lively)
  assert.equal(book.state().day.quickerUsed, 1)
  book.at('2027-03-10T14:03:00Z').add('fly')
  const order = book.state().nine.pass.cells.map((c) => c.cell)
  assert.deepEqual(order.slice(0, 5).map((c) => c.split('.')[1]), ['quicker', 'yours', 'slower', 'quicker', 'yours'])
  const opener = book.next()
  assert.deepEqual([opener.key, opener.nine.opener, opener.rate.before, opener.skip], ['1.own', true, ['calm', 'energy'], false])
  book.round(opener)
  const cells = []
  for (let n = 0; n < 4; n++) { const step = book.next(); cells.push(step.spec.cell); book.round(step).wait(20) }
  assert.deepEqual(cells, [order[1], order[2], order[3], order[4]])
  const s = book.state()
  assert.equal(s.day.quickerUsed, 2)
  assert.deepEqual(s.nine.pass.cells.filter((c) => c.half === 'B').map((c) => c.cell), [...order.slice(5), order[0]])
  assert.deepEqual(s.nine.pass.cells.filter((c) => c.half === 'B').map((c) => c.cell.split('.')[1]), ['slower', 'quicker', 'yours', 'slower', 'quicker'])
  assert.notEqual(nextStep(s).level, 'nine')           // half A has ended, and B is another day's
  const five = flightFor(book.at('2027-03-10T17:00:00Z').state(), 'lively')
  assert.deepEqual([five.swap, five.spec.cell, five.spec.plan], ['quickerTwo', 'longTail.yours', { rest: 500, in: 2000, pause: 500, out: 3000 }])
})

test('E18 a two-round calm flight after the six', () => {
  const book = secondPass().add('pick', { which: 'calm', cell: 'longTail.slower' }).at('2027-03-10T09:00:00Z')
  for (let n = 0; n < 6; n++) book.round('2.even', Array(6).fill(kite(500, 5000, 500, 6000 - 55))) // 430 s in all, near enough
  const s = book.state()
  assert.equal(s.day.sixUsed, 6)
  assert.ok(Math.abs(s.day.patternedMs - 430000) < 1000)
  const flight = flightFor(s, 'calm', { rounds: 2 })
  assert.deepEqual([flight.spec.plan, flight.choices, flight.uses, mayBegin(s, flight)], [{ rest: 500, in: 3200, pause: 500, out: 4800 }, [1, 2], 'flight', null])
  book.round(flight, 'S'.repeat(12))
  const after = book.state()
  assert.deepEqual([after.day.flights, after.day.sixUsed, after.day.patternedMs - s.day.patternedMs], [2, 6, 108000])
  assert.deepEqual([mayBegin(after, flightFor(after, 'calm')), flightFor(after, 'calm').choices], ['flights', []])
})
test('E19 a quicker pick never runs two rounds', () => {
  const s = secondPass().add('pick', { which: 'lively', cell: 'even.quicker' }).at('2027-03-10T09:00:00Z').state()
  assert.deepEqual([flightFor(s, 'lively').choices, flightFor(s, 'lively', { rounds: 2 }).spec.rounds], [[1], 1])
})
test('E20 the 720 s cap', () => {
  // The kite and the round are in core/kinds.test.mjs. This is the day around them.
  const book = createBook().upTo('level2')
  book.round('1.slow', Array(5).fill(kite(3900, 9000, 3900, 9000))).round('1.slow', Array(6).fill(kite(3900, 9000, 3900, 9000)))
  book.round('1.slow', Array(6).fill(kite(3900, 9000, 3900, 9000))).round('1.slow', Array(6).fill(kite(3900, 9000, 3900, 9000)))
  book.round('1.slow', Array(5).fill(kite(3900, 9000, 3900, 9000)), { end: 'time' })
  const s = book.state()
  assert.ok(s.day.patternedMs >= 720000)
  assert.deepEqual([s.day.sixUsed, mayBegin(s, roundFor(s, '2.even')), mayBegin(s, { kind: 'own' }), nextStep(s).why], [5, 'minutes', null, 'minutes'])
  assert.equal(mayBegin(book.wait(86400).state(), roundFor(s, '2.even')), null)
})
test('E21 dizzy in a quicker cell', () => {
  const book = secondPass().at('2027-03-10T14:00:00Z').add('pass').add('fly')
  book.round(book.next())
  while (!book.next().spec.cell.endsWith('quicker')) book.round(book.next()).wait(20)
  book.round(book.next(), 'SSU', { end: 'dizzy' })
  let s = book.state()
  const quicker = s.nine.pass.cells.filter((c) => c.cell.endsWith('quicker'))
  assert.deepEqual([s.day.dizzy, !!s.quickerOff, s.quickerOff.clearable, quicker.every((c) => c.state === 'aside')], [true, true, false, true])
  assert.deepEqual([mayBegin(s, flightFor(s, 'lively')), nextStep(s).why, nextStep(s).step], ['resting', 'dizzy', null])
  const later = book.wait(600).state()                 // S3: ten minutes, then own rounds
  assert.deepEqual([mayBegin(later, flightFor(later, 'lively')), mayBegin(later, nextStep(later).step)], ['dizzy', null])
  book.add('quickerOn')                                // not before the next day
  s = book.wait(86400).state()
  assert.deepEqual([flightFor(s, 'lively').swap, flightFor(s, 'lively').spec.cell, mayBegin(s, flightFor(s, 'lively'))], ['quickerOff', 'longTail.yours', null])
  assert.equal(flightFor(book.add('quickerOn').state(), 'lively').spec.cell, 'longTail.quicker')
})
test('E22 a round across 04:00', () => {
  const book = createBook().upTo('level2').at('2027-03-10T03:30:00Z')
  for (let n = 0; n < 5; n++) book.round('2.even')
  book.at('2027-03-10T03:59:20Z').round('2.even')
  assert.ok(book.now > Date.parse('2027-03-10T04:00:00Z'))
  let s = book.state()                                 // F1: the new day waits four hours after the round
  assert.deepEqual([s.rounds.at(-1).day, s.day.number, s.day.sixUsed], [dayOfIso('2027-03-09'), dayOfIso('2027-03-09'), 6])
  assert.equal(book.wait(4 * 3600 - 1).state().day.sixUsed, 6)
  s = book.wait(1).state()
  assert.deepEqual([s.day.number, s.day.sixUsed], [dayOfIso('2027-03-10'), 0])
  assert.equal(s.days.get(dayOfIso('2027-03-09')).counted, 6)
})

test("E23 today's wind, 1 March 2027", () => {
  const day = dayOfIso('2027-03-01')
  assert.equal(seedOf(day), 20270301)
  assert.deepEqual(baseSequence(day), ['square', 'leftWing', 'even', 'leftWing', 'longTail', 'tallTop'])
  assert.deepEqual(windOf(day, ['even', 'longTail', 'square']), ['square', 'even', 'longTail', 'square', 'longTail', 'square'])
  assert.deepEqual(windOf(day, PLAN_ORDER.filter((p) => p !== 'leftWing')), ['square', 'even', 'longTail', 'square', 'longTail', 'tallTop'])
})
test('E24 by heart of the day, 2 March 2027', () => {
  const [one, two, three] = ['2027-03-01', '2027-03-02', '2027-03-03'].map(dayOfIso)
  assert.deepEqual([one, two, three, seedOf(two)], [20878, 20879, 20880, 20270302])
  assert.deepEqual([one, two, three].map((d) => dailyKind(d, one - 5)), ['wind', 'heartDay', 'wind'])
  assert.deepEqual([one, two, three].map((d) => dailyKind(d, null)), ['wind', 'wind', 'wind'])
  assert.equal(dailyKind(two, two), 'wind')            // not on the day of the ending itself
  assert.equal(heartPlanOf(two, ['even', 'longTail', 'square']), 'longTail')
  assert.deepEqual(baseSequence(three), ['even', 'square', 'tallTop', 'square', 'tallTop', 'square'])
  const s = createBook().upTo('ended').at('2027-03-02T12:00:00Z').state()
  assert.deepEqual([s.daily.kind, roundFor(s, 'day.heartDay').spec], ['heartDay', { kind: 'heart', row: 'longTail' }])
})
test("E25 fly today's kites keeps room for the daily round", () => {
  const book = createBook().upTo('level3').at('2027-03-10T10:00:00Z').add('fly')
  const order = []
  for (let n = 0; n < 8; n++) {
    const step = book.next()
    order.push(step.type === 'round' ? step.key.split('.')[0] : step.type)
    if (step.type !== 'round') break
    book.round(step, step.uses ? 'SMSMSM' : 'SSSSSS').wait(20)
  }
  assert.deepEqual(order, ['1', '3', '3', '3', '3', '3', 'day', 'cap'])
  assert.equal(book.add('seen', { what: 'cap' }).next().why, 'six')
})
test('E26 ranks on the list', () => {
  const book = createBook().upTo('level2')
  const row = () => listView(book.state(), 2).rows[0]
  assert.deepEqual([row().shown, row().count], ['notYet', 0])
  book.round('2.even')
  assert.deepEqual([row().shown, row().rank, row().nextRank, row().size, !!row().earnedAt], ['stamp', null, null, 'full', true])
  book.round('2.even')
  assert.deepEqual([row().shown, row().count, row().rank], ['count', 2, 'novice'])
  book.round('2.even')
  assert.deepEqual([row().count, row().rank, row().nextRank], [3, 'apprentice', { id: 'adept', more: 7 }])
  assert.equal(recapView(book.state(), book.last).newRank, 'apprentice')
})
test('E27 a call', () => {
  const book = createBook().upTo('level3').round('3.even', 'SSMSSS', { calls: [5, 3, 2, 6, 4, 1] })
  assert.deepEqual(recapView(book.state(), book.last).calls, { matched: 4, of: 6, slots: [0, 2, 3, 4] })
})
test('E28 the ending', () => {
  const book = createBook().upTo('lastflight').add('pass', { list: 0 }).at('2027-03-05T10:00:00Z')
  for (const c of book.state().nine.pass.cells) book.add('aside', { cell: c.cell })
  book.add('seen', { what: 'picks.1' }).add('pick', { which: 'calm', cell: 'longTail.slower' })
  book.round('2.even').round('2.even')
  assert.deepEqual([book.state().career, book.state().day.sixUsed], ['lastflight', 2])
  book.round('heart.lastFlight', 'MSSSSM')
  let s = book.state()
  assert.deepEqual([s.rounds.at(-1).earnedSlot, nextStep(s).type, s.career, s.day.ended], [4, 'ending', 'ended', true])
  assert.deepEqual([mayBegin(s, roundFor(s, '2.even')), mayBegin(s, flightFor(s, 'calm')), homeView(s).mast], ['ended', null, true])
  book.add('seen', { what: 'ending' })
  assert.equal(book.next().why, 'ended')
  // 6 March is an odd day.
  book.at('2027-03-06T10:00:00Z').add('fly')
  s = book.state()
  assert.equal(nextStep(s).key, '1.own')
  book.round('1.own')
  assert.deepEqual([book.next().type, book.state().daily.kind], ['round', 'heartDay'])
})
test('E29 the nine breaths are not needed', () => {
  const book = createBook().upTo('lastflight')
  book.round('heart.lastFlight')
  const s = book.state()
  assert.deepEqual([nextStep(s).type, s.nine.pass, homeView(s).buttons.length, chartView(s).may], ['ending', null, 1, 'start'])
})
test('E30 zone change', () => {
  const book = createBook().upTo('level2').at('2027-06-04T22:00:00Z', 'America/Toronto')
  for (let n = 0; n < 6; n++) book.round('2.even')
  book.at('2027-06-05T01:00:00Z', 'Asia/Tokyo')
  assert.equal(dateOf(book.now, 'Asia/Tokyo'), dayOfIso('2027-06-05'))
  let s = book.state()
  assert.deepEqual([s.day.number, s.day.sixUsed], [dayOfIso('2027-06-04'), 6])
  s = book.at('2027-06-05T08:01:00Z').state()          // 04:01 in Toronto
  assert.deepEqual([s.day.number, s.day.sixUsed], [dayOfIso('2027-06-05'), 0])
})

test('the plans of the nine breaths are the ones on the card', () => {
  const four = (cell, n) => Object.values(cellPlan(cell, n)).map((ms) => ms / 1000)
  assert.deepEqual(four('longTail.quicker', 5000), [0.5, 1, 0.5, 2])
  assert.deepEqual(four('longTail.slower', 7300), [0.5, 4, 0.5, 6])
  assert.deepEqual(four('tallTop.yours', 6000), [0.5, 3, 0.5, 2])
  for (let n = 5000; n <= 7300; n += 50) for (const shape of ['even', 'longTail', 'tallTop']) {
    const whole = four(`${shape}.quicker`, n).reduce((a, b) => a + b)
    assert.ok(whole > 3.999, `${shape} at ${n}: ${whole}`)      // never quicker than 15 a minute
  }
  assert.equal(isComplete({ cells: [] }), true)
})
