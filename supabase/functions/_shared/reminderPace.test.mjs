import test from 'node:test'
import assert from 'node:assert/strict'
import { reminderDecision } from './reminderPace.ts'

const day = n => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10)

// Walk 90 days of silence after a check-in on day 0 and return the days emailed.
function walk(cadence, extra = {}) {
  let lastSent = null
  const sent = [], lasts = []
  for (let n = 1; n <= 90; n++) {
    const d = reminderDecision({
      prompt_cadence: cadence, last_checkin_on: day(0), last_reminder_sent_on: lastSent,
      created_on: day(-40), ...extra,
    }, day(n))
    if (d.send) { sent.push(n); lastSent = day(n); if (d.last) lasts.push(n) }
  }
  return { sent, lasts }
}

test('daily slows to weekly after a week, then stops after 30 days', () => {
  assert.deepEqual(walk('daily').sent, [1, 2, 3, 4, 5, 6, 7, 14, 21, 28])
})

test('weekly stays weekly instead of turning daily once overdue', () => {
  assert.deepEqual(walk('weekly').sent, [7, 14, 21, 28])
})

test('every other week and every other day keep their own gap', () => {
  assert.deepEqual(walk('every_other_week').sent, [14, 28])
  assert.deepEqual(walk('every_other_day').sent, [2, 4, 6, 13, 20, 27])
})

test('exactly one email says it is the last, and it is the last', () => {
  for (const c of ['daily', 'every_other_day', 'weekly', 'every_other_week']) {
    const { sent, lasts } = walk(c)
    assert.deepEqual(lasts, [sent.at(-1)], c)
  }
})

test('a check-in, or choosing reminders again, starts them over', () => {
  const quiet = { prompt_cadence: 'daily', last_checkin_on: day(0), last_reminder_sent_on: day(28), created_on: day(-40) }
  assert.equal(reminderDecision(quiet, day(60)).send, false)
  assert.equal(reminderDecision({ ...quiet, last_checkin_on: day(59) }, day(60)).send, true)
  assert.equal(reminderDecision({ ...quiet, reminder_set_on: day(60) }, day(60)).send, true)
})

test('someone who never checked in is counted from the day they joined', () => {
  const never = { prompt_cadence: 'daily', last_checkin_on: null, last_reminder_sent_on: null, created_on: day(0) }
  assert.equal(reminderDecision(never, day(3)).send, true)
  assert.equal(reminderDecision(never, day(31)).send, false)
})

test('never sends twice in a day, or on an unknown cadence', () => {
  const base = { prompt_cadence: 'daily', last_checkin_on: day(0), last_reminder_sent_on: day(2), created_on: day(-1) }
  assert.equal(reminderDecision(base, day(2)).send, false)
  assert.equal(reminderDecision({ ...base, prompt_cadence: 'never' }, day(5)).send, false)
})
