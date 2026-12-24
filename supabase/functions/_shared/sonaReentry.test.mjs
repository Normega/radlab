// Who gets a multi-day SONA session link on screen, and who gets it by email.
// Run: node --experimental-strip-types --test supabase/functions/_shared/sonaReentry.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { answerWithLink, maskEmail, presentedKeys } from './sonaReentry.ts'
import { renderReentryEmail, expiryText } from './reentryEmail.ts'

const KEY = 'a'.repeat(64)
const hash = (s) => createHash('sha256').update(s).digest('hex')
const NOW = new Date('2026-12-24T15:00:00Z')

function setup(over = {}) {
  const o = {
    enrollment: { id: 'enr', external_source: 'sona', contact_email: 'nadia@mail.example.ca' },
    knownHashes: [hash(KEY)], recent: 0, gate: { data: null, error: null },
    claim: { data: { ok: true }, error: null }, link: { schedule_id: 'row', created_at: '2026-12-24T10:00:00Z', expires_at: '2026-12-25T20:00:00Z' },
    sendError: null, errors: {}, ...over,
  }
  const sent = [], logged = [], asked = []
  const db = {
    from(table) {
      const f = {}
      const b = {
        select: () => b, limit: () => b,
        eq: (c, v) => { f[c] = v; return b }, in: (c, v) => { f[c] = v; return b }, gte: (c, v) => { f.since = v; return b },
        maybeSingle: () => b,
        insert: async (row) => { logged.push(row); return { error: null } },
        then: (ok, bad) => Promise.resolve().then(() => {
          if (o.errors[table]) return { data: null, count: null, error: { message: 'down' } }
          if (table === 'study_enrollments') return { data: o.enrollment, error: null }
          if (table === 'study_reentry_keys') return { data: f.enrollment_id === 'enr' && f.key_hash.some((h) => o.knownHashes.includes(h)) ? [{ id: 1 }] : [], error: null }
          if (table === 'participant_links') return { data: o.link, error: null }
          if (table === 'message_log') { o.since = f.since; return { count: o.recent, error: null } }
          if (table === 'studies') return { data: { public_title: 'Paying <Attention>' }, error: null }
        }).then(ok, bad),
      }
      return b
    },
    rpc: async (name) => { asked.push(name); return name === 'schedule_row_block_reason' ? o.gate : o.claim },
  }
  const run = (a = {}) => answerWithLink(db, {
    studyId: 's', participantId: 'p', token: 'SECRET', hasDesignGraph: true, keys: [], callerHash: 'c',
    siteUrl: 'https://radlab.zone', supportEmail: 'research@radlab.zone', now: NOW,
    send: async (m) => { sent.push(m); return { error: o.sendError } }, ...a,
  })
  return { run, sent, logged, asked, o }
}
const shows = (ans) => JSON.stringify(ans).includes('SECRET')

test('a new browser gets an email, and the answer never carries the link', async () => {
  const t = setup()
  const ans = await t.run()
  assert.equal(ans.body.code, 'link_emailed')
  assert.equal(ans.body.email_hint, 'n•••@mail.example.ca')
  assert.equal(shows(ans), false)
  assert.equal(t.sent.length, 1)
  assert.equal(t.sent[0].to, 'nadia@mail.example.ca')
  assert.match(t.sent[0].text, /https:\/\/radlab\.zone\/s\/SECRET/)
  assert.deepEqual([t.logged[0].kind, t.logged[0].status], ['reentry_link', 'sent'])
  assert.equal(t.asked[0], 'schedule_row_block_reason')
})

test('a known browser goes straight in; a wrong key does not', async () => {
  assert.deepEqual((await setup().run({ keys: [KEY] })).body, { token: 'SECRET' })
  assert.equal(shows(await setup().run({ keys: ['b'.repeat(64)] })), false)
})

test('unchanged: single-sitting studies, no address yet, and other sources', async () => {
  assert.equal(shows(await setup().run({ hasDesignGraph: false })), true)
  assert.equal(shows(await setup({ enrollment: { id: 'enr', external_source: 'sona', contact_email: null } }).run()), true)
  assert.equal(shows(await setup({ enrollment: { id: 'enr', external_source: 'prolific', contact_email: 'a@b.ca' } }).run()), true)
})

test('a reload within ten minutes sends nothing more, but a newer link is sent', async () => {
  const t = setup({ recent: 1 })
  assert.equal((await t.run()).body.code, 'link_emailed')
  assert.equal(t.sent.length, 0)
  assert.equal(t.o.since, '2026-12-24T14:50:00.000Z')
  const fresh = setup({ link: { schedule_id: 'row', created_at: '2026-12-24T14:58:00Z', expires_at: null } })
  await fresh.run()
  assert.equal(fresh.o.since, '2026-12-24T14:58:00.000Z')
})

test('limits stop the email, never show the link', async () => {
  for (const reason of ['address', 'caller', 'total']) {
    const t = setup({ claim: { data: { ok: false, reason }, error: null } })
    assert.equal(shows(await t.run()), false)
    assert.equal(t.sent.length, 0)
  }
})

test('a closed gate and every failure keep the link back', async () => {
  const down = { data: null, error: { message: 'down' } }
  const cases = [
    { gate: { data: 'withdrawn', error: null } }, { gate: down }, { claim: down }, { link: null },
    { errors: { study_enrollments: 1 } }, { errors: { participant_links: 1 } }, { enrollment: null },
  ]
  for (const c of cases) {
    const t = setup(c)
    const ans = await t.run()
    assert.equal(shows(ans), false, JSON.stringify(c))
    assert.equal(t.sent.length, 0, JSON.stringify(c))
    assert.ok(ans.status >= 400 && ans.body.error && !ans.body.code)
  }
  // An unreadable key list is not a match: the email still goes.
  const keysDown = setup({ errors: { study_reentry_keys: 1 } })
  assert.equal((await keysDown.run({ keys: [KEY] })).body.code, 'link_emailed')
  const bounced = setup({ sendError: 'refused' })
  assert.equal((await bounced.run()).status, 502)
  assert.equal(bounced.logged[0].status, 'failed')
})

test('helpers', () => {
  assert.equal(maskEmail('x@y.ca'), 'x•••@y.ca')
  assert.deepEqual(presentedKeys([KEY, 'short', 5, KEY.toUpperCase()]), [KEY])
  assert.deepEqual(presentedKeys('nope'), [])
  assert.match(expiryText('2026-12-25T20:00:00Z'), /Friday,? December 25 at 3:00/)
  assert.equal(expiryText(null), null)
  const m = renderReentryEmail({ study_title: 'Paying <Attention>', link_url: 'https://radlab.zone/s/t', expires_at: null, contact_email: 'r@x.ca' })
  assert.ok(m.html.includes('Paying &lt;Attention&gt;') && !m.html.includes('<Attention>'))
  assert.ok(!/undefined|null/.test(m.text + m.subject))
})
