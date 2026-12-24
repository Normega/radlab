// What the end screen shows, and the one line of JSON the person can copy.
//
// The two controls are being compared, so the same fingers must get the same words
// under both, or the row must say that it cannot be told. A one-button log does not
// say which breath a hold was. So a count from it is { n }, { n, bound: 'atMost' } when
// some of them may be something else, { n, bound: 'atLeast' } when more may be hidden,
// or null when the log cannot tell at all. Both controls always get every row.

import { INPUT_RULES, PARTS, isOneBreath, leftOut, median, ownPace, replayRound } from '../core/index.js'

const count = (list, test) => list.filter(test).length

export function summarize(round) {
  const { kites, earned, outside } = replayRound(round)
  const own = round.spec.kind === 'own'
  const one = round.control === 'one'
  const { log } = round
  const lost = (rule) => {
    if (one && rule === 'twoPads') return null
    const n = count(replayRound(round, rule).kites, (k) => k.flags.pauseLost)
    return one && n > 0 ? { n, bound: 'atMost' } : { n }
  }
  const unsure = one && kites.some((k) => k.flags.turnUnsure)
  const notes = (what) => count(log, (e) => e.type === 'note' && e.what === what)
  return {
    control: round.control, spec: round.spec, size: round.size, endedBy: round.endedBy, earned,
    kites: kites.length,
    scored: count(kites, (k) => k.scored),
    flown: count(kites, (k) => k.ended === 'flown'),
    unscored: count(kites, (k) => !k.scored),
    succeeded: own ? null : count(kites, (k) => k.success === true),
    // Only the 0.3 s floor stood between these and a kite that counts.
    shortStillOnly: own ? null
      : count(kites, (k) => k.failed.length > 0 && k.failed.every((f) => f === 'pauseShort' || f === 'restShort')),
    own: own ? ownPace(kites) : null,
    leftOut: leftOut(kites),
    pausesLost: Object.fromEntries(INPUT_RULES.map((rule) => [rule, lost(rule)])),
    split: one ? null : { n: count(kites, (k) => k.flags.splitBreath) },
    reversed: one ? null : { n: count(kites, (k) => k.flags.reversed) },
    outside: unsure ? { n: outside, bound: 'atLeast' } : { n: outside },
    ignored: notes('ignored'),
    second: notes('second'),
    cancelled: count(log, (e) => e.how === 'cancelled'),
    slides: one ? null : { n: count(log, (e) => e.type === 'press' && e.how === 'slide') },
    medians: Object.fromEntries(PARTS.map((p) => [p, median(kites.filter(isOneBreath).map((k) => k[p]))])),
  }
}

// A log as one string of words: ms since the round's first event, what happened, marks.
//   b begin · i o p press in, out, the one button · I O P let go
//   i2 I2 a second finger on a pad already held · b0 i0 a press that did nothing
//   x:why a kite let go by the game · s:size a size change
//   * the phone took the touch · ~ the thumb slid to the other pad · ! the game let go
//   +12 it reached the page 12 ms after its moment had been settled
const LETTER = { in: 'i', out: 'o', one: 'p' }
const PAD = { i: 'in', o: 'out', p: 'one' }
const MARK = { cancelled: '*', slide: '~', forced: '!' }
const HOW = { '*': 'cancelled', '~': 'slide', '!': 'forced' }

function wordFor(e) {
  if (e.type === 'begin') return 'b'
  if (e.type === 'close') return `x:${e.why}`
  if (e.type === 'size') return `s:${e.size}`
  const letter = LETTER[e.pad] ?? 'b'
  if (e.type === 'note') return e.what === 'second' ? `${letter}2` : e.what === 'secondUp' ? `${letter.toUpperCase()}2` : `${letter}0`
  return e.type === 'press' ? letter : letter.toUpperCase()
}
export function encodeLog(log) {
  const t0 = log[0]?.t ?? 0
  return log.map((e) => `${e.t - t0}${wordFor(e)}${MARK[e.how] ?? ''}${e.late ? `+${e.late}` : ''}`).join(' ')
}
export function decodeLog(text) {
  return text.split(' ').filter(Boolean).map((word) => {
    const [, t, letter, note, more, mark, late] = /^(\d+)([a-zA-Z])([02]?)(?::(\w+))?([*~!]?)(?:\+(\d+))?$/.exec(word)
    const at = { t: Number(t), ...(late && { late: Number(late) }) }
    const how = mark ? { how: HOW[mark] } : {}
    const lower = letter.toLowerCase()
    const pad = PAD[lower] && { pad: PAD[lower] }
    if (letter === 'x') return { ...at, type: 'close', why: more }
    if (letter === 's') return { ...at, type: 'size', size: more }
    if (note) return { ...at, type: 'note', what: note === '0' ? 'ignored' : letter === lower ? 'second' : 'secondUp', ...pad, ...how }
    if (letter === 'b') return { ...at, type: 'begin' }
    return { ...at, type: letter === lower ? 'press' : 'release', ...pad, ...how }
  })
}

// No name, no identifier, and no time of day: logs count from their own start.
export function toCopy(run, device) {
  return JSON.stringify({
    test: 'breath-controls', v: 2, rules: run.rules, day: run.day, order: run.order, quick: run.quick,
    ...device, size: run.size, c0: run.c0, answers: run.answers, ended: run.ended,
    rounds: run.rounds.map((r) => ({
      control: r.control, ...r.spec, size: r.size, end: r.endedBy, by: r.by,
      ...(r.spec.kind === 'own' && { pace: ownPace(replayRound(r).kites) }),
      log: encodeLog(r.log),
    })),
  })
}
// The other way: rounds that replayRound() can read.
export function fromCopy(text) {
  const { rounds, ...rest } = JSON.parse(text)
  return {
    ...rest,
    rounds: rounds.map(({ control, kind, row, size, end, by, log }) =>
      ({ control, spec: row ? { kind, row } : { kind }, size, endedBy: end, by, log: decodeLog(log) })),
  }
}

export function deviceNow(win = window) {
  const coarse = win.matchMedia('(pointer: coarse)').matches
  const small = Math.min(win.screen.width, win.screen.height) < 600
  return { device: !coarse ? 'computer' : small ? 'phone' : 'tablet', screen: [win.innerWidth, win.innerHeight] }
}
