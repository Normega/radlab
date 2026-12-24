// Every control through the kinds of round the game has.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRound, replayRound } from '../core/index.js'
import { createFlow } from './flow.js'
import { createTouches } from './marks.js'
import { createThumb } from './thumb.js'
import { createBelly } from './belly.js'

const PLAN = { rest: 500, in: 3000, pause: 500, out: 3000 }
const four = (k) => [k.rest, k.in, k.pause, k.out]
const base = { spec: null, size: 'small' }

// How each control says "in starts, in ends, out starts, out ends" and time in between.
// moving(x) is where the breath is, 0 to 1, for the two that follow movement.
const HANDS = {
  begin: (round) => ({ round, ...plain(round), begins: true }),
  flow: (raw) => { const round = createFlow(raw); return { round, ...plain(round) } },
  touches: (raw) => {
    const round = createFlow(raw, { lazyIn: true })
    const to = createTouches(round)
    return { round, inAt: (t) => to.up('bottom', t), inEnd: (t) => to.down('top', t), outAt: (t) => to.up('top', t), end: (t) => to.down('bottom', t) }
  },
  thumb: (raw) => {
    const round = createThumb(raw)
    round.thumb.down(0, 300)
    return { round, ...none, moving: (t, x) => round.thumb.move(t, 300 - Math.round(200 * x)) }
  },
  belly: (raw) => { const round = createBelly(raw); return { round, ...none, moving: (t, x) => round.belly.feel(t, x) } },
}
const nothing = () => {}
const none = { inAt: nothing, inEnd: nothing, outAt: nothing, end: nothing }
const plain = (r) => ({ inAt: (t) => r.press('in', t), inEnd: (t) => r.release('in', t), outAt: (t) => r.press('out', t), end: (t) => r.release('out', t) })

// Breathes on and on to the round's plan, telling each kite's call `callAfter` ms late.
function fly(id, spec, { callAfter = 700, most = 200000 } = {}) {
  const h = HANDS[id](createRound({ ...base, spec }))
  const { round } = h
  const seen = new Set()
  let t = 0
  let from = 0
  let part = 0
  let plan = PLAN
  let callAt = null
  const names = ['rest', 'in', 'pause', 'out']
  const say = [h.end, h.inAt, h.inEnd, h.outAt]
  for (; t < most && !round.over; t += 10) {
    if (t - from >= plan[names[part]]) {
      from = t
      part = (part + 1) % 4
      say[part](t)
      if (part === 0) {
        if (h.begins && round.view(t).beginIs) round.begin(t)
        const v = round.view(t)
        plan = v.plan ?? PLAN
        // the engine's plan is the kite just ending while it is still open
        if (!h.begins && v.phase === 'done' && spec.plans) plan = spec.plans[Math.min(5, v.slot + 1)]
      }
    }
    const through = Math.min(1, (t - from) / plan[names[part]])
    h.moving?.(t, [0, through, 1, 1 - through][part])
    round.advance(t)
    const v = round.view(t)
    seen.add(v.state)
    if (v.state === 'call') {
      callAt ??= t + callAfter
      if (t >= callAt) { round.call(4, t); callAt = null }
    }
  }
  return { result: round.result(), round, seen, t }
}

const within = (id) => ({ thumb: 80, belly: 900 }[id] ?? 20)
for (const id of Object.keys(HANDS)) {
  test(`${id}: an own round, a plan and a hidden round, six kites each`, () => {
    for (const spec of [{ kind: 'own' }, { kind: 'plan', row: 'even' }, { kind: 'hidden', row: 'even' }]) {
      const { result, round, seen } = fly(id, spec)
      assert.equal(round.over, true, `${id} ${spec.kind}`)
      assert.equal(result.kites.length, 6)
      result.kites.forEach((k) => {
        assert.equal(k.ended, 'flown')
        Object.values(PLAN).forEach((ms, n) => assert.ok(Math.abs(four(k)[n] - ms) <= within(id), `${id} ${spec.kind} ${four(k)}`))
      })
      assert.equal(seen.has('call'), spec.kind === 'hidden')
      if (spec.kind === 'hidden') assert.ok(result.kites.every((k) => k.call === 4))
      assert.deepEqual(replayRound(result).kites, result.kites)
    }
  })
}

test('in a call a control waits: a breath then is not a kite, and the next out-breath joins', () => {
  const flow = createFlow(createRound({ ...base, spec: { kind: 'hidden', row: 'even' } }))
  const go = (list) => list.forEach(([t, what, pad]) => { flow.advance(t); flow[what](pad, t) })
  go([[1000, 'press', 'out'], [3000, 'release', 'out'], [3500, 'press', 'in']])
  flow.advance(3700)
  assert.equal(flow.view(3700).show.kite, false)
  go([[6500, 'release', 'in'], [7000, 'press', 'out'], [10000, 'release', 'out'], [10200, 'press', 'in']])
  assert.deepEqual([flow.view(10250).state, flow.view(10250).cue, flow.mode], ['call', null, 'away'])
  go([[12000, 'release', 'in'], [12200, 'press', 'out'], [14000, 'release', 'out']])
  assert.equal(flow.mode, 'away')
  flow.call(5, 14500)
  assert.deepEqual([flow.view(14500).state, flow.view(14500).used], ['wait', 1])
  go([[15000, 'press', 'out'], [17000, 'release', 'out'], [17500, 'press', 'in']])
  flow.advance(17900)
  assert.deepEqual([flow.view(17900).state, flow.view(17900).phase], ['kite', 'in'])
})

test('a plan for every kite: the bead is the next kite’s from the moment the last one ends', () => {
  const plans = [PLAN, { rest: 2000, in: 3000, pause: 500, out: 3000 }, PLAN, PLAN, PLAN, PLAN]
  const flow = createFlow(createRound({ ...base, spec: { kind: 'wind', plans } }))
  for (const [t, what, pad] of [[1000, 'press', 'out'], [3000, 'release', 'out'], [3500, 'press', 'in'], [6500, 'release', 'in'], [7000, 'press', 'out'], [10000, 'release', 'out']]) { flow.advance(t); flow[what](pad, t) }
  assert.equal(flow.view(10200).bead.through, 0.1)
  flow.advance(11000)
  assert.deepEqual([flow.view(11000).bead.part, flow.view(11000).bead.through], ['rest', 0.5])
})
