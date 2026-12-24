// "play it for me": the synthetic breather flies a round on a virtual clock, its calls
// are written down, and the page plays them back in real time. Also the rounds of
// different shapes the page offers, and made-up past rounds for the home views.

import { createRound, planOf } from '../core/index.js'
import { createBreather } from '../core/breather.js'
import { partsOf } from './flight.js'

const SIZE = 'medium'
const six = ['even', 'longTail', 'rightWing', 'tallTop', 'leftWing', 'square'].map((row) => planOf(row, SIZE))

export const SHAPES = [
  { id: 'own', label: 'your own breath', spec: { kind: 'own' } },
  { id: 'even', label: 'even kite', spec: { kind: 'plan', row: 'even' } },
  { id: 'longTail', label: 'long tail', spec: { kind: 'plan', row: 'longTail' } },
  { id: 'rightWing', label: 'right wing (a wide pause)', spec: { kind: 'plan', row: 'rightWing' } },
  { id: 'square', label: 'square sail', spec: { kind: 'plan', row: 'square' } },
  { id: 'mixed', label: 'a mixed wind: six shapes', spec: { kind: 'own' }, own: six },
  { id: 'loose', label: 'even kite, kept loosely', spec: { kind: 'plan', row: 'even' }, traits: { spread: 0.28, spreadStill: 500 } },
  { id: 'cut', label: 'a round with kites let go early', spec: { kind: 'own' }, traits: { stop: 0.4 } },
]
export const shapeOf = (id) => SHAPES.find((s) => s.id === id) ?? SHAPES[0]
export const planFor = (shape) => shape.plan ?? (shape.spec.kind === 'plan' ? planOf(shape.spec.row, SIZE) : null)

// One round by the breather. -> { calls: [{ t, fn, args }], kites: [parts], result }
export function flyOnce(shape, seed, { wait = [2200, 4200] } = {}) {
  const round = createRound({ spec: shape.spec, size: SIZE, control: 'two' })
  const breather = createBreather(seed, { wait, ...shape.traits })
  const calls = []
  let n = 0
  const own = (i) => { if (shape.own) breather.traits.own = shape.own[i % shape.own.length] }
  // Every call ends with its time.
  const keep = (fn) => (...args) => { calls.push({ t: args.at(-1), fn, args }); return round[fn](...args) }
  const proxy = {
    spec: shape.own ? { kind: 'own' } : round.spec, control: round.control,   // told what to breathe, it breathes that
    get over() { return round.over },
    get kiteOpen() { return round.kiteOpen },
    advance: (t) => round.advance(t),
    view: (t) => round.view(t),
    begin: (t) => { keep('begin')(t); own(++n) },      // the breath after this one
    press: keep('press'), release: keep('release'), letGo: keep('letGo'), setSize: keep('setSize'), end: keep('end'),
  }
  own(0)
  breather.fly(proxy, 0)
  const result = round.result()
  return { calls, kites: result.kites.map(partsOf), result }
}

// A round the page can run: by real presses on the real clock, or played back.
export function createRun({ shape, auto, speed = 1, seed = 7 }) {
  const round = createRound({ spec: shape.spec, size: SIZE, control: 'two' })
  const calls = auto ? flyOnce(shape, seed).calls : []
  let i = 0, from = null
  return {
    round, auto,
    time(nowMs) {
      if (!auto) return nowMs
      if (from === null) from = nowMs
      return (nowMs - from) * speed
    },
    pump(t) {
      for (; i < calls.length && calls[i].t <= t; i++) round[calls[i].fn](...calls[i].args)
      round.advance(t)
    },
  }
}

// n past rounds, oldest first, as { kites: [parts] }. Made up; for the home views only.
export function pastRounds(n, seed = 11) {
  const order = ['own', 'even', 'longTail', 'own', 'rightWing', 'loose', 'mixed', 'square', 'tallTop']
  const extra = { tallTop: { id: 'tallTop', spec: { kind: 'plan', row: 'tallTop' } } }
  return Array.from({ length: n }, (_, i) => {
    const id = order[(i * 5 + seed) % order.length]
    return { id: i, kites: flyOnce(extra[id] ?? shapeOf(id), seed * 97 + i, { wait: [600, 900] }).kites }
  })
}
