import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { computeRating, getCompositeLabel } from '../games/StillWater/constants.js'
import { DEFAULT_SUPPORT_RESOURCES } from '../lib/supportResources.js'
import { shouldOfferSupport, isVeryLow, SUPPORT_LINES } from './support.js'

const low = d => ({ local_date: d, pos_rating: 2, neg_rating: 6 })
const ok  = d => ({ local_date: d, pos_rating: 5, neg_rating: 3 })
const LOW = { pos_rating: 1, neg_rating: 7 }

test('offered at the third very low check-in in a row, and not before', () => {
  assert.equal(shouldOfferSupport([], LOW, '2027-01-10'), false)
  assert.equal(shouldOfferSupport([low('2027-01-09')], LOW, '2027-01-10'), false)
  assert.equal(shouldOfferSupport([low('2027-01-09'), low('2027-01-08')], LOW, '2027-01-10'), true)
})

test('a better check-in ends the run, and a better one today gets no offer', () => {
  assert.equal(shouldOfferSupport([low('2027-01-09'), ok('2027-01-08'), low('2027-01-07')], LOW, '2027-01-10'), false)
  assert.equal(shouldOfferSupport([low('2027-01-09'), low('2027-01-08'), low('2027-01-07')], { pos_rating: 5, neg_rating: 3 }, '2027-01-10'), false)
})

test('three lows spread over months are not one challenging time', () => {
  assert.equal(shouldOfferSupport([low('2027-02-20'), low('2027-01-08')], LOW, '2027-03-10'), false)
})

test('while it stays low, offered again after a week and not sooner', () => {
  const run = ['2027-01-12', '2027-01-11', '2027-01-10', '2027-01-09', '2027-01-08'].map(low)  // offered on the 10th
  assert.equal(shouldOfferSupport(run, LOW, '2027-01-13'), false)
  assert.equal(shouldOfferSupport(run, LOW, '2027-01-17'), true)
})

test('low check-ins from before this existed do not use up the offer', () => {
  assert.equal(shouldOfferSupport(['2026-12-24', '2026-12-23', '2026-12-22'].map(low), LOW, '2026-12-26'), true)
})

test('no offer when the history could not be read', () => {
  assert.equal(shouldOfferSupport(null, LOW, '2027-01-10'), false)
})

test('very low matches the wheel: unpleasant and at least halfway out', () => {
  for (const [e1, z1] of [[5, 0], [5, 1], [5, 2], [1, 0], [1, 1], [1, 2]])
    for (const [e2, z2] of [[7, 0], [7, 1], [7, 2], [3, 0], [3, 1], [3, 2]]) {
      const a = computeRating(1, e1, z1), b = computeRating(2, e2, z2)
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2
      const isLow = isVeryLow({ pos_rating: a.rating, neg_rating: b.rating })
      assert.equal(isLow, x <= -0.499, `pos ${a.rating} neg ${b.rating}`)
      if (isLow) assert.ok(['Tense', 'Bad', 'Sad'].includes(getCompositeLabel(x, y)))
    }
})

test('support numbers agree with the ones screeners show', () => {
  const digits = s => s.replace(/\D/g, '')
  const shown = SUPPORT_LINES.flatMap(l => l.links.map(k => digits(k.label)))
  for (const name of ['Good2Talk', 'Telus']) {
    const r = DEFAULT_SUPPORT_RESOURCES.find(x => x.name.includes(name))
    assert.ok(shown.includes(digits(r.contact.split('(')[0])), name)
  }
})

test('the answer is never saved', () => {
  const flow = readFileSync(new URL('./CheckinFlow.jsx', import.meta.url), 'utf8')
  const step = flow.slice(flow.indexOf('function SupportStep'), flow.indexOf('// ── MicroIntentionStep'))
  assert.ok(step.length > 200)
  assert.doesNotMatch(step, /supabase|addToCheckin|dbWrite|db\.from/)
})
