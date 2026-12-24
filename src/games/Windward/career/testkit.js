// For tests: a book of facts written by hand, with whole rounds given as letters.
//   S scored and succeeded · M scored and did not · U closed unscored

import { planFor, judgeRound } from '../core/index.js'
import { fact } from './facts.js'
import { derive } from './derive.js'
import { roundFor, nextStep } from './next.js'
import { levelOf, keyOf } from './levels.js'

export const kite = (rest, i, pause, out, more) => ({
  begin: 0, end: rest + i + pause + out, ms: rest + i + pause + out, rest, in: i, pause, out, ended: 'flown', scored: true, size: 'full', flags: {}, ...more,
})
const RULE_KITES = {
  even: [500, 4000, 500, 4000], slow: [500, 5000, 500, 5000], longTail: [500, 2500, 500, 4500], tallTop: [500, 4500, 500, 2500],
  rightWing: [500, 3000, 2500, 3000], leftWing: [2500, 3000, 500, 3000], square: [3000, 3000, 3000, 3000], matched: [500, 4000, 500, 4000],
}
const partsFor = (spec, size, slot) => {
  if (spec.kind === 'own') return [500, 2300, 500, 2700]
  if (spec.kind === 'rule') return RULE_KITES[spec.row]
  const p = planFor(spec, size, slot)
  return [p.rest, p.in, p.pause, p.out]
}
export function kitesFor(spec, letters, size = 'full') {
  return [...letters].map((letter, slot) =>
    letter === 'U' ? kite(500, 1000, 0, 0, { ended: 'stop', scored: false, size })
      : letter === 'M' ? kite(500, 1100, 500, 8900, { size })
        : kite(...partsFor(spec, size, slot), { size }))
}

export function createBook({ start = '2027-02-01T12:00:00Z', tz = 'UTC', config } = {}) {
  let t = Date.parse(start)
  let zone = tz
  let n = 0
  const facts = []
  const stamp = () => ({ id: `f${String(n++).padStart(5, '0')}`, at: ++t, tz: zone })
  const book = {
    facts,
    get now() { return t },
    at(when, z = zone) { t = Date.parse(when); zone = z; return book },
    wait(seconds) { t += seconds * 1000; return book },
    zone(z) { zone = z; return book },
    add(type, data) { facts.push(fact[type](stamp(), data)); return book },
    state: (more = {}) => derive(facts, { now: t, tz: zone, config, ...more }),
    next: () => nextStep(book.state()),
    // letters or kites. end: how it was cut short, if it was. calls: 1 to 6 each.
    round(step, flown = 'SSSSSS', { end, calls, id = `r${n}`, size = step.size ?? 'full', rate } = {}) {
      const s = typeof step === 'string' ? roundFor(book.state(), step) : step
      const kites = typeof flown === 'string' ? kitesFor(s.spec, flown, size) : flown
      if (rate) Object.entries(rate).forEach(([line, [value]]) => book.add('rating', { round: id, line, when: 'before', value }))
      book.add('begun', { round: id, step: s, size, control: 'two' })
      kites.forEach((k, slot) => {
        t += k.ms
        book.add('kite', { round: id, slot, kite: { ...k, success: judgeRound(s.spec, kites.slice(0, slot + 1)).kites[slot].success } })
        if (calls) book.add('call', { round: id, slot, value: calls[slot] })
      })
      if (end) book.add('ended', { round: id, how: end })
      if (rate) Object.entries(rate).forEach(([line, [, value]]) => book.add('rating', { round: id, line, when: 'after', value }))
      book.last = id
      return book
    },
    // Everything the first session writes, with a first round of a breath of this many ms.
    met({ whole = 6000, size } = {}) {
      book.add('script', { step: 'F1' })
      const k = kite(500, (whole - 1000) * 0.45, 500, (whole - 1000) * 0.55)
      book.round('1.own', Array(6).fill(k)).add('size', { size: size ?? book.state().size, from: 'meeting' }).add('script', { step: 'F3' })
      return book
    },
    script() { return book.met().round('1.even').round('1.slow').round('guided').add('script', { step: 'F7' }).add('script', { step: 'F8' }) },
    earn(level, rows = levelOf(level).core) {
      rows.filter((r) => r !== 'own').forEach((r) => { if (!book.state().rows[keyOf(level, r)].earned) book.round(keyOf(level, r)) })
      return book
    },
    open(level) { return book.add('open', { level }) },
    // Up to a stage, each level on a day of its own. Leaves the clock ten days on, at noon.
    upTo(stage) {
      const day = () => { t += 86400000 }
      book.script()
      if (stage === 'met') return settle()
      day(); book.earn(1).open(2)
      if (stage === 'level2') return settle()
      day(); book.earn(2)
      if (stage === 'level2done') return settle()
      book.add('offer', { level: 'nine', answer: 'level3' }).open(3)
      if (stage === 'level3') return settle()
      day(); book.earn(3).open('heart')
      if (stage === 'byheart') return settle()
      day(); book.earn('heart', ['even', 'longTail', 'square'])
      if (stage === 'lastflight') return settle()
      day(); book.round('heart.lastFlight').add('seen', { what: 'ending' })
      if (stage === 'ended') return settle()
      day(); book.earn(4).open(5)
      return settle()
      function settle() { t += 10 * 86400000; return book }
    },
  }
  return book
}
