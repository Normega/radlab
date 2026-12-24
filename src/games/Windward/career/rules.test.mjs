// Rules the worked examples do not reach: the first session going wrong, coming back to a
// round, the offers, the nine breaths, the relay hut.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createBook, kite } from './testkit.js'
import { nextStep, mayBegin, roundFor, flightFor, answersTo, finishStep, readyFor, questionStep, loadFor } from './next.js'
import { homeView, listView, chartView, recapView, profileView, logBook } from './views.js'
import { breakLeft } from './derive.js'
import { cellOrder, CELLS } from './nine.js'
import { drawSix } from './wind.js'
import { rankOf } from './limits.js'
import { createStamp, fact } from './facts.js'
import { createRound } from '../core/index.js'

const say = (book, choice, more) => { for (const { type, ...body } of answersTo(book.next(), choice, more)) book.add(type, body); return book }
const NOON = '2027-03-10T12:00:00Z'

test('the first session, step by step', () => {
  const book = createBook()
  const seen = []
  for (let n = 0; n < 9; n++) {
    const step = book.next()
    seen.push(step.key ?? step.type)
    if (step.type === 'round') book.round(step, 'SSSSSS', { rate: step.rate.before.length ? { calm: [40, 60] } : undefined })
    else say(book, 'done')
  }
  assert.deepEqual(seen, ['welcome', '1.own', 'meeting', '1.even', '1.slow', 'guided', 'lastKite', 'closing', '1.longTail'])
  const s = book.state()
  assert.deepEqual([s.script.done, s.day.sixLeft, s.career], [true, 2, 'met'])
  assert.equal(chartView(s).cells.every((c) => c.rated === 0), true)   // the guided round's marks stay off the chart
})

test('the meeting says only what is true', () => {
  const said = (kites, end) => createBook().add('script', { step: 'F1' }).round('1.own', kites, { end }).next().said
  assert.deepEqual(said(Array(6).fill(kite(500, 2000, 500, 3000))), { whole: 6000, longest: 'out', alike: true })
  assert.equal(said(Array(6).fill(kite(500, 2500, 500, 2500))).longest, null)
  assert.equal(said([kite(500, 2000, 500, 3000), kite(500, 5000, 500, 3000), kite(500, 2000, 500, 3000), kite(500, 2000, 500, 3000)], 'dizzy').alike, false)
  assert.equal(said([kite(500, 2000, 500, 3000)], 'dizzy'), null)
})

test('R16: dizzy in the first round: the meeting, the closing, and the rest another day', () => {
  const book = createBook().add('script', { step: 'F1' }).round('1.own', 'SSU', { end: 'dizzy' })
  assert.deepEqual([book.next().type, book.next().size], ['meeting', 'medium'])
  say(book, 'begin')
  assert.equal(book.next().type, 'closing')
  say(book, 'done')
  assert.deepEqual([book.next().type, book.next().why], ['free', 'dizzy'])
  book.wait(86400)
  assert.equal(book.next().script, 'F4')
  book.round(book.next()).round(book.next())
  assert.equal(book.next().type, 'lastKite')           // no guided round after a dizzy press
  say(book, 'skip')
  assert.deepEqual([book.next().key, book.next().skip], ['1.own', false])   // still to earn
})
test('R16: dizzy before a single kite: the first round starts afresh', () => {
  const book = createBook().add('script', { step: 'F1' }).round('1.own', 'U', { end: 'dizzy' })
  assert.deepEqual([book.next().key, book.next().script], ['1.own', 'F2'])
})
test('R16: a round ended early in the script is done, and earned later', () => {
  const book = createBook().met().round('1.even', 'SM', { end: 'stop' })
  assert.equal(book.next().key, '1.slow')
  assert.equal(finishStep(book.state()).type, 'closing')
  book.round('1.slow').round('guided').add('script', { step: 'F7' }).add('script', { step: 'F8' }).add('fly').add('skip')
  assert.equal(book.next().key, '1.even')
  assert.equal(finishStep(book.state()).type, 'home')
})

test('R11: back within 30 minutes the round goes on; later, or on another day, it is over', () => {
  const cut = (seconds, at = NOON) => createBook().upTo('level2').at(at).round('2.even', 'SSU').wait(seconds)
  const step = cut(1799).next()
  assert.deepEqual([step.type, step.step.key, step.kites.length], ['resume', '2.even', 3])
  const round = createRound({ spec: step.step.spec, size: step.step.size, kites: step.kites, load: loadFor(cut(1799).state()) })
  assert.equal(round.view(0).used, 3)
  assert.notEqual(cut(1801).next().type, 'resume')
  assert.equal(cut(1801).state().rounds.at(-1).endedBy, 'left')
  assert.notEqual(cut(600, '2027-03-10T03:55:00Z').next().type, 'resume')
  const other = cut(60).round('2.longTail')            // something else was begun: the first is over
  assert.deepEqual([other.state().open, other.state().day.sixUsed], [null, 2])
})

test('R21: the offer comes once a day, and "stay" leaves the way on open', () => {
  const book = createBook().upTo('met').at(NOON).earn(1)
  assert.deepEqual([book.next().type, book.next().level], ['offer', 2])
  say(book, 'stay')
  assert.notEqual(book.next().type, 'offer')
  assert.deepEqual([readyFor(book.state()), listView(book.state(), 1).opens, book.state().career], [2, 2, 'met'])
  book.wait(86400).add('fly')
  assert.equal(book.next().type, 'offer')
  say(book, 'open')
  assert.deepEqual([book.state().career, readyFor(book.state())], ['level2', null])
  assert.equal(book.add('open', { level: 3 }).state().levels[3].open, false)    // not before its core rows
})

test('R22: three rounds on a row, then the one after it, then back', () => {
  const book = createBook().upTo('level2').at(NOON).add('fly').add('skip')
  const flown = []
  for (let n = 0; n < 5; n++) { flown.push(book.next().key); book.round(book.next(), 'MMSMMS') }
  assert.deepEqual(flown, ['2.even', '2.even', '2.even', '2.longTail', '2.even'])
  const book2 = createBook().upTo('level2').at(NOON).add('fly').add('skip')
  for (let n = 0; n < 3; n++) book2.round('2.even', 'MMSMMS')
  assert.deepEqual([book2.next().tired, book2.next().from, listView(book2.state(), 2).rows[0].tired], [true, '2.even', true])
})

test('R32: the nine breaths are offered once, at a press after level 2 is done', () => {
  const book = createBook().upTo('level2').at(NOON).earn(2)
  say(book, 'open')
  assert.equal(book.next().key, '1.own')
  book.wait(30).add('fly')
  assert.equal(book.next().type, 'nineOffer')
  const other = createBook().upTo('level2').at(NOON).earn(2).add('offer', { level: 3, answer: 'stay' }).add('fly')
  say(other, 'level3')
  assert.deepEqual([other.state().levels[3].open, chartView(other.state()).may, other.next().type], [true, 'start', 'round'])
  say(book, 'nine', { list: 5 })
  assert.deepEqual([book.next().nine.opener, chartView(book.state()).may], [true, 'goOn'])
})

test('R34: nine lists put every cell in every place once, and no two quicker ones side by side', () => {
  const places = new Set()
  for (let l = 0; l < 9; l++) {
    const order = cellOrder(l)
    assert.equal(new Set(order).size, 9)
    order.forEach((cell, i) => places.add(`${cell}@${i}`))
    order.slice(1).forEach((cell, i) => assert.ok(!(cell.endsWith('quicker') && order[i].endsWith('quicker'))))
  }
  assert.equal(places.size, 81)
})

function pass(book, letters = 'SSSSSS') {
  const days = []
  for (let day = 0; day < 6; day++) {
    book.add('fly')
    const flown = []
    for (let n = 0; n < 9; n++) {
      const step = book.next()
      if (!step.nine) break
      flown.push(step.nine.opener ? 'own' : step.spec.cell)
      book.round(step, letters, { rate: { calm: [30, 50 + n], energy: [50, null] } }).wait(20)
    }
    if (flown.length) days.push(flown)
    book.wait(86400)
    if (book.state().nine.complete) break
  }
  return days
}
test('R33, R37: a pass is two halves on two days, and ends in the picks', () => {
  const book = createBook().upTo('level3').at(NOON).add('pass', { list: 0 })
  const days = pass(book)
  assert.deepEqual(days.map((d) => d.length), [6, 5])
  assert.deepEqual(days.flat().filter((c) => c !== 'own'), cellOrder(0))
  assert.equal(book.next().type, 'picks')
  assert.equal(chartView(book.state()).mayPick, true)
  say(book, 'done', { calm: 'even.slower', lively: null })
  const s = book.state()
  assert.deepEqual([s.picks, homeView(s).buttons.map((b) => b.id), chartView(s).may], [{ calm: 'even.slower', lively: null }, ['fly', 'calm'], 'again'])
  const chart = chartView(s)
  assert.deepEqual([chart.cells.every((c) => c.state === 'earned' && c.rated === 1), chart.own.length], [true, 2])
  // "Prefer not to answer" is an answer, and makes no pair.
  assert.deepEqual(chart.cells[0].marks[0].pairs.map((p) => p.line), ['calm'])
  assert.deepEqual([chart.cells[0].marks[0].part, chart.cells[0].marks[0].source, chart.cells[0].marks[0].pass], ['afternoon', 'pass', 1])
  assert.deepEqual([s.hill.count, s.rows['2.even'].count], [createBook().upTo('level3').state().hill.count, 1])   // no count for a cell
  const { n } = s.nine
  book.add('pass')
  assert.deepEqual([book.state().nine.pass.list, book.state().nine.n], [4, n])
})
test('a half left unfinished opens with a new own round on another day', () => {
  const book = createBook().upTo('level3').at(NOON).add('pass', { list: 0 }).add('fly')
  book.round(book.next()).round(book.next())
  book.wait(60).add('fly')
  assert.deepEqual([book.next().key, book.next().skip, !!book.next().nine], ['1.own', true, false])    // the same day: any own round
  book.add('skip')
  assert.equal(book.next().nine.place, 2)
  book.wait(86400).add('fly')
  assert.deepEqual([book.next().nine.opener, book.next().nine.half], [true, 'A'])
})
test('a cell ended early is still to fly; one set aside, or ended by three quick breaths, is not', () => {
  const book = createBook().upTo('level3').at(NOON).add('pass', { list: 3 }).add('fly')
  book.round(book.next())
  const first = book.next().spec.cell
  book.round(book.next(), 'SS', { end: 'stop' })
  assert.equal(book.next().spec.cell, first)
  book.add('aside', { cell: first })
  const second = book.next().spec.cell
  assert.notEqual(second, first)
  book.round(book.next(), 'MMM', { end: 'quick' })
  const states = Object.fromEntries(chartView(book.state()).cells.map((c) => [c.cell, c.state]))
  assert.deepEqual([states[first], states[second]], ['aside', 'aside'])
  const all = createBook().upTo('level3').at(NOON).add('pass', { list: 3 })
  CELLS.forEach((cell) => all.add('aside', { cell }))
  assert.equal(all.next().type, 'picks')
})
test('two halves are not flown in one day, even when the first was set aside', () => {
  const book = createBook().upTo('level3').at(NOON).add('pass', { list: 0 })
  cellOrder(0).slice(0, 5).forEach((cell) => book.add('aside', { cell }))
  book.add('fly')
  assert.equal(book.next().nine, undefined)
  assert.equal(book.wait(86400).add('fly').next().nine.half, 'B')
})

test('R45: a quicker round waits for another round or ten minutes, and 04:00 does not help', () => {
  const book = createBook().upTo('level3').add('pass', { list: 0 })
  CELLS.forEach((cell) => book.add('aside', { cell }))
  book.add('seen', { what: 'picks.1' }).add('pick', { which: 'lively', cell: 'even.quicker' }).at('2027-03-10T03:59:00Z')
  book.round(flightFor(book.state(), 'lively'))
  assert.equal(flightFor(book.at('2027-03-10T04:01:00Z').state(), 'lively').swap, 'quickerGap')
  assert.equal(flightFor(book.wait(600).state(), 'lively').swap, null)
  book.round(flightFor(book.state(), 'lively')).round('2.even')
  assert.equal(flightFor(book.state(), 'lively').swap, null)
  book.round(flightFor(book.state(), 'lively')).wait(3600)
  assert.equal(flightFor(book.state(), 'lively').swap, 'quickerTwo')
})
test('R46: a third flight uses one of the six, and none is offered when they are gone', () => {
  const book = createBook().upTo('level3').add('pass', { list: 0 })
  CELLS.forEach((cell) => book.add('aside', { cell }))
  book.add('seen', { what: 'picks.1' }).add('pick', { which: 'calm', cell: 'even.slower' }).at(NOON)
  const uses = []
  for (let n = 0; n < 3; n++) { uses.push(flightFor(book.state(), 'calm').uses); book.round(flightFor(book.state(), 'calm')) }
  assert.deepEqual([uses, book.state().day.sixUsed], [['flight', 'flight', 'six'], 1])
  for (let n = 0; n < 5; n++) book.round('2.even')
  assert.equal(mayBegin(book.state(), flightFor(book.state(), 'calm')), 'flights')
})
test('R50: 20 s after a round with a plan, none after an own round', () => {
  const book = createBook().upTo('level2').at(NOON).round('2.even')
  assert.equal(breakLeft(book.state()), 20000)
  assert.equal(breakLeft(book.wait(12).state()), 8000)
  assert.equal(breakLeft(book.wait(10).round('1.own').state()), 0)
})
test('R57: the daily round is begun once, and adds one at most', () => {
  const book = createBook().upTo('level3').at(NOON).round('day.wind', 'SM', { end: 'stop' })
  const s = book.state()
  assert.deepEqual([mayBegin(s, roundFor(s, 'day.wind')), homeView(s).board.blocked, homeView(s).board.plans.length], ['dailyBegun', 'dailyBegun', 6])
  assert.equal(mayBegin(createBook().upTo('level2').state(), { key: 'day.wind', spec: { kind: 'wind' } }), 'dailyClosed')
})
test('changing wind draws from three plans, never the same twice running, anew each round', () => {
  for (let seed = 0; seed < 300; seed++) {
    const six = drawSix(['even', 'longTail', 'square'], seed)
    assert.ok(six.every((p, i) => p !== six[i - 1]))
  }
  const book = createBook().upTo('level3').at(NOON)
  const a = roundFor(book.state(), '2.changing').spec.plans
  assert.deepEqual(roundFor(book.state(), '2.changing').spec.plans, a)
  const draws = new Set()
  for (let n = 0; n < 5; n++) { draws.add(roundFor(book.state(), '2.changing').spec.plans.join()); book.round('2.changing') }
  assert.ok(draws.size > 1)
  assert.equal(roundFor(book.state(), '3.changing').spec.kind, 'hidden')
})
test('ranks', () => {
  assert.deepEqual([0, 1, 2, 3, 99, 1000].map((n) => rankOf(n).id), [null, 'novice', 'novice', 'apprentice', 'veteran', 'grandmaster'])
  assert.deepEqual([rankOf(3).next, rankOf(1000).next], [{ id: 'adept', more: 7 }, null])
  assert.equal(profileView(createBook().state()).levels.length, 6)
})
test('a locked row says why, and what is missing', () => {
  const s = createBook().upTo('level2').round('2.even').state()
  const row = listView(s, 2).rows.find((r) => r.row === 'changing')
  assert.deepEqual([row.state, row.needs, row.blocked], ['locked', ['longTail', 'square'], 'row'])
  assert.deepEqual([listView(s, 3).open, listView(s, 3).rows[0].blocked, listView(s, 2).left], [false, 'level', ['longTail', 'square', 'changing']])
})
test('a stamp never goes back in time', () => {
  let now = 1000
  let n = 0
  const stamp = createStamp({ now: () => now, tz: () => 'UTC', newId: () => `i${n++}`, latest: () => 5000 })
  const first = fact.fly(stamp())
  now = 10
  const second = fact.fly(stamp())
  now = 9000
  assert.deepEqual([first.at, second.at, fact.fly(stamp()).at], [5001, 5002, 9000])
  assert.deepEqual(Object.keys(first), ['id', 'at', 'tz', 'type'])
})

// ── the relay hut ───────────────────────────────────────────────────────────

test('L3: the hut opens the day after the ending, with no offer', () => {
  const book = createBook().upTo('lastflight').at(NOON).round('heart.lastFlight').add('seen', { what: 'ending' })
  assert.deepEqual([book.state().levels[4].open, homeView(book.state()).mast, book.state().career], [false, true, 'ended'])
  book.wait(86400).add('fly').add('skip')
  assert.deepEqual([book.next().key, book.next().spec.kind, book.next().spec.passages.length, book.state().career], ['4.even', 'through', 6, 'level4'])
})
test('L32: no frame twice in a round or in four, and a repeat is marked', () => {
  const book = createBook().upTo('ended').at(NOON)
  const heard = []
  for (let n = 0; n < 7; n++) {
    const step = roundFor(book.state(), '4.even')
    const ids = step.spec.passages.map((p) => p.id)
    assert.equal(new Set(ids).size, 6)
    assert.ok(!heard.slice(-4).flat().some((id) => ids.includes(id)))
    assert.equal(step.spec.passages.every((p) => p.repeat), n === 6)
    assert.ok(step.spec.passages.every((p) => p.tone !== 'u'))
    heard.push(ids)
    book.round(step).wait(86400)
  }
  const tones = roundFor(book.add('setting', { name: 'dial', value: 'all' }).state(), '4.even').spec.passages.map((p) => p.tone)
  assert.equal(tones.filter((t) => t === 'u').length, 2)
})
test('LE9: a stamp held over a dizzy press is asked for next time, and lands', () => {
  const book = createBook().upTo('level5').at(NOON)
  const step = roundFor(book.state(), '5.even')
  assert.deepEqual([step.spec.programme, step.spec.gated], ['serial', true])
  book.round(step, 'SSSS', { end: 'dizzy' })
  const id = book.last
  assert.deepEqual([book.state().rows['5.even'].earned, book.state().hut.waiting, recapView(book.state(), id).held], [false, id, 3])
  book.wait(86400).add('fly').add('skip')
  assert.deepEqual([book.next().type, book.next().round, book.next().heard], ['question', id, [true, true, true, true, false, false]])
  assert.deepEqual(questionStep(book.state()), book.next())
  book.add('answer', { round: id, slot: 'round', question: 'ferry.1.a', choice: 0, right: true })
  const s = book.state()
  assert.deepEqual([s.rows['5.even'].count, s.hut.waiting, s.rows['5.even'].earnedAt > Date.parse('2027-03-11T00:00:00Z')], [1, null, true])
  assert.deepEqual([logBook(s).length, roundFor(s, '5.even').spec.passages[0].episode], [0, 1])     // not heard to its end
})
test('LE6: a story round with another answer is not earned, and the story goes on', () => {
  const book = createBook().upTo('level5').at(NOON).round('5.even')
  book.add('answer', { round: book.last, slot: 'round', question: 'ferry.1.a', choice: 1, right: false })
  const s = book.state()
  assert.deepEqual([s.rows['5.even'].earned, s.hut.waiting, logBook(s).length, roundFor(s, '5.even').spec.passages[0].episode], [false, null, 1, 2])
})
test('L5: the hut has one closing scene, and closes nothing', () => {
  const book = createBook().upTo('level5').at(NOON)
  for (const row of ['even', 'longTail', 'square', 'changing']) {
    book.round(`5.${row}`)
    book.add('answer', { round: book.last, slot: 'round', question: `q.${row}`, choice: 0, right: true })
  }
  assert.deepEqual([book.next().type, book.state().career], ['relayed', 'relayed'])
  say(book, 'done')
  assert.equal(mayBegin(book.state(), roundFor(book.state(), '5.tallTop')), null)
  assert.notEqual(nextStep(book.state()).type, 'relayed')
})
