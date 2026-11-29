// The rating screen's rules (Part B): no default value, Confirm disabled until a value is placed, no key accepts it,
// and what is recorded. RatingScale (BcatThreshold.jsx) draws only from this state.
// Run: node --test src/games/BcatThreshold/rating.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRatingState, lineValue } from './rating.js'
import { makeConfig } from './config.js'

const LINE = makeConfig({ partB: true }).part_b.rating
const POINTS = makeConfig({ partB: { rating: { scale: 'points' } } }).part_b.rating

test('no default: the scale starts empty, Confirm is disabled and refuses, no key accepts it', () => {
  for (const r of [LINE, POINTS]) {
    const st = createRatingState(r)
    st.shown(1000)
    assert.equal(st.value, null, 'no starting value (so no marker is drawn)')
    assert.equal(st.canConfirm, false, 'Confirm is disabled')
    assert.equal(st.confirm(1500), null, 'Confirm before a placement does nothing')
    assert.equal(st.keyAccepts(), false, 'no key accepts the scale')
    assert.equal(st.confirmed, false)
    assert.equal(st.canConfirm, false, 'still disabled after the refused confirm')
  }
})

test('line: a click places the marker, a drag moves it, Confirm records value, first value, adjustments and times', () => {
  const st = createRatingState(LINE)
  st.shown(1000)
  assert.equal(st.press(lineValue(0.25, 100), 1800), true)
  assert.equal(st.value, 25)
  assert.equal(st.canConfirm, true)
  assert.equal(st.move(lineValue(0.4, 100), 1850), true)
  assert.equal(st.release(1900), true)
  assert.equal(st.value, 40, 'the drag moved it')
  assert.equal(st.move(lineValue(0.9, 100), 1950), false, 'no drag without a press')
  st.press(lineValue(0.71234, 100), 2400)
  st.release(2450)
  const r = st.confirm(3000)
  assert.deepStrictEqual([r.value, r.first_value, r.n_adjustments, r.first_place_ms, r.confirm_ms, r.onset_ts], [71.2, 25, 1, 800, 2000, 1000])
  assert.deepStrictEqual(r.events.map(e => [e.type, e.t, e.value]), [['place', 800, 25], ['release', 900, 40], ['place', 1400, 71.2], ['release', 1450, 71.2], ['confirm', 2000, 71.2]])
  assert.equal(st.canConfirm, false, 'confirmed once')
  assert.equal(st.confirm(3100), null)
  assert.equal(st.press(10, 3200), false, 'nothing changes after Confirm')
})

test('line values: 0 to line_max in 0.1 steps, clamped at the ends', () => {
  assert.equal(lineValue(-0.2, 100), 0)
  assert.equal(lineValue(1.7, 100), 100)
  assert.equal(lineValue(0.5004, 100), 50)
  assert.equal(lineValue(0.33333, 100), 33.3)
  assert.equal(lineValue(NaN, 100), null)
  const st = createRatingState(LINE)
  assert.equal(st.press(null, 1), false, 'not a value')
  assert.equal(st.press(101, 1), false, 'outside the line')
})

test('points: a click picks one of 1 to n_points; another click is an adjustment', () => {
  const st = createRatingState(POINTS)
  st.shown(0)
  assert.equal(st.press(0, 10), false)
  assert.equal(st.press(7, 10), false)
  assert.equal(st.press(2.5, 10), false)
  assert.equal(st.value, null)
  assert.equal(st.press(5, 600), true)
  assert.equal(st.release(650), false, 'points have no drag')
  assert.equal(st.press(3, 900), true)
  const r = st.confirm(1200)
  assert.deepStrictEqual([r.value, r.first_value, r.n_adjustments, r.first_place_ms, r.confirm_ms], [3, 5, 1, 600, 1200])
})

test('the component draws from the state only: a marker only for a value, Confirm disabled without one, pointer clicks only', () => {
  // RatingScale is JSX (not importable in node); these are the lines the rules rest on
  const src = readFileSync(new URL('./BcatThreshold.jsx', import.meta.url), 'utf8')
  const comp = src.slice(src.indexOf('function RatingScale('), src.indexOf('function Page('))
  assert.match(comp, /\{v !== null && <div className="bt-rating-marker"/, 'the marker is drawn only for a placed value')
  assert.match(comp, /disabled=\{!st\.canConfirm\}/, 'Confirm is disabled until a value is placed')
  assert.match(comp, /if \(e\.detail < 1\) return/, 'a keyboard "click" on Confirm (detail 0) does nothing')
  assert.match(comp, /aria-checked=\{v === p\}/, 'no point is checked before one is clicked')
  assert.doesNotMatch(comp, /onKey/, 'no key handler on the rating screen')
  assert.doesNotMatch(comp, /defaultValue|value=\{/, 'no input with a default value')
})
