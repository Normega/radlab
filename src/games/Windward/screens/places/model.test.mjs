import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { BOOKS } from './bench/books.js'
import { cardFor } from './parts/card.js'
import * as m from './parts/model.js'
import { chartView, flightFor, levelsView, nextStep, paceSaid, roundFor, LEVELS } from '../../career/index.js'
import { say, has } from '../../words/index.js'

const made = new Map()
const at = (name) => { if (!made.has(name)) made.set(name, BOOKS[name]().state()); return made.get(name) }
const said = ([id, data], where) => { assert.ok(has(id), `${where}: no line ${id}`); const t = say(id, data); assert.ok(!/[{}]|undefined|NaN|\[/.test(t), `${where}: "${t}"`); return t }

test('dates are lower case, and carry a year only when it is another', () => {
  assert.equal(m.dateWords('2027-03-01', '2027-05-09'), '1 march')
  assert.equal(m.dateWords('2026-03-01', '2027-05-09'), '1 march 2026')
  assert.equal(m.dayWords('2026-12-23'), 'wednesday')
})
test('home names what a press begins with', () => {
  assert.deepEqual(m.firstUp(at('nothing')), ['name.row.even'])
  assert.deepEqual(m.firstUp(at('chart')), ['name.level.nine'])
  assert.deepEqual(m.firstUp(at('picked')), ['name.row.own', 'name.row.even'])
  assert.deepEqual(m.firstUp(at('six')), [])
})
test('a shut day is said with its own reason', () => {
  assert.equal(m.closedToday(at('six')), 'home.ownOnly')
  assert.equal(m.closedToday(at('dizzy')), 'blocked.dizzy')
  assert.equal(m.closedToday(at('dizzyNext')), null)
})
test('the list marks the next kite even before the own round of the day', () => {
  const state = at('level1')
  assert.equal(nextStep(state).key, '1.own')
  assert.equal(m.listOf(state, 1).rows.find((r) => r.next).row, 'tallTop')
  assert.equal(m.listOf(at('dizzy'), 3).rows.some((r) => r.next), false)
})
test('every reason a row can be shut has words', () => {
  for (const name of Object.keys(BOOKS)) {
    const state = at(name)
    for (const l of LEVELS) for (const r of m.listOf(state, l.id).rows) if (r.blocked) said(m.whyNot(state, r.blocked, r.key), `${name} ${r.key}`)
  }
  assert.equal(m.whyNot(at('level2'), 'level', '3.even')[0], 'level.why.3')
  assert.equal(m.whyNot(at('level2'), 'row', '2.changing')[0], 'row.changing.locked')
})
test('the minutes until a quicker round are at least one', () => {
  const state = at('picked')
  const soon = (ago) => m.whyNot({ ...state, day: { ...state.day, lastPatterned: { closedAt: state.now - ago } } }, 'quickerGap')[1].minutes
  assert.deepEqual([soon(0), soon(599999), soon(181000)], [10, 1, 7])
})
test('the card has words for every row, flight and step, in every state', () => {
  for (const name of Object.keys(BOOKS)) {
    const state = at(name)
    const steps = [...LEVELS.flatMap((l) => l.rows.map((r) => `${l.id}.${r}`)), 'guided', ...(state.daily.open ? ['day.wind', state.daily.kind === 'heartDay' ? 'day.heartDay' : 'day.wind'] : [])].map((k) => roundFor(state, k))
    steps.push(...['calm', 'lively'].map((w) => flightFor(state, w)).filter(Boolean), { type: 'lastKite', spec: { kind: 'own', slots: 1 } })
    const next = nextStep(state)
    if (next.type === 'round') steps.push(next)
    for (const step of steps) {
      const card = cardFor(state, step)
      const where = `${name} ${step.key ?? step.type}`
      said(card.title, where)
      for (const line of [card.chip, card.skill, card.numbers, card.why, card.uses, ...card.speech, ...card.lines, ...card.small, ...card.fold].filter(Boolean)) said(line, where)
      assert.ok([0, 3].includes(card.sizes.length), where)
    }
  }
})
test('a row shows a number and a rank only from its second round', () => {
  assert.equal(cardFor(at('one'), roundFor(at('one'), '1.even')).record.shown, 'stamp')
  assert.equal(cardFor(at('one'), roundFor(at('one'), '1.even')).record.nextRank, null)
  assert.deepEqual(m.rankShown(1), { rank: null, next: null })
  assert.equal(m.rankShown(2).rank, 'novice')
  assert.equal(m.rankShown(1000).next, null)
})
test('the hill has seven strips, foot first, and the nine sit between two and three', () => {
  const hill = m.hillOf(at('level2'), levelsView(at('level2')))
  assert.deepEqual(hill.map((l) => l.id), [1, 2, 'nine', 3, 'heart', 4, 5])
  assert.deepEqual(hill.map((l) => l.state), ['complete', 'open', 'locked', 'locked', 'locked', 'locked', 'locked'])
  assert.ok(m.hillOf(at('ready2'), levelsView(at('ready2')))[1].may)
})
test('the second half of the nine waits for another day', () => {
  assert.equal(m.passWait(at('chartHalf')), 'blocked.half')
  assert.equal(m.passWait(at('chart')), null)
  assert.equal(m.passWait(at('dizzy')), 'blocked.dizzy')
})
test('a cell draws its last few pairs and its sheet has them all, oldest first', () => {
  const calm = chartView(at('picked')).cells.find((c) => c.calm)
  const [all] = m.linesOf(calm.marks)
  const [few] = m.linesOf(calm.marks, m.RECENT)
  assert.ok(all.pairs.length > m.RECENT)
  assert.deepEqual(few.pairs, all.pairs.slice(-m.RECENT))
})
test('the line has one kite for each round the hill counts, newest first', () => {
  for (const name of ['nothing', 'one', 'picked', 'everything']) {
    const kites = m.hillKites(at(name))
    assert.equal(kites.length, at(name).hill.count)
    assert.deepEqual(kites.map((k) => k.n), kites.map((_, i) => kites.length - i))
    assert.equal(m.strings(kites).reduce((n, s) => n + s.kites.length, 0), kites.length)
  }
})
test('home draws what this player has, and no more', () => {
  const first = m.sceneOf(at('firstDay'))
  assert.deepEqual([first.calm, first.lively, first.board, first.chart, first.mast], [null, null, 'cloth', 0, false])
  const open = m.sceneOf(at('nineOpen'))
  assert.deepEqual([open.calm, open.board, open.chart], [undefined, 'chalked', 0])
  const picked = m.sceneOf(at('picked'))
  assert.deepEqual(picked.calm.parts, chartView(at('picked')).cells.find((c) => c.calm).plan)
  assert.equal(picked.chart, 9)
  assert.equal(m.sceneOf(at('both')).board, 'done')
  assert.equal(m.sceneOf(at('ended')).mast, true)
})
test('after a dizzy press the own kite waits ten minutes, and says how many are left', () => {
  assert.deepEqual(m.whyNotOwn(at('dizzy')), ['blocked.resting', { minutes: 9 }])
  assert.equal(m.whyNotOwn(at('dizzyLater')), null)
  assert.equal(cardFor(at('dizzy'), roundFor(at('dizzy'), '1.own')).why[0], 'blocked.resting')
  assert.equal(cardFor(at('dizzyLater'), roundFor(at('dizzyLater'), '2.even')).why[0], 'blocked.dizzy')
})
test('a dizzy press outside a round counts ten minutes as well', () => {
  const b = BOOKS.level1()
  b.add('dizzy', {})
  assert.deepEqual(m.whyNotOwn(b.state()), ['blocked.resting', { minutes: 10 }])
})
test('every card with a plan or a rule says that small breaths are fine, and what it uses', () => {
  const state = at('ended')
  for (const l of LEVELS) for (const r of l.rows) {
    const step = roundFor(state, `${l.id}.${r}`)
    const card = cardFor(state, step)
    if (step.spec.kind === 'own') continue
    assert.ok(card.lines.some(([id]) => id === 'card.small'), step.key)
    assert.equal(card.uses[0], 'card.six', step.key)
    assert.equal(card.lines.some(([id]) => id === 'call.free'), l.id === 3, step.key)
  }
  assert.ok(cardFor(state, roundFor(state, '1.slow')).fold.some(([id]) => id === 'row.slow.top'))
})
test('paces are named for what they are', () => {
  const state = at('picked')
  const nine = (own) => ({ ...state, nine: { ...state.nine, own, n: Math.min(7300, Math.max(5000, own)) } })
  assert.deepEqual([6000, 3600, 9000].map((own) => m.paceName(nine(own), 'yours')), ['yours', 'middle', 'middle'])
  assert.equal(m.paceName(nine(9000), 'slower'), 'slower')
  const said = (own) => m.quickerLine(paceSaid('even.quicker', nine(own).nine))
  assert.equal(said(6000)[0], 'nine.quicker.1')
  assert.equal(said(9000)[0], 'nine.quicker.numbers')
  assert.equal(said(3600)[0], 'nine.quicker.numbers')                  // not quicker than their own at all
})
test('a newcomer\'s first two cards say what they can use, and the list says the rest', () => {
  const b = BOOKS.nothing()
  const F4 = nextStep(b.state())
  assert.equal(F4.script, 'F4')
  const ids = (card) => [...card.lines, card.uses].filter(Boolean).map(([id]) => id)
  const first = cardFor(b.state(), F4)
  assert.deepEqual(ids(first), ['card.shortRest', 'card.small'])
  assert.ok(first.newcomer)
  assert.ok(!first.fold.some(([id]) => id === 'card.begun'))
  const list = cardFor(b.state(), roundFor(b.state(), '1.even'))
  assert.deepEqual(ids(list), ['card.shortRest', 'card.noBead', 'card.small', 'card.six'])
  b.wait(86400)
  assert.ok(ids(cardFor(b.state(), nextStep(b.state()))).includes('card.six'))
})
test('with the sound off, the card says the words are what is used', () => {
  assert.equal(m.wordsNow({ sound: false, captions: 'off' }), 'instead')
  assert.equal(m.wordsNow({ sound: null, captions: 'with' }), 'instead')
  assert.equal(m.wordsNow({ sound: true, captions: 'with' }), 'with')
})
test('every word id written in these files is in words/', () => {
  const here = new URL('./', import.meta.url)
  const files = ['', 'parts/'].flatMap((d) => readdirSync(new URL(d, here)).filter((f) => /\.jsx?$/.test(f)).map((f) => new URL(d + f, here)))
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const [, id] of text.matchAll(/['"`]((?:app|home|list|level|card|row|chart|rate|pick|nine|flight|relay|profile|set|size|keep|records|reminders|remind|quicker|blocked|recap|offer|wind|dizzy|cap|call|end|name|s1|first|away)\.[\w.]+)['"`]/g)) {
      assert.ok(has(id), `${file.pathname.split('/').at(-1)}: ${id}`)
    }
  }
})
