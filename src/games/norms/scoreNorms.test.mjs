import test from 'node:test'
import assert from 'node:assert/strict'
import { SCORE_NORMS, rankIn, normsFor, ranks } from './scoreNorms.js'

const S3 = SCORE_NORMS.sandy_study3_2026

test('every measure has 99 rising cut points', () => {
  for (const [game, measures] of Object.entries(S3)) {
    for (const [name, cuts] of Object.entries(measures)) {
      if (name === 'n') continue
      assert.equal(cuts.length, 99, `${game}.${name}`)
      assert.ok(cuts.every((c, i) => i === 0 || c >= cuts[i - 1]), `${game}.${name} rises`)
    }
  }
})

test('ranks match the Study 3 shares they were built from', () => {
  const a = S3.aptitude_suite
  assert.equal(rankIn(a.unscramble, 10), 71)     // 72% scored below 10 (rounded; ranks count whole per cents)
  assert.equal(rankIn(a.category, 15), 62)
  assert.equal(rankIn(a.wordprobe, 5), 43)
  assert.equal(rankIn(S3.color_max.coverage, 50), 55)
  assert.equal(rankIn(S3.color_max.precision, 80), 36)
})

test('scoring nothing ranks at 0, and no score ranks above 99', () => {
  const n = normsFor('sandy_study3_2026', 'aptitude_suite')
  assert.deepEqual(ranks(n, { unscramble: 0, category: 0, wordprobe: 0 }), { each: { unscramble: 0, category: 0, wordprobe: 0 }, average: 0, overall: 0 })
  assert.equal(ranks(n, { unscramble: 99, category: 99, wordprobe: 99 }).overall, 99)
})

test('the overall rank is the rank of the average, not the average', () => {
  const n = normsFor('sandy_study3_2026', 'aptitude_suite')
  const r = ranks(n, { unscramble: 10, category: 14, wordprobe: 7 })
  assert.equal(r.average, Math.round(100 * (r.each.unscramble + r.each.category + r.each.wordprobe) / 3) / 100)
  assert.equal(r.overall, rankIn(n.overall, r.average))
  assert.ok(r.overall > r.average)
})

test('no key, or an unknown one, means the default curve', () => {
  assert.equal(normsFor(null, 'color_max'), null)
  const warn = console.warn; console.warn = () => {}
  try { assert.equal(normsFor('nope', 'color_max'), null) } finally { console.warn = warn }
})
