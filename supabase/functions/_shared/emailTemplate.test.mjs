// The lapsed tier of renderEmail: which lead-in wins, when the withdrawal
// link appears, and that the progress line rides lapsed sends the way it
// already rode single-miss ones. The precedence chain matters most — a
// reminder resend must never carry the withdrawal offer, because its copy
// nudges about a link that is still live.
//
// Run: node supabase/functions/_shared/emailTemplate.test.mjs
// On Node < 22.18 (type stripping not yet on by default), add the flag:
//   node --experimental-strip-types supabase/functions/_shared/emailTemplate.test.mjs
import assert from 'node:assert'
import { test } from 'node:test'
import { emailName, renderEmail, renderTerminationEmail } from './emailTemplate.ts'

const BASE = {
  first_name: 'Ada',
  study_day: 5,
  link_url: 'https://radlab.zone/s/tok123',
  expires_hours: 8,
  custom_subject: null,
  custom_body: null,
  unsubscribe_url: 'https://radlab.zone/unsubscribe/unsub123',
}

const WITHDRAW_URL = 'https://radlab.zone/withdraw/unsub123'

// ── Study-day rendering ───────────────────────────────────────────────────────
// The default copy reads as progress ("Day 26 of 27"), not as a calendar date.
// The prefix-collision case is the one that actually bites: {{study_day}} is a
// prefix of both other keys, so a naive replace order leaves "_of_total}}" in
// the participant's email.

test('default body renders study day as a position out of the total', () => {
  const { text } = renderEmail({ ...BASE, study_day: 26, study_day_total: 27 })
  assert.match(text, /Study Day 26 of 27 is ready/)
})

test('no total known — copy degrades to a bare day number, never "of null"', () => {
  const { text } = renderEmail({ ...BASE, study_day: 5, study_day_total: null })
  assert.match(text, /Study Day 5 is ready/)
  // Scoped to the sentence — a bare /of / would match "University of Toronto"
  // in the signature block.
  assert.doesNotMatch(text, /Study Day 5 of/)
  assert.doesNotMatch(text, /null|undefined/)
})

test('single-shot row with no day number still reads sensibly', () => {
  const { text } = renderEmail({ ...BASE, study_day: null, study_day_total: null })
  assert.match(text, /Study Day your study is ready/)
  assert.doesNotMatch(text, /null|undefined/)
})

test('all three day placeholders resolve; none leaves a fragment behind', () => {
  const { text } = renderEmail({
    ...BASE,
    study_day: 26,
    study_day_total: 27,
    custom_body: 'day={{study_day}} total={{study_day_total}} both={{study_day_of_total}}',
  })
  assert.match(text, /day=26 total=27 both=26 of 27/)
  assert.doesNotMatch(text, /_total\}\}|_of_total\}\}|\{\{/)
})

test('lapsed send leads with the get-back-on-track copy and carries the withdrawal link', () => {
  const { html, text } = renderEmail({
    ...BASE,
    lapsed: true,
    withdraw_url: WITHDRAW_URL,
    progress: { completed: 3, total: 12, pct: 25 },
  })
  assert.match(text, /missed a few check-ins in a row/)
  assert.match(text, /formally withdraw/)
  assert.match(text, /responded to 3 out of 12 check-ins \(25%\)/)
  assert.ok(text.includes(WITHDRAW_URL), 'plain text carries the withdraw URL')
  assert.ok(html.includes(WITHDRAW_URL), 'html carries the withdraw URL')
  assert.ok(html.includes('you can do that here'), 'html renders the withdraw paragraph')
})

test('single-miss ack is unchanged and never shows a withdrawal link', () => {
  const { html, text } = renderEmail({
    ...BASE,
    after_missed: true,
    progress: { completed: 8, total: 10, pct: 80 },
  })
  assert.match(text, /Missing the occasional session is normal/)
  assert.ok(!text.includes('withdraw/'), 'no withdraw URL in text')
  assert.ok(!html.includes('withdraw/'), 'no withdraw URL in html')
  assert.ok(!html.includes('{{withdraw_html}}'), 'placeholder is cleared, not leaked')
})

// Out of reach (phaseReach.ts): the enforcing rule can't be met, so "nothing
// to make up" and "get back on track" would be false.
const OUT = { min_required: 10, of_total: 12, ends: 'Thursday, October 23' }

test('out of reach replaces the lapsed copy, states the rule and date, keeps the exit', () => {
  const { html, text } = renderEmail({
    ...BASE,
    lapsed: true,
    phase_out_of_reach: OUT,
    withdraw_url: WITHDRAW_URL,
    progress: { completed: 1, total: 12, pct: 8 },
  })
  // Leads with what still earns something, then the rule and the date.
  assert.match(text, /You can still earn participation credit for every session you complete between now and Thursday, October 23/)
  assert.match(text, /needs at least 10 of its 12 completed/)
  assert.match(text, /your participation will end with the block/)
  assert.ok(!/catch up/i.test(text), 'never implies the threshold can still be met')
  assert.ok(!text.includes('get back on track'))
  assert.ok(!text.includes('nothing to make up'))
  // The response-rate line counts check-ins (baseline included); beside a
  // 10-of-12 rule it would read as a contradiction.
  assert.ok(!text.includes('responded to'))
  assert.ok(html.includes(WITHDRAW_URL), 'the withdrawal link the copy points to is there')
})

test('out of reach on a paid study says payment, not credit', () => {
  const { text } = renderEmail({ ...BASE, lapsed: true, phase_out_of_reach: OUT, compensation: 'pay' })
  assert.match(text, /You can still earn payment for every session you complete/)
  assert.ok(!text.includes('participation credit'))
})

test('out of reach before an assess_then_withdraw check promises the check-in, not a goodbye', () => {
  const { text } = renderEmail({ ...BASE, lapsed: true, phase_out_of_reach: { ...OUT, assess_first: true } })
  assert.match(text, /needs at least 10 of its 12 completed/)
  assert.match(text, /we will still send you one more check-in/)
  assert.match(text, /Your participation ends after that check-in/)
  assert.ok(!text.includes('your participation will end with the block'))
})

test('out of reach also replaces the single-miss ack', () => {
  const { text } = renderEmail({ ...BASE, after_missed: true, phase_out_of_reach: OUT, withdraw_url: WITHDRAW_URL })
  assert.match(text, /no longer enough sessions left/)
  assert.ok(!text.includes('Missing the occasional session is normal'))
})

test('a reminder resend is not where the news lands -- reminder copy wins', () => {
  const { text } = renderEmail({ ...BASE, is_reminder: true, phase_out_of_reach: OUT })
  assert.match(text, /Just a friendly reminder/)
  assert.ok(!text.includes('no longer enough sessions left'))
})

test('reminder lead-in wins over lapsed', () => {
  const { text } = renderEmail({
    ...BASE,
    is_reminder: true,
    lapsed: true,
    progress: { completed: 3, total: 12, pct: 25 },
  })
  assert.match(text, /Just a friendly reminder/)
  assert.ok(!text.includes('missed a few check-ins in a row'))
})

test('final notice wins over everything and suppresses the progress line', () => {
  const { text } = renderEmail({
    ...BASE,
    final_notice: 'window',
    lapsed: true,
    progress: { completed: 3, total: 12, pct: 25 },
  })
  assert.match(text, /final reminder/)
  assert.ok(!text.includes('responded to'))
  assert.ok(!text.includes('missed a few check-ins in a row'))
})

test('plain send leaks neither placeholder nor withdraw copy', () => {
  const { html, text } = renderEmail(BASE)
  assert.ok(!html.includes('{{withdraw_html}}'))
  assert.ok(!html.includes('withdraw'))
  assert.ok(!text.includes('withdraw'))
})

// ── Compensation wording (studies.compensation_kind) ──────────────────────────
// A paid participant (Liliana Study 3 — Paid, 2026-10-01) is paid, not credited.
// The default must stay credit: every SONA study relies on it.
test('final notice and termination say credit by default and paid for a paid study', () => {
  const credit = renderEmail({ ...BASE, final_notice: 'gate', session_label: 'Midpoint Assessment' })
  const pay    = renderEmail({ ...BASE, final_notice: 'gate', session_label: 'Midpoint Assessment', compensation: 'pay' })
  assert.ok(credit.text.includes('still receive credit'))
  assert.ok(pay.text.includes('still be paid'))
  assert.ok(!pay.text.includes('credit'))

  const terminal = renderEmail({ ...BASE, final_notice: 'terminal', compensation: 'pay' })
  assert.ok(terminal.text.includes("You'd still be paid for everything"))

  const tCredit = renderTerminationEmail({ first_name: 'Ada', study_name: 'S', min_required: 10, of_total: 12 })
  const tPay    = renderTerminationEmail({ first_name: 'Ada', study_name: 'S', min_required: 10, of_total: 12, compensation: 'pay' })
  assert.ok(tCredit.text.includes('we will award credit for the time you spent'))
  assert.ok(tPay.text.includes('we will pay you for the time you spent'))
  assert.ok(!tPay.text.includes('credit'))
})

test('termination after a completed midpoint (assess_then_withdraw) thanks, states the rule, keeps the award', () => {
  const { text, subject } = renderTerminationEmail({
    first_name: 'Ada', study_name: 'S', variant: 'adherence_assessed',
    gate_label: 'Midpoint Assessment', min_required: 10, of_total: 12, compensation: 'pay',
  })
  assert.match(text, /Thank you for completing the Midpoint Assessment/)
  assert.match(text, /at least 10 of the 12 daily sessions/)
  assert.match(text, /we will pay you for the time you spent, including this check-in/)
  assert.ok(!text.includes('Unfortunately'))
  assert.match(subject, /is now complete/)
})

// The midpoint for a participant below an assess_then_withdraw check.
const AO = { min_required: 10, of_total: 12, told_out: false }

test('assess-only check-in: says they will not continue, asks anyway, counts toward compensation', () => {
  const { text } = renderEmail({ ...BASE, assess_only_checkin: AO, compensation: 'pay', progress: { completed: 5, total: 13, pct: 38 } })
  assert.match(text, /you won't be continuing to the next part of the study, but we would still love it if you could complete this check-in/)
  assert.match(text, /counts toward your payment/)
  assert.ok(!/Recently we wrote/.test(text), 'never claims a message we cannot show was sent')
  assert.ok(!text.includes('responded to'), 'no response-rate line')
})

test('assess-only check-in after a termination email acknowledges it', () => {
  const { text } = renderEmail({ ...BASE, assess_only_checkin: { ...AO, told_out: true } })
  assert.match(text, /Recently we wrote to let you know that your participation in the study had ended/)
  assert.match(text, /counts toward your participation credit/)
})

test('assess-only check-in replaces the gate final notice, which would threaten a withdrawal that happens anyway', () => {
  const { text, subject } = renderEmail({ ...BASE, assess_only_checkin: AO, final_notice: 'gate', expires_hours: 11 })
  assert.match(text, /This link closes in about 11 hours/)
  assert.ok(!/withdrawn/i.test(text))
  assert.match(subject, /^Last chance:/)
})

// ── The display name is the participant's to choose ──────────────────────────
test('a display name can add no markup, link or placeholder to an email', () => {
  const nasty = '<a href="https://evil.example">Click</a>'
  for (const render of [
    (first_name) => renderEmail({ ...BASE, first_name, custom_subject: 'Hello {{first_name}}', custom_body: 'Hi {{first_name}},' }),
    (first_name) => renderTerminationEmail({ first_name, study_name: 'S', variant: 'missed_assessment', compensation: 'credit' }),
  ]) {
    const { html, text, subject } = render(nasty)
    assert.ok(!html.includes('evil.example') && !text.includes('evil.example') && !subject.includes('evil.example'))
    assert.ok(!html.includes('<a href="https://evil'))
    assert.ok(!render('{{link_url}}').text.startsWith('Hi https'))
  }
})

test('ordinary names come through unchanged', () => {
  for (const n of ['Ada', "O'Brien", 'Zoë', '李雷', 'Anne-Marie', 'J.', 'Participant 12']) assert.equal(emailName(n), n)
  assert.equal(emailName(''), 'Participant')
  assert.equal(emailName(null), 'Participant')
  assert.equal(emailName('evil.com'), 'evilcom')
})
