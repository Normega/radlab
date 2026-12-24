// Rules the worked examples do not reach: the first session going wrong, coming back to a
// round, the offers, the nine breaths, the relay hut.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createBook, kite, kitesFor } from './testkit.js'
import { nextStep, mayBegin, roundFor, flightFor, answersTo, finishStep, readyFor, questionStep, loadFor } from './next.js'
import { homeView, listView, chartView, recapView, profileView, kitesToday, logBook } from './views.js'
import { breakLeft, restLeft, nextDay, derive } from './derive.js'
import { cellOrder, paceSaid, cellPlan, CELLS } from './nine.js'
import { drawSix } from './wind.js'
import { rankOf } from './limits.js'
import { createStamp, fact, factsFromAir } from './facts.js'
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
  const said = (kites, end) => createBook().add('script', { step: 'F1' }).round('1.own', kites, { end }).wait(end ? 86400 : 0).next().said
  assert.deepEqual(said(Array(6).fill(kite(500, 2000, 500, 3000))), { whole: 6000, longest: 'out', alike: true })
  assert.equal(said(Array(6).fill(kite(500, 2500, 500, 2500))).longest, null)
  assert.equal(said([kite(500, 2000, 500, 3000), kite(500, 5000, 500, 3000), kite(500, 2000, 500, 3000), kite(500, 2000, 500, 3000)], 'dizzy').alike, false)
  assert.equal(said([kite(500, 2000, 500, 3000)], 'dizzy'), null)
})

test('S4: dizzy in the first round ends the first session; the meeting and the rest are another day', () => {
  const book = createBook().add('script', { step: 'F1' }).round('1.own', 'SSU', { end: 'dizzy' })
  for (const wait of [0, 599, 1, 3600]) {
    book.wait(wait)
    assert.deepEqual([book.next().type, book.next().why, finishStep(book.state()).type], ['free', 'dizzy', 'home'])
  }
  book.wait(86400)
  assert.deepEqual([book.next().type, book.next().size], ['meeting', 'medium'])
  say(book, 'begin')
  assert.equal(book.next().script, 'F4')
  book.round(book.next()).round(book.next())
  assert.equal(book.next().type, 'lastKite')           // no guided round after a dizzy press
  say(book, 'skip')
  assert.deepEqual([book.next().type, book.next().account], ['closing', true])
  say(book, 'done')
  assert.deepEqual([book.next().key, book.next().skip], ['1.own', false])   // still to earn
})
test('S4: dizzy later in the first session: no closing and no account question that day', () => {
  const book = createBook().met().round('1.even', 'SU', { end: 'dizzy' })
  assert.deepEqual([book.next().type, finishStep(book.state()).type], ['free', 'home'])
  book.wait(86400)
  assert.equal(book.next().key, '1.slow')
})
test('R16: dizzy before a single kite: the first round starts afresh', () => {
  const book = createBook().add('script', { step: 'F1' }).round('1.own', 'U', { end: 'dizzy' })
  assert.equal(book.next().step, null)
  assert.deepEqual([book.wait(600).next().step.key, book.next().step.script], ['1.own', 'F2'])
  assert.deepEqual([book.wait(86400).next().key, book.next().script], ['1.own', 'F2'])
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
  assert.equal(cut(600, '2027-03-10T03:55:00Z').next().type, 'resume')     // F1: 04:00 has not opened a new day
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
  const other = createBook().upTo('level3').add('pass', { list: 0 })
  CELLS.forEach((cell) => other.add('aside', { cell }))
  other.add('seen', { what: 'picks.1' }).add('pick', { which: 'lively', cell: 'even.quicker' }).at(NOON)
  other.round(flightFor(other.state(), 'lively')).round('2.even')
  assert.equal(flightFor(other.state(), 'lively').swap, null)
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
test('R50, S10: 20 s after any round, own rounds too', () => {
  const book = createBook().upTo('level2').at(NOON).round('2.even')
  assert.equal(breakLeft(book.state()), 20000)
  assert.equal(breakLeft(book.wait(12).state()), 8000)
  assert.equal(breakLeft(book.wait(10).round('1.own').state()), 20000)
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

// ── the safety changes (S) and the rule fixes (F) of 23 December ────────────

const six = (state) => mayBegin(state, roundFor(state, '2.even'))
test('S3: ten minutes after a dizzy press nothing may begin, on any path', () => {
  const book = createBook().upTo('ended').add('pass', { list: 0 }).at(NOON)
  CELLS.forEach((cell) => book.add('aside', { cell }))
  book.add('seen', { what: 'picks.1' }).add('pick', { which: 'calm', cell: 'even.slower' })
  for (const press of [() => book.round('1.own', 'SU', { end: 'dizzy' }), () => book.add('dizzy', { round: null })]) {
    press()
    for (const wait of [0, 300, 299]) {
      book.wait(wait)
      const s = book.state()
      for (const step of [roundFor(s, '1.own'), roundFor(s, '2.even'), roundFor(s, 'day.wind'), flightFor(s, 'calm'), { kind: 'own' }, { kind: 'own', slots: 1 }]) assert.equal(mayBegin(s, step), 'resting')
      assert.equal(listView(s, 1).rows[0].blocked, 'resting')
      assert.deepEqual([nextStep(s).type, nextStep(s).step, nextStep(s).restUntil > s.now, homeView(s).resting > 0, homeView(s).closed], ['free', null, true, true, 'dizzy'])
      assert.throws(() => createRound({ spec: { kind: 'own' }, load: loadFor(s) }))
    }
    book.wait(2)
    const s = book.state()
    assert.deepEqual([restLeft(s), mayBegin(s, roundFor(s, '1.own')), nextStep(s).step.key, six(s)], [0, null, '1.own', 'dizzy'])
    assert.ok(createRound({ spec: { kind: 'own' }, load: loadFor(s) }))
  }
})
test('S3: the ten minutes hold across 04:00, a new zone and a clock set back', () => {
  const book = createBook().upTo('level2').at('2027-03-10T03:58:00Z').add('dizzy')
  assert.equal(mayBegin(book.wait(300).state(), { kind: 'own' }), 'resting')
  assert.equal(mayBegin(book.zone('Asia/Tokyo').state(), { kind: 'own' }), 'resting')
  assert.equal(mayBegin(book.wait(-7200).state(), { kind: 'own' }), 'resting')
  assert.ok(restLeft(book.state()) <= 600000)
})
test('S5, F11: an own round needs four finished kites and 3 s a breath, and says which was missing', () => {
  const own = (kites) => {
    const book = createBook().add('script', { step: 'F1' }).round('1.own', kites)
    const s = book.state()
    return [s.rows['1.own'].earned, s.explore.count, recapView(s, book.last).own.why, s.script.F2]
  }
  const lost = kite(500, 1000, 0, 0, { ended: 'stop', scored: false })
  const of = (whole, flags = {}) => kite(300, (whole - 600) / 2, 300, (whole - 600) / 2, { flags })
  assert.deepEqual(own(Array(6).fill(of(3000))), [true, 1, null, true])
  assert.deepEqual(own(Array(6).fill(of(2990))), [false, 0, 'fast', true])
  assert.deepEqual(own([lost, lost, lost, of(5000), of(5000), of(5000)]), [false, 0, 'few', true])
  assert.deepEqual(own([lost, lost, of(5000), of(5000), of(5000), of(5000)]), [true, 1, null, true])
  assert.deepEqual(own(Array(6).fill(of(5000, { splitBreath: 1 }))), [true, 1, null, true])
  // The next own round says why, until the kite is earned.
  const book = createBook().met({ whole: 2800 }).round('1.even').round('1.slow').round('guided').add('script', { step: 'F7' }).add('script', { step: 'F8' }).add('fly')
  assert.deepEqual([book.next().key, book.next().why, book.next().skip], ['1.own', 'fast', false])
  assert.equal(book.round('1.own').add('fly').next().why, undefined)
})
test('S9: a slow kite over 15 s earns nothing now; one stored under the old rules stands', () => {
  const long = Array(6).fill(kite(1000, 7000, 1000, 7000))
  const book = createBook().met().round('1.slow', long)
  assert.equal(book.state().rows['1.slow'].earned, false)
  const old = book.facts.map(({ rules: _, ...f }) => f)
  assert.equal(derive(old, { now: book.now, tz: 'UTC' }).rows['1.slow'].earned, true)
  assert.equal(old.length, book.facts.length)
})
test('S12: a card says "a little quicker" only when that is so, and "middle" when the limits moved the pace', () => {
  const said = (own) => { const n = Math.min(7300, Math.max(5000, own)); return ['quicker', 'yours'].map((p) => { const s = paceSaid(`even.${p}`, { own, n }); return p === 'quicker' ? s.little : s.name }) }
  assert.deepEqual(said(6000), [true, 'yours'])
  assert.deepEqual(said(4000), [false, 'middle'])      // a 4.0 s bead is no quicker than a 4.0 s breath
  assert.deepEqual(said(4500), [true, 'middle'])
  assert.deepEqual(said(8200), [true, 'middle'])
  assert.deepEqual(said(9000), [false, 'middle'])      // over 30% quicker
  const book = createBook().upTo('level3').add('pass', { list: 6 }).add('fly')
  book.round(book.next(), Array(6).fill(kite(500, 4000, 500, 5000)))
  const step = [book.next(), book.round(book.next()).next()].find((x) => x.spec.cell.endsWith('quicker'))
  assert.deepEqual([step.said.own, step.said.little], [10000, false])
  assert.equal(chartView(book.state()).cells.find((c) => c.pace === 'yours').said.name, 'middle')
})

test('F1: changing the zone, with a round of any kind in it, opens no day', () => {
  for (const dizzy of [false, true]) {
    const book = createBook({ tz: 'America/Toronto' }).upTo('level2').at('2027-06-05T01:00:00Z', 'America/Toronto')
    if (dizzy) book.round('2.even', 'SS', { end: 'dizzy' }).wait(601)
    else for (let n = 0; n < 6; n++) book.round('2.even')
    const { date } = book.state().day
    for (const zone of ['Asia/Tokyo', 'Pacific/Kiritimati', 'Europe/London', 'Asia/Tokyo']) {
      book.zone(zone).wait(60).round('1.own').wait(60)
      assert.deepEqual([book.state().day.date, six(book.state())], [date, dizzy ? 'dizzy' : 'six'], zone)
    }
  }
})
test('F1: the hour the next day opens, never told too soon', () => {
  const book = createBook().upTo('level2').at('2027-03-09T20:00:00Z').round('2.even')
  assert.deepEqual([nextDay(book.state()).hour, new Date(nextDay(book.state()).at).toISOString()], [4, '2027-03-10T04:00:00.000Z'])
  book.at('2027-03-10T03:05:00Z').round('2.even')
  assert.equal(nextDay(book.state()).hour, 8)          // 07:06
  for (const zone of ['UTC', 'Asia/Tokyo', 'America/St_Johns', 'Pacific/Pago_Pago']) {
    const at = nextDay(book.zone(zone).state()).at
    const [before, after] = [at - 1000, at].map((now) => derive(book.facts, { now, tz: zone }).day.sixUsed)
    assert.deepEqual([before > 0, after], [true, 0], zone)
  }
})
test('F1: a dizzy press before any round of the day belongs to that day', () => {
  const book = createBook().upTo('level2').at(NOON).add('dizzy')
  for (const wait of [0, 601, 3600, 5 * 3600]) {
    const s = book.wait(wait).state()
    assert.deepEqual([s.day.date, s.day.dizzy], ['2027-03-10', true])
  }
})
test('F1: 04:00 opens a day four hours after the last planned round or dizzy press, and not before', () => {
  const early = createBook().upTo('level2').at('2027-03-10T03:00:00Z')
  for (let n = 0; n < 6; n++) early.round('2.even')
  const closed = early.now
  early.round('1.own')                                 // an own round does not hold the day
  assert.equal(six(early.at(new Date(closed + 4 * 3600000 - 1000).toISOString()).state()), 'six')
  assert.equal(six(early.at(new Date(closed + 4 * 3600000 + 1000).toISOString()).state()), null)
  const pressed = createBook().upTo('level2').at('2027-03-10T03:59:00Z').add('dizzy')
  assert.equal(six(pressed.at('2027-03-10T07:58:00Z').state()), 'dizzy')
  assert.equal(six(pressed.at('2027-03-10T08:00:00Z').state()), null)
  const evening = createBook().upTo('level2').at('2027-03-09T20:00:00Z').round('2.even')
  assert.equal(evening.at('2027-03-10T04:01:00Z').state().day.sixUsed, 0)
})

// A clock a year ahead, put right. `noticed`: the page wrote down that it was.
function wrongClock({ noticed, dizzy }) {
  const book = createBook().upTo('level2')
  const right = new Date(book.now).toISOString()
  book.at('2028-02-01T12:00:00Z')
  if (dizzy) book.round('2.even', 'S', { end: 'dizzy' })
  else for (let n = 0; n < 6; n++) book.round('2.even')
  book.at(right)
  if (noticed) book.add('clock', book.state().clock)
  return book
}
test('F2: what was used under a wrong clock is today’s, once, and nobody is shut out past a day', () => {
  for (const dizzy of [false, true]) {
    const book = wrongClock({ dizzy, noticed: true })
    const why = dizzy ? 'dizzy' : 'six'
    if (dizzy) { assert.equal(six(book.state()), 'resting'); book.wait(601) }
    assert.equal(six(book.state()), why)
    assert.equal(book.state().clock, null)
    assert.equal(book.state().rows['2.even'].earned, !dizzy)
    book.wait(86400)
    assert.equal(six(book.state()), null)
    assert.equal(nextStep(book.state()).type !== 'free', true)
    assert.equal(book.round('2.longTail').state().day.sixUsed, 1)
  }
})
test('F2: until it is noticed the facts are today’s, and the state asks for the note', () => {
  const book = wrongClock({ dizzy: true })
  assert.deepEqual([mayBegin(book.state(), { kind: 'own' }), book.state().clock.past > book.now], ['resting', true])
  assert.equal(book.wait(3600).state().day.dizzy, true)
})
test('F2: a phone that wakes in the wrong year loses nothing when it is put right', () => {
  const book = createBook().upTo('ended')
  const before = book.state()
  const right = new Date(book.now).toISOString()
  book.round('2.even').round('2.even')
  book.at('1999-01-01T00:00:00Z')
  book.add('clock', book.state().clock)
  assert.notEqual(six(book.state()), null)             // everything ever flown is "today's", for a day
  assert.equal(six(book.wait(86400).state()), null)
  book.at(right).wait(300)
  const s = book.state()
  assert.deepEqual([s.hill.count, s.day.sixUsed, s.career], [before.hill.count + 2, 2, before.career])
  assert.deepEqual([s.explore.count, s.rows['1.even'].earnedAt !== null], [before.explore.count, true])
})
test('F2: a stamp does not follow a clock that was wrong', () => {
  const now = Date.parse(NOON)
  const at = (latest) => createStamp({ now: () => now, tz: () => 'UTC', newId: () => 'a', latest: () => latest })().at
  assert.deepEqual([at(now + 3600000), at(now + 400 * 86400000)], [now + 3600001, now])
  // Nor may it land where it would itself look like one.
  assert.deepEqual([at(now + 86400000), at(now + 86400000 - 1)], [now, now + 86400000])
})

test('F3: breathing outside a kite counts for the day, and goes with a round that is taken up again', () => {
  const book = createBook().upTo('level2').at(NOON).round('2.even', 'SS')
  const { patternedMs } = book.state().day
  book.add('time', { round: book.last, ms: 40000 })
  const step = book.next()
  assert.deepEqual([book.state().day.patternedMs - patternedMs, step.type, step.outsideMs], [40000, 'resume', 40000])
  const round = createRound({ spec: step.step.spec, size: step.step.size, load: loadFor(book.state()), kites: step.kites, outsideMs: step.outsideMs })
  assert.equal(round.time(0).total, 62000)
  const spent = createBook().upTo('level2').at(NOON).round('2.even', '', { end: 'stop' })
  assert.equal(six(spent.add('time', { round: spent.last, ms: 720000 }).state()), 'minutes')
})

test('F7: a kite in the air when the page died is unscored, breathed for at most 30 s, and uses its slot', () => {
  const book = createBook().upTo('level2').at(NOON).round('2.even', 'S', { id: 'k' })
  let id = 0
  const stamp = () => ({ id: `air${id++}`, at: book.now, tz: 'UTC' })
  const add = (note) => { const out = factsFromAir(stamp, note, book.state()); book.facts.push(...out); return out }
  const at = book.now
  book.wait(12)
  add({ round: 'k', slot: 1, size: 'full', at, kind: 'kite', run: 0 })
  let r = book.state().rounds.at(-1)
  assert.deepEqual([r.kites.length, r.slots[1], r.kites[1].ended, r.patternedMs], [2, 'dash', 'gone', 23000])
  assert.deepEqual(add({ round: 'k', slot: 1, size: 'full', at, kind: 'kite' }), [])       // already there
  const later = book.now
  book.wait(86400)
  const [run, lost] = add({ round: 'k', slot: 2, size: 'full', at: later, kind: 'kite', run: 4000 })
  r = book.state().rounds.at(-1)
  assert.deepEqual([run.ms, lost.kite.ms, lost.at - later, r.patternedMs, r.over, book.next().type !== 'resume'], [4000, 30000, 30000, 57000, true, true])
  for (const bad of [null, {}, { round: 'nobody', slot: 0, at }, { round: 'k', slot: 9, at }, { round: 'k', slot: 3, at: at + 9e9 }]) assert.deepEqual(add(bad), [])
  // Killing the page in every kite is no way round the limits.
  const chain = createBook().upTo('level2').at(NOON)
  chain.add('begun', { round: 'c', step: roundFor(chain.state(), '2.even'), control: 'two' })
  let n = 0
  for (; chain.next().type === 'resume' && n < 50; n++) {
    const from = chain.now
    chain.wait(12)
    chain.facts.push(...factsFromAir(() => ({ id: `c${n}`, at: chain.now, tz: 'UTC' }), { round: 'c', slot: chain.state().open.kites.length, size: 'full', at: from, kind: 'kite' }, chain.state()))
  }
  assert.deepEqual([n, chain.state().day.patternedMs], [6, 72000])
})

test('F8: a smaller size taken inside a round is kept if the page dies there', () => {
  const book = createBook().upTo('level2').at(NOON).round('2.square', [kite(3000, 3000, 3000, 0, { ended: 'size', scored: false, out: null })])
  assert.deepEqual([book.state().size, book.next().step.size], ['medium', 'medium'])
  const small = createBook().upTo('level2').at(NOON).round('2.square', [...kitesFor({ kind: 'plan', row: 'square' }, 'SS'), kite(2500, 2500, 2500, 2500, { size: 'medium' })])
  assert.equal(small.next().step.size, 'medium')
  // A size chosen between rounds still wins, and a cell has none.
  assert.equal(small.add('size', { size: 'full', from: 'list' }).state().size, 'full')
})

test('F10: one missing or damaged kite leaves the others standing', () => {
  const book = createBook().upTo('level2').at(NOON).round('2.even')
  const without = (slot, put = []) => derive([...book.facts.filter((f) => !(f.type === 'kite' && f.round === book.last && f.slot === slot)), ...put], { now: book.now, tz: 'UTC' })
  for (const slot of [0, 2, 5]) {
    const s = without(slot)
    assert.deepEqual([s.rows['2.even'].earned, s.rounds.at(-1).slots[slot] ?? 'dash', s.day.patternedMs], [true, 'dash', 55000], `${slot}`)
  }
  const [first] = book.facts.filter((f) => f.type === 'kite' && f.round === book.last)
  for (const kiteOf of [undefined, null, {}, { ...first.kite, size: 'tiny' }, { ...first.kite, in: 'long' }]) {
    const s = without(0, [{ ...first, id: 'x', kite: kiteOf }])
    assert.equal(s.rows['2.even'].earned, true)
    assert.ok(s.day.patternedMs >= 66000)              // unknown time is taken at its longest
  }
})
test('F10: a round this version cannot read still uses the day, and stops nothing', () => {
  const base = createBook().upTo('ended').at(NOON)
  const kite1 = kite(500, 5000, 500, 5000)
  for (const begun of [
    { key: '6.even', spec: { kind: 'newkind', row: 'even' }, size: 'full' }, { key: '2.dart', spec: { kind: 'plan', row: 'dart' }, size: 'full' },
    { key: '2.even', spec: { kind: 'plan', row: 'even' }, size: 'tiny' }, { spec: { kind: 'plan', row: 'even' }, size: 'full' }, { key: '2.even' },
    { key: 'nine.even.yours', spec: { kind: 'cell', cell: 'even.yours' }, size: 'full' }, null,
  ]) {
    const more = [begun && { type: 'begun', round: 'q', ...begun }, { type: 'kite', round: 'q', slot: 0, kite: kite1 }].filter(Boolean).map((f, i) => ({ id: `z${i}`, at: base.now + 1 + i, tz: 'UTC', ...f }))
    const s = derive([...base.facts, ...more], { now: base.now + 9000, tz: 'UTC' })
    assert.deepEqual([s.day.sixUsed, s.day.patternedMs, six(s)], [1, 11000, null], JSON.stringify(begun))
    nextStep(s); homeView(s); chartView(s); profileView(s); [1, 2, 3, 'heart', 4, 5].forEach((l) => listView(s, l)); s.rounds.forEach((r) => recapView(s, r.id))
  }
})
test('F10: what might have been a dizzy press is taken as one, for its day', () => {
  const book = createBook().upTo('level2').at(NOON)
  const now = book.now + 1000
  const read = (facts, more) => derive([...book.facts, ...facts], { now, tz: 'UTC', ...more })
  const f = (body) => ({ id: 'n', at: now - 500, tz: 'UTC', ...body })
  assert.equal(read([f({ type: 'unwell' })]).day.dizzy, true)
  assert.equal(read([f({ type: 'moonrise', safe: true })]).day.dizzy, false)
  assert.equal(six(read([f({ type: 'ended', round: book.last, how: 'faint' })])), 'resting')
  // Records the store could not hand over.
  assert.equal(six(read([], { unread: [{ fact: f({ type: 'dizzy' }) }] })), 'resting')
  assert.equal(six(read([], { unread: [{ fact: null, seenAt: now - 700000 }] })), 'dizzy')
  assert.equal(six(read([], { unread: [{ fact: f({ type: 'seen' }) }, { fact: null }, { fact: null, seenAt: now - 3 * 86400000 }, null] })), null)
})
test('F10: no bad fact is stored as a size, a dial or a pick', () => {
  const s = createBook().upTo('ended').add('size', { size: 'tiny' }).add('setting', { name: 'dial', value: 'storm' }).add('pick', { which: 'calm', cell: 'dart.slower' }).state()
  assert.deepEqual([s.size, s.hut.dial, s.picks.calm, flightFor(s, 'calm')], ['full', 'fair', null, null])
})

test('F12: two tabs on one round, or two daily rounds: all of it breathed, once counted', () => {
  const book = createBook().upTo('level2').at(NOON).round('2.even', 'SS', { id: 'same' })
  for (let slot = 2; slot < 6; slot++) for (let tab = 0; tab < 2; tab++) book.add('kite', { round: 'same', slot, kite: kite(500, 5000, 500, 5000) })
  const s = book.state()
  assert.deepEqual([s.day.patternedMs, s.rows['2.even'].count, s.day.sixUsed], [110000, 1, 1])
  const daily = createBook().upTo('level3').at(NOON).round('day.wind').round('day.wind')
  assert.deepEqual([daily.state().rows['day.wind'].count, daily.state().day.sixUsed], [1, 2])
  assert.equal(daily.wait(86400).round('day.wind').state().rows['day.wind'].count, 2)
})

test('F13: an own round of under three finished kites opens no half and sets no pace', () => {
  const book = createBook().upTo('level3').at(NOON).add('pass', { list: 0 }).add('fly')
  for (const flown of ['', 'SS', 'SSU']) {
    book.round(book.next(), flown, { end: 'stop' }).wait(30)
    assert.deepEqual([book.next().nine.opener, book.next().nine.half, book.state().nine.n], [true, 'A', null], flown)
  }
  book.round(book.next(), Array(6).fill(kite(500, 2000, 500, 2200)))
  assert.deepEqual([book.next().nine.place, book.state().nine.n, book.state().nine.own], [1, 5200, 5200])
})
test('F13: every cell set aside before an own round: a flight still has a pace, or there is none', () => {
  const book = createBook().upTo('level3').add('pass', { list: 0 })
  CELLS.forEach((cell) => book.add('aside', { cell }))
  book.add('seen', { what: 'picks.1' }).add('pick', { which: 'calm', cell: 'longTail.slower' }).at(NOON)
  assert.deepEqual(flightFor(book.state(), 'calm').spec.plan, cellPlan('longTail.slower', 6000))
  assert.throws(() => cellPlan('longTail.slower', null))
})

test('F14: a stamp that waited for its answer has the day of the answer', () => {
  const book = createBook().upTo('level5').at(NOON).round('5.even', 'SSSS', { end: 'dizzy' })
  const id = book.last
  book.at('2027-03-13T12:00:00Z').add('answer', { round: id, slot: 'round', question: 'ferry.1.a', choice: 0, right: true })
  assert.deepEqual([book.state().rows['5.even'].earnedDate, book.state().rounds.at(-1).earnedDay > book.state().rounds.at(-1).day], ['2027-03-13', true])
})

// ── a browser that keeps nothing ────────────────────────────────────────────

const bare = (book, guarded = false) => derive(book.facts, { now: book.now, tz: 'UTC', guarded })
test('unguarded: nothing with a plan or a rule begins, on any path; own rounds do', () => {
  const book = createBook().upTo('ended').add('pass', { list: 0 }).at(NOON)
  CELLS.forEach((cell) => book.add('aside', { cell }))
  book.add('seen', { what: 'picks.1' }).add('pick', { which: 'calm', cell: 'even.slower' })
  const s = bare(book)
  const planned = [roundFor(s, '1.even'), roundFor(s, '2.even'), roundFor(s, 'heart.even'), roundFor(s, '4.even'), roundFor(s, 'day.wind'), flightFor(s, 'calm'), { kind: 'plan', row: 'even' }]
  for (const step of planned) assert.equal(mayBegin(s, step), 'unguarded')
  assert.deepEqual(flightFor(s, 'calm').choices, [])
  assert.throws(() => createRound({ spec: { kind: 'plan', row: 'even' }, load: loadFor(s) }))
  for (const own of [roundFor(s, '1.own'), { kind: 'own' }, { kind: 'own', slots: 1 }]) assert.equal(mayBegin(s, own), null)
  assert.ok(createRound({ spec: { kind: 'own' }, load: loadFor(s) }))
  assert.deepEqual([nextStep(s).type, nextStep(s).why, nextStep(s).step.key], ['free', 'unguarded', '1.own'])
  assert.deepEqual([homeView(s).closed, homeView(s).sixLeft, listView(s, 2).rows[0].blocked, listView(s, 1).rows[0].blocked], ['unguarded', 0, 'unguarded', null])
  // It goes as soon as saving works, with nothing written down.
  const again = bare(book, true)
  assert.deepEqual([mayBegin(again, roundFor(again, '2.even')), nextStep(again).type, homeView(again).closed], [null, 'round', null])
  assert.equal(derive(book.facts, { now: book.now, tz: 'UTC' }).guarded, true)
  for (const odd of [null, 0, 'yes']) assert.equal(bare(book, odd).guarded, false)
})
test('unguarded: a first visit has its own round, the meeting, and never a dead end', () => {
  const book = createBook()
  const answer = (choice) => { for (const { type, ...body } of answersTo(nextStep(bare(book)), choice)) book.add(type, body) }
  assert.equal(nextStep(bare(book)).type, 'welcome')
  answer('go')
  const first = nextStep(bare(book))
  assert.deepEqual([first.key, first.script, mayBegin(bare(book), first)], ['1.own', 'F2', null])
  book.round(first).wait(20)
  assert.equal(nextStep(bare(book)).type, 'meeting')
  answer('begin')
  for (let n = 0; n < 3; n++) {
    const s = bare(book)
    assert.deepEqual([nextStep(s).type, nextStep(s).why, mayBegin(s, nextStep(s).step), homeView(s).open], ['free', 'unguarded', null, true])
    book.round(nextStep(s).step).wait(20)
  }
  // The first session is taken up where it was.
  assert.deepEqual([nextStep(bare(book, true)).key, nextStep(bare(book, true)).script], ['1.even', 'F4'])
})
test('unguarded: a planned round cut off is not gone on with until saving works; an own round is', () => {
  const book = createBook().upTo('level2').at(NOON).round('2.even', 'SS')
  assert.deepEqual([nextStep(bare(book)).type, nextStep(bare(book, true)).type], ['free', 'resume'])
  const own = createBook().upTo('level2').at(NOON).round('1.own', 'SS')
  assert.equal(nextStep(bare(own)).type, 'resume')
  assert.equal(nextStep(bare(createBook().upTo('level2').at(NOON).add('dizzy'))).why, 'dizzy')      // the nearer reason
})

test('X15: the last kite of the first session is one of today’s, and counts toward nothing else', () => {
  const upTo = () => createBook().met().round('1.even').round('1.slow').round('guided')
  const flown = kite(400, 2600, 300, 3000, { success: null, relations: { clean: true } })
  const [body] = answersTo(upTo().next(), 'done', { kite: flown })
  assert.deepEqual([body.type, body.step, body.kite.in, 'relations' in body.kite], ['script', 'F7', 2600, false])
  const kept = upTo().add('script', body)
  const bareOne = upTo().add('script', { step: 'F7' })
  const [a, b] = [kept.state(), bareOne.state()]
  assert.deepEqual([kitesToday(a).length, kitesToday(b).length], [25, 24])
  assert.deepEqual(kitesToday(a).at(-1), { key: 'lastKite', round: null, slot: 0, size: 'full', parts: { rest: 400, in: 2600, pause: 300, out: 3000 } })
  // Apart from the kite itself, the state is the same.
  const rest = ({ lone: _, ...s }) => JSON.stringify(s, (k, v) => (v instanceof Map ? [...v] : v))
  assert.equal(rest(a), rest(b))
  assert.equal(b.lone, null)
  // A round flown after it comes after it; tomorrow it is no longer today's.
  assert.equal(kitesToday(kept.round('1.longTail').state())[24].key, 'lastKite')
  assert.equal(kitesToday(kept.wait(2 * 86400).state()).length, 0)
  // Skipped, let go, or unreadable: nothing went up.
  assert.equal(answersTo(upTo().next(), 'skip')[0].kite, undefined)
  for (const odd of [{ ...flown, ended: 'stop', scored: false }, { ...flown, size: 'tiny' }, 'kite']) {
    const book = upTo()
    book.facts.push({ id: 'odd', at: book.now + 1, tz: 'UTC', type: 'script', step: 'F7', kite: odd })
    const s = derive(book.facts, { now: book.now + 2, tz: 'UTC' })
    assert.deepEqual([kitesToday(s).length, s.script.F7, s.day.dizzy], [24, true, false])
  }
})

test('Y18, Y3: the recap says what fit, what was answered, and the typical kite beside its rule', () => {
  const book = createBook().upTo('level5').at(NOON)
  const spec = { ...roundFor(book.state(), '4.even').spec, kind: 'listen', programme: 'frames', gated: false }
  book.round({ key: '5.even', spec, size: 'full' }, 'SSSSMS')
  const id = book.last
  for (let slot = 0; slot < 6; slot++) book.add('answer', { round: id, slot, question: `T${slot}`, choice: 1, right: slot === 0 })
  const view = recapView(book.state(), id)
  assert.deepEqual([view.slots, view.answers, view.earned], [['yes', 'yes', 'yes', 'yes', 'no', 'yes'], { each: ['right', 'missed', 'missed', 'missed', 'missed', 'missed'], round: null, right: 1, of: 6 }, false])
  assert.equal(book.state().rows['5.even'].count, 0)
  const even = createBook().met().round('1.even', 'MMMMMM')
  const met = createBook().met().round('1.even', 'SSSSSS')
  for (const b of [even, met]) {
    const v = recapView(b.state(), b.last)
    assert.deepEqual([Object.keys(v.typical), v.typical.kites, v.rule.row, v.rule.allowed > 0, v.answers], [['rest', 'in', 'pause', 'out', 'whole', 'kites'], 6, 'even', true, null])
  }
  const empty = createBook().met().round('1.slow', '', { end: 'stop' })
  assert.deepEqual([recapView(empty.state(), empty.last).typical, recapView(empty.state(), empty.last).rule.least], [null, 10000])
})
