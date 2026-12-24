// Careers to look at the places in, written with the career's own test book. Every one is a
// list of facts the game could have stored.

import { createBook, kite } from '../../../career/testkit.js'
import { flightFor, nextStep, LEVELS } from '../../../career/index.js'
import { passagesFor } from '../../../listen/index.js'

const DAY = 86400
const START = '2027-02-01T09:00:00Z'
const book = (start = START) => createBook({ start })
const every = LEVELS.flatMap((l) => l.rows.filter((r) => r !== 'own').map((r) => `${l.id}.${r}`))

// Flies the nine from the chart, a half a day. calm and energy marks come from `mark`.
const mark = (i) => ({ calm: [38 + (i * 7) % 30, 44 + (i * 11) % 40], energy: [60 - (i * 5) % 34, 48 + (i * 13) % 26] })
function flyNine(b, { cells = 9 } = {}) {
  b.add('pass', { list: 4 })
  let flown = 0
  for (let n = 0; n < 60 && flown < cells; n++) {
    const s = b.add('fly').state()
    const step = nextStep(s)
    if (step.type !== 'round') { b.wait(DAY); continue }
    if (!step.nine) { if (step.skip) b.add('skip'); const again = nextStep(b.state()); if (!again.nine) { b.wait(DAY); continue } b.round(again, 'SSSSMS', { rate: mark(n) }); flown += again.nine.opener ? 0 : 1; continue }
    b.round(step, step.nine.opener ? 'SSSSSS' : n % 4 === 1 ? 'SMSMSM' : 'SSSSMS', { rate: mark(n) })
    if (!step.nine.opener) flown++
    b.wait(700)
  }
  return b
}
// So many successful rounds on a row, a few a day, without asking the career each time.
function many(b, key, count) {
  const have = b.state().rows[key].count
  if (count <= have) return b
  const first = b.round(key).facts.findLast((f) => f.type === 'begun')
  const step = { key, spec: first.spec, size: first.size }
  for (let n = have + 1; n < count; n++) { b.wait(n % 5 === 0 ? DAY : 600); b.round(step, 'SSSSSS', { size: first.size }) }
  return b
}
const COUNTS = [2, 3, 10, 25, 50, 100, 1, 4, 12, 27]                 // and one row at a thousand
const spoken = (b, n) => {
  for (let i = 0; i < n; i++) {
    const s = b.state()
    const passages = passagesFor({ level: 5, seed: i + 1, seen: s.hut.heard, programme: 'serial' })
    b.round({ type: 'round', key: '5.even', row: 'even', level: 5, spec: { kind: 'listen', row: 'even', seed: i + 1, programme: 'serial', passages, gated: false }, size: 'full' }, 'SSSSSS')
    b.wait(DAY / 2)
  }
  return b
}

export const BOOKS = {
  // the meeting is over and no kite has been earned: a first round of quick small breaths
  nothing: () => book().add('script', { step: 'F1' }).round('1.own', Array(6).fill(kite(200, 1000, 200, 1100))).add('script', { step: 'F2' })
    .add('size', { size: 'small', from: 'meeting' }).add('script', { step: 'F3' }).wait(30),
  firstDay: () => book().script().wait(60),
  one: () => book().met({ whole: 5000 }).round('1.even').wait(60),
  level1: () => { const b = book().script().wait(DAY); b.round('1.longTail').round('1.even').round('1.square', 'MMSMSM').round('1.square', 'MMSMSM').round('1.square', 'SMMSMM'); return b.wait(DAY) },
  ready2: () => { const b = book().script().wait(DAY); b.earn(1).wait(DAY); return b },
  level2: () => { const b = book().upTo('level2'); b.round('2.even').round('2.square').wait(300); return b },
  nineOpen: () => book().upTo('level2done'),
  chart: () => { const b = flyNine(book().upTo('level3'), { cells: 5 }); return b.wait(DAY) },
  chartHalf: () => flyNine(book().upTo('level3'), { cells: 5 }).wait(60),
  picked: () => {
    const b = flyNine(book().upTo('level3'))
    b.add('pick', { which: 'calm', cell: 'longTail.slower' }).add('pick', { which: 'lively', cell: 'even.quicker' }).add('seen', { what: 'picks.1' })
    for (let i = 0; i < 9; i++) {
      b.wait(DAY)
      b.round(flightFor(b.state(), 'calm', { rounds: i % 3 ? 1 : 2 }), i % 3 ? 'SSSSSS' : 'SSSSSSSSSSSS', { rate: { calm: mark(i + 2).calm } })
      if (i % 2) b.round(flightFor(b.state(), 'lively'), 'SSSSSS', { rate: { energy: mark(i).energy } })
    }
    return b.wait(DAY)
  },
  both: () => { const b = BOOKS.picked(); b.add('fly').round('3.even').round('day.wind'); return b.wait(600) },
  six: () => { const b = BOOKS.picked(); b.add('fly'); for (const k of ['3.even', '3.longTail', '3.square', '3.tallTop', '3.even', 'day.wind']) b.round(k); return b.add('seen', { what: 'cap' }).wait(120) },
  dizzy: () => { const b = BOOKS.picked(); b.add('fly').round(flightFor(b.state(), 'lively'), 'SSU', { end: 'dizzy' }); return b.wait(60) },
  dizzyLater: () => BOOKS.dizzy().wait(900),
  dizzyNext: () => BOOKS.dizzy().wait(DAY),
  // about thirty rounds on the hill
  thirty: () => { const b = BOOKS.picked(); many(b, '2.even', 8); many(b, '1.longTail', 10); many(b, '3.even', 4); return b.wait(DAY) },
  ended: () => book().upTo('ended'),
  heartDay: () => { const b = book().upTo('ended'); if (b.state().daily.kind !== 'heartDay') b.wait(DAY); return b },
  relay: () => spoken(book().upTo('relay').add('setting', { name: 'sound', value: true }), 3).wait(DAY),
  // went on without sound, and has reached the hut
  quiet: () => book().upTo('relay').add('setting', { name: 'sound', value: false }).wait(DAY),
  // a round has only just ended: the dizzy button is still up
  just: () => { const b = BOOKS.relay(); b.add('pick', { which: 'calm', cell: 'longTail.slower' }); return b.add('fly').round('5.longTail').wait(60) },
  everything: () => {
    const b = flyNine(book('2026-03-01T09:00:00Z').upTo('relay'))
    b.add('pick', { which: 'calm', cell: 'longTail.slower' }).add('pick', { which: 'lively', cell: 'tallTop.quicker' }).add('seen', { what: 'picks.1' })
    spoken(b, 6)
    every.forEach((key, i) => many(b, key, i === 6 ? 1000 : COUNTS[(i > 6 ? i - 1 : i) % COUNTS.length]))
    many(b, 'day.wind', 12)
    for (let i = 0; i < 26; i++) { b.wait(3 * 3600); b.round('1.own', Array(6).fill(kite(700, 2600, 800, 3300))) }
    return b.add('seen', { what: 'relayed' }).wait(DAY)
  },
}
