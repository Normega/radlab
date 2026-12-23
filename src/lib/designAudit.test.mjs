// The design check reads spacing however it is written (2026-12-23).
// Run: node src/lib/designAudit.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spacings } from '../../scripts/design-audit-spacing.mjs'

const js = (v) => spacings(v, false)
const css = (v) => spacings(v, true)

test('lengths with units, in either kind of file', () => {
  assert.deepEqual(js(" '8px 24px'"), [8, 24])
  assert.deepEqual(css(' 0.75rem 1rem'), [12, 16])
  assert.deepEqual(js(" '-6px 0 0'"), [6])
})

test('bare numbers in a style object are pixels', () => {
  assert.deepEqual(js(' 10'), [10])
  assert.deepEqual(js(' -4 '), [4])
  assert.deepEqual(js(' narrow ? 6 : 16'), [6, 16])
  assert.deepEqual(js(' i === 3 ? 10 : 0'), [10, 0], 'the test of a ternary is not a length')
  assert.deepEqual(js(" open ? '10px 0' : 0"), [10, 0])
})

test('what is not a length is not counted', () => {
  assert.deepEqual(js(" 'var(--sp-16)'"), [])
  assert.deepEqual(js(" '0 auto'"), [])
  assert.deepEqual(js(' SIZES[2]'), [])
  assert.deepEqual(js(' gap * 2'), [])
  assert.deepEqual(js(' S.pad2'), [])
  assert.deepEqual(js(" '5%'"), [])
  assert.deepEqual(css(' 0 auto'), [])
})

test('the baseline is per file, and the check uses it', () => {
  const src = readFileSync(new URL('../../scripts/design-audit.mjs', import.meta.url), 'utf8')
  assert.match(src, /was\[rel\]\?\.\[cat\] \?\? 0/, 'an unknown file is allowed nothing')
  const base = JSON.parse(readFileSync(new URL('../../design-audit/baseline.json', import.meta.url), 'utf8'))
  assert.ok(Object.keys(base.files).length > 100)
})
