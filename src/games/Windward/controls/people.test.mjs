// Floors under what bench.mjs prints, so a change that makes a control worse is seen.
// The people are made up. These say what a control does with a breath, not what people do.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bench } from './bench.mjs'

const parts = (r) => Object.values(r.near)
const FLOORS = { begin: [0.9, 0.15], flow: [0.9, 0.08], touches: [0.9, 0.12], thumb: [0.7, 0.03] }

for (const [id, [near, gone]] of Object.entries(FLOORS)) {
  test(`${id}: natural pauses of 100 to 400 ms`, () => {
    const r = bench(id, 40)
    assert.ok(Math.min(...parts(r)) >= near, JSON.stringify(r))
    assert.ok(r.lost + r.split <= gone, JSON.stringify(r))
  })
}
test('begin pressed before the breath is out measures a rest that was not one', () => {
  assert.ok(bench('begin', 40, { beginAt: [0, 2000] }).near.rest < 0.3)
})
test('why four taps were dropped: more lost breaths, and kites that are no breath at all', () => {
  const [taps, flow] = [bench('taps', 80), bench('flow', 80)]
  assert.ok(taps.lost > 1.5 * flow.lost && taps.extra > 3 * flow.extra, JSON.stringify([taps, flow]))
})
test('belly: counts breaths, but cannot measure a natural pause', () => {
  const r = bench('belly', 25)
  assert.ok(r.lost + r.split < 0.05 && r.near.pause < 0.5, JSON.stringify(r))
})
