// ── BCAT threshold: the rating screen's state (Part B) ─────────────────────
//
// Pure and node-testable (rating.test.mjs). What RatingScale (BcatThreshold.jsx) draws comes from here, and only from
// here, so the rules below are what the tests check:
//   - no default value and no starting marker: `value` is null until the participant places one, and the scale draws
//     a marker only for a non-null value;
//   - Confirm is disabled until a value is placed (canConfirm), and confirm() refuses before that;
//   - no key accepts the scale or places a value: keyAccepts() is always false (the step ignores keys on this screen,
//     and Confirm takes a pointer click only, as the Continue buttons do: pageInput.js);
//   - line: 0 to line_max, a click places the marker, a drag moves it while the pointer is down; points: 1 to
//     n_points, a click picks one.
// Recorded (records.js): the value, the first value placed (at the first press), the number of adjustments (presses
// after the first one), times from the screen's onset to the first placement and to Confirm, and every press,
// drag end and the confirm as events, on the onset's clock.

/** A line value from the pointer's position along the line (0 = left end, 1 = right end): 0 .. line_max, to 0.1. */
export function lineValue(fraction, lineMax) {
  const f = Math.min(1, Math.max(0, Number(fraction)))
  if (!Number.isFinite(f)) return null
  return Math.round(f * lineMax * 10) / 10
}

/**
 * @param {{ scale: 'line'|'points', line_max: number, n_points: number }} rating   cfg.part_b.rating
 */
export function createRatingState(rating) {
  const isLine = rating.scale === 'line'
  let value = null, firstValue = null, firstT = null, presses = 0, down = false, onset = null, done = null
  const events = []
  const rel = t => (onset === null ? null : t - onset)
  const valid = v => (isLine ? typeof v === 'number' && v >= 0 && v <= rating.line_max
    : Number.isInteger(v) && v >= 1 && v <= rating.n_points)
  const api = {
    get value() { return value },
    get canConfirm() { return value !== null && done === null },
    get confirmed() { return done !== null },
    /** The screen is on (the frame it was painted in). Times count from here. */
    shown(t) { if (onset === null) onset = t },
    get onset() { return onset },
    /** A press on the scale places the value (line: where it was pressed; points: that point). */
    press(v, t) {
      if (done !== null || !valid(v)) return false
      presses += 1
      if (firstValue === null) { firstValue = v; firstT = t }
      value = v
      down = isLine
      events.push({ type: 'place', t: rel(t), value: v })
      return true
    },
    /** Line only: the pointer moves while pressed (a drag). */
    move(v, t) {
      if (!down || done !== null || !valid(v)) return false
      value = v
      return t !== undefined
    },
    /** The press ends (line: where the drag ended). */
    release(t) {
      if (!down) return false
      down = false
      events.push({ type: 'release', t: rel(t), value })
      return true
    },
    /** No key ever accepts the scale or sets a value. */
    keyAccepts() { return false },
    /** Confirm: the result, or null when no value has been placed (Confirm is disabled then). */
    confirm(t) {
      if (value === null || done !== null) return null
      if (down) api.release(t)
      events.push({ type: 'confirm', t: rel(t), value })
      done = {
        value, first_value: firstValue, n_adjustments: presses - 1,
        onset_ts: onset, first_place_ms: rel(firstT), confirm_ms: rel(t), events: events.slice(),
      }
      return done
    },
  }
  return api
}
