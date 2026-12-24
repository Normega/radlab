import test from 'node:test'
import assert from 'node:assert/strict'
import { comparison, oneTrueThing, zoneOf } from './lookBack.js'

const today = '2026-12-24'
const r = (composite_label, local_date = '2026-12-21', o = {}) => ({ composite_label, local_date, pos_rating: 6, neg_rating: 2, ...o })
const many = (label, n, o) => Array.from({ length: n }, () => r(label, '2026-12-20', o))

test('last time, the guess, and now, in that order', () => {
  const c = comparison([r('Calm', '2026-12-21', { guess_next_label: 'Good', guess_next_zone: 1 })], 'Tense', today)
  assert.deepEqual(c.map(x => [x.kind, x.when, x.mood]),
    [['last', 'Monday', 'Calm'], ['guess', 'Your guess', 'Good'], ['now', 'Today', 'Tense']])
})

test('an earlier check-in the same day reads "Earlier today" and "Now"', () => {
  assert.deepEqual(comparison([r('neutral', today)], 'Calm', today).map(x => x.when + ' ' + x.mood),
    ['Earlier today Neutral', 'Now Calm'])
})

test('no guess made means no guess shown', () => {
  assert.equal(comparison([r('Calm')], 'Calm', today).length, 2)
  assert.deepEqual(comparison([], 'Calm', today), [])
})

test('"first check-in" is only said when the history was read and is empty', () => {
  assert.match(oneTrueThing([], 'Calm'), /first check-in/)
  assert.equal(oneTrueThing(null, 'Calm'), null)
})

test('hard feelings are never counted up', () => {
  for (const l of ['Tense', 'Bad', 'Sad']) {
    assert.equal(oneTrueThing(many(l, 9), l), null)          // most frequent
    assert.doesNotMatch(oneTrueThing(many('Good', 9), l) ?? '', new RegExp(l))  // first time
  }
})

test('counts are exact, and a tie names nothing', () => {
  assert.equal(oneTrueThing([...many('Good', 5), r('Sad')], 'Good'),
    'You’ve landed on Good more than anywhere else: 6 of your 7 check-ins.')
  assert.equal(oneTrueThing([...many('Good', 3), ...many('Calm', 3), r('Sad')], 'Sad'), null)
  assert.equal(oneTrueThing(many('Good', 4), 'Good'), null)  // too few to say
})

test('a guess is compared with the check-in after it', () => {
  // newest first: every row guessed Calm; what followed was Good once, then Calm, Calm, Calm, Calm, Calm
  const rows = many('Calm', 6, { guess_next_label: 'Calm' })
  const seen = new Set()
  for (let extra = 0; extra < 4; extra++) seen.add(oneTrueThing([...rows, ...many('Good', extra)], 'Good'))
  assert.ok([...seen].some(s => s === 'You’ve guessed 6 times. 5 landed on the same feeling.'), [...seen].join('\n'))
})

test('the ring of an earlier check-in comes back from its ratings', () => {
  assert.equal(zoneOf({ pos_rating: 7, neg_rating: 1 }), 2)
  assert.equal(zoneOf({ pos_rating: 6, neg_rating: 2 }), 1)
  assert.equal(zoneOf({ pos_rating: 4, neg_rating: 4 }), 0)
  assert.equal(zoneOf({ pos_rating: null, neg_rating: 4 }), null)
})
