// What the end screen shows, and the one line of JSON the person can copy.

import { INPUT_RULES, PARTS, median, ownPace, replayRound } from '../core/index.js'

const count = (kites, test) => kites.filter(test).length

export function summarize(round) {
  const { kites, earned } = replayRound(round)
  const flown = kites.filter((k) => k.ended === 'flown')
  const own = round.spec.kind === 'own'
  const oneButton = round.control === 'one'
  return {
    control: round.control, spec: round.spec, size: round.size, endedBy: round.endedBy,
    kites: kites.length,
    flown: flown.length,
    unscored: count(kites, (k) => !k.scored),
    succeeded: own ? null : count(kites, (k) => k.success === true),
    earned,
    own: own ? ownPace(kites) : null,
    // Only a 0.3 s floor stood between these and a kite that counts.
    shortStillOnly: count(kites, (k) => k.failed.length > 0 && k.failed.every((f) => f === 'pauseShort' || f === 'restShort')),
    // A one-button log cannot say what two pads would have made of it.
    pausesLost: Object.fromEntries(INPUT_RULES.map((rule) =>
      [rule, oneButton && rule === 'twoPads' ? null : count(replayRound(round, rule).kites, (k) => k.flags.pauseLost)])),
    split: count(kites, (k) => k.flags.splitBreath || k.flags.reversed),
    unsure: count(kites, (k) => k.flags.turnUnsure),
    noBegin: count(kites, (k) => k.flags.noBegin),
    cancelled: count(kites, (k) => k.flags.cancelled),
    medians: Object.fromEntries(PARTS.map((p) => [p, median(flown.map((k) => k[p]))])),
  }
}

// A log as one string: ms since the round's first event, then what happened.
//   b begin · i o p press in, out, the one button · I O P let go · * the phone took it
//   x:why a kite let go · s:size a size change
const LETTER = { in: 'i', out: 'o', one: 'p' }
const PAD = { i: 'in', o: 'out', p: 'one' }

export function encodeLog(log) {
  const t0 = log[0]?.t ?? 0
  return log.map((e) => {
    const what = e.type === 'begin' ? 'b' : e.type === 'close' ? `x:${e.why}` : e.type === 'size' ? `s:${e.size}`
      : e.type === 'press' ? LETTER[e.pad] : LETTER[e.pad].toUpperCase()
    return `${e.t - t0}${what}${e.cancelled ? '*' : ''}`
  }).join(' ')
}
export function decodeLog(text) {
  return text.split(' ').filter(Boolean).map((word) => {
    const [, t, what, more] = /^(\d+)([a-zA-Z])(.*)$/.exec(word)
    const at = { t: Number(t) }
    if (what === 'b') return { ...at, type: 'begin' }
    if (what === 'x') return { ...at, type: 'close', why: more.slice(1) }
    if (what === 's') return { ...at, type: 'size', size: more.slice(1) }
    const pad = PAD[what.toLowerCase()]
    return { ...at, type: what === what.toLowerCase() ? 'press' : 'release', pad, ...(more === '*' && { cancelled: true }) }
  })
}

// No name, no identifier, and no time of day: logs count from their own start.
export function toCopy(run, device) {
  return JSON.stringify({
    test: 'breath-controls', v: 1, rules: run.rules, day: run.day, order: run.order, quick: run.quick,
    ...device, size: run.size, c0: run.c0, answers: run.answers,
    rounds: run.rounds.map((r) => ({
      control: r.control, ...r.spec, size: r.size, end: r.endedBy, by: r.by,
      ...(r.spec.kind === 'own' && { pace: summarize(r).own }),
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
