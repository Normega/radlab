// Run: node --experimental-strip-types supabase/functions/_shared/clientIp.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { clientIp } from './clientIp.ts'

const req = (h) => ({ headers: new Headers(h) })

test('a caller-supplied x-forwarded-for never wins', () => {
  assert.equal(clientIp(req({ 'x-forwarded-for': '1.1.1.1, 9.9.9.9', 'cf-connecting-ip': '9.9.9.9' })), '9.9.9.9')
  assert.equal(clientIp(req({ 'x-forwarded-for': '1.1.1.1, 9.9.9.9', 'x-real-ip': '9.9.9.9' })), '9.9.9.9')
  assert.equal(clientIp(req({ 'x-forwarded-for': '1.1.1.1, 9.9.9.9' })), '9.9.9.9')
  assert.equal(clientIp(req({})), null)
})

test('every rate-limited function uses it', () => {
  for (const f of ['auto-enroll', 'open-join', 'study-signup']) {
    const src = readFileSync(new URL(`../${f}/index.ts`, import.meta.url), 'utf8')
    assert.match(src, /from '\.\.\/_shared\/clientIp\.ts'/, f)
    assert.doesNotMatch(src, /x-forwarded-for/, `${f} reads the header itself`)
  }
})
