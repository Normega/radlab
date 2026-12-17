import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { tookPriorStudy } from './priorStudy.ts'

const db = (result, calls = []) => ({ calls, rpc: async (fn, args) => { calls.push([fn, args]); return result } })
const quiet = async f => { const e = console.error; console.error = () => {}; try { return await f() } finally { console.error = e } }

test('a study that excludes none never asks', async () => {
  for (const none of [null, undefined, []]) {
    const d = db({ data: true, error: null })
    assert.equal(await tookPriorStudy(d, none, 's4', 'id'), 'no')
    assert.equal(d.calls.length, 0)
  }
})

test('yes and no come from the database', async () => {
  const d = db({ data: true, error: null })
  assert.equal(await tookPriorStudy(d, ['s3'], 's4', 'id'), 'yes')
  assert.deepEqual(d.calls, [['took_excluded_study', { p_study_id: 's4', p_external_id: 'id' }]])
  assert.equal(await tookPriorStudy(db({ data: false, error: null }), ['s3'], 's4', 'id'), 'no')
})

test('an error or an odd answer is unknown, never no', async () => quiet(async () => {
  assert.equal(await tookPriorStudy(db({ data: null, error: { code: '57014' } }), ['s3'], 's4', 'id'), 'unknown')
  assert.equal(await tookPriorStudy(db({ data: null, error: null }), ['s3'], 's4', 'id'), 'unknown')
}))

test('auto-enroll asks for new joiners only, before an account is made, and refuses on unknown', () => {
  const src = readFileSync(new URL('../auto-enroll/index.ts', import.meta.url), 'utf8')
  const ask = src.indexOf('await tookPriorStudy(')
  assert.ok(src.indexOf('if (existing?.profile_id)') < ask && ask < src.indexOf('await accountForJoin('))
  assert.ok(src.indexOf("kind: 'lookup'") < ask, 'after the lookup rate limit')
  assert.match(src, /prior === 'unknown'\) return json\(/)
  assert.match(src, /prior === 'yes'\) \{[\s\S]{0,200}return json\(/)
  assert.match(src, /'id, active,[^']*excludes_study_ids'/)
})
