import test from 'node:test'
import assert from 'node:assert/strict'
import { readReentryKeys, addReentryKey } from './reentryKeys.js'
import { joinRequest, joinParams, joinOutcome } from './joinParams.js'

const box = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } }

test('keys are kept per study, newest first, five at most, without repeats', () => {
  const s = box()
  for (const k of ['a', 'b', 'c', 'd', 'e', 'f', 'e']) addReentryKey('one', k, s)
  assert.deepEqual(readReentryKeys('one', s), ['e', 'f', 'd', 'c', 'b'])
  assert.deepEqual(readReentryKeys('two', s), [])
})

test('blocked or damaged storage reads as no keys and never throws', () => {
  const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.deepEqual(readReentryKeys('one', blocked), [])
  addReentryKey('one', 'a', blocked)
  assert.deepEqual(readReentryKeys('one', { getItem: () => '{oops' }), [])
  assert.deepEqual(readReentryKeys('one'), [])   // no window here: same answer
})

test('the join request carries the keys only when there are some', () => {
  const p = joinParams({ search: '?study_id=s&id=1' })
  assert.deepEqual(joinRequest(p, ['k']).reentry_keys, ['k'])
  assert.equal('reentry_keys' in joinRequest(p), false)
})

test('an emailed link is its own view, not an error', () => {
  assert.deepEqual(joinOutcome(false, { code: 'link_emailed', email_hint: 'n•••@x.ca', error: 'older page' }),
    { kind: 'emailed', hint: 'n•••@x.ca' })
})
