import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STATES, reach } from './states.js'
import { derive, nextStep } from '../../../career/index.js'
import { advance, begin, sceneBefore } from '../flow.js'

const start = Date.UTC(2027, 0, 4)
for (const { id } of STATES) {
  test(`the drawer reaches "${id}"`, () => {
    const { facts, now } = reach(id, { start, tz: 'UTC' })
    const state = derive(facts, { now, tz: 'UTC' })
    const step = nextStep(state)
    assert.ok(step.type)
    if (id === 'waiting') assert.ok(state.hut.waiting)
    if (id === 'six') assert.equal(state.day.sixLeft, 0)
    if (id === 'dizzy') assert.ok(state.day.dizzy)
    if (id === 'quickerOff') assert.ok(state.quickerOff.clearable)
    if (id === 'after') assert.equal(state.career, 'level4')
  })
}
test('scenes come before their steps, once', () => {
  const { facts, now } = reach('offer2', { start, tz: 'UTC' })
  const state = derive(facts, { now, tz: 'UTC' })
  const first = advance(state, { mode: 'today' })
  assert.deepEqual([first.step.type, first.step.level, first.pending.type], ['levelClose', 1, 'offer'])
  const seen = { ...state, seen: { ...state.seen, 'close.1': 1 } }
  assert.equal(advance(seen, { mode: 'today', pending: first.pending }).step.type, 'offer')
})
test('a new level opens with its scene', () => {
  const { facts, now } = reach('level2', { start, tz: 'UTC' })
  const state = derive(facts, { now, tz: 'UTC' })
  assert.deepEqual(sceneBefore(state, nextStep(state)), { type: 'levelOpen', level: 2 })
})
test('a waiting question comes before a level 5 round', () => {
  const { facts, now } = reach('waiting', { start, tz: 'UTC' })
  const state = derive(facts, { now, tz: 'UTC' })
  const round = { type: 'round', level: 5, key: '5.even', row: 'even', spec: { kind: 'listen' } }
  assert.equal(begin(state, round).step.type, 'question')
})
