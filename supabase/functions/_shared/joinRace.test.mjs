// auto-enroll's account and enrollment steps for a new participant (joinRace.ts):
// two tabs joining at the same moment end with one account, one enrollment and
// no raw database error. Live testing, 2026-12-03: the second tab showed
// "Unable to start session | Database error creating new user".
//
// Run: node --experimental-strip-types --test supabase/functions/_shared/joinRace.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { accountForJoin, enrollForJoin, RELOAD_MESSAGE, ENROLL_FAILED, PARTICIPATION_ENDED } from './joinRace.ts'
import { enterSingleShotStudy } from './singleShotEntry.ts'

const EMAIL = 'ext-sona-12345@participants.radlab.zone'
const noSleep = async () => {}

// GoTrue and the database as far as these steps see them: auth users unique by
// address, the auth_user_id_for_email lookup, study_enrollments with its two
// unique indexes, and (for the end-to-end test) what enterSingleShotStudy reads.
function makeDb({ createError = null, lookupResults = null, lookupError = null, enrollments = [], sessions = [] } = {}) {
  const users = []
  const tables = {
    study_enrollments: enrollments.map((e) => ({ ...e })),
    study_sessions: sessions.map((s) => ({ ...s })),
    participant_schedule: [],
    participant_links: [],
  }
  let clock = 0
  const stamp = () => `2026-12-03T10:00:${String(10 + clock++).padStart(2, '0')}.000000+00:00`
  const lookups = []
  const db = {
    users, tables, lookups,
    auth: { admin: {
      createUser: async ({ email }) => {
        await Promise.resolve()
        if (createError) return { data: { user: null }, error: createError }
        if (users.some((u) => u.email === email)) {
          // the second insert of a race: GoTrue's generic message, not email_exists
          return { data: { user: null }, error: { message: 'Database error creating new user', status: 500 } }
        }
        const user = { id: `user-${users.length + 1}`, email }
        users.push(user)
        return { data: { user }, error: null }
      },
    } },
    rpc: async (fn, args) => {
      if (fn === 'auth_user_id_for_email') {
        lookups.push(args.p_email)
        if (lookupError) return { data: null, error: { message: lookupError } }
        if (lookupResults) return { data: lookupResults.shift() ?? null, error: null }
        return { data: users.find((u) => u.email === args.p_email)?.id ?? null, error: null }
      }
      if (fn === 'schedule_row_block_reason') return { data: null, error: null }
      throw new Error(`unexpected rpc ${fn}`)
    },
    from(table) {
      let op = 'select', payload = null, one = false
      const filters = [], orders = []
      const b = {
        select: () => b,
        eq: (c, v) => { filters.push((r) => r[c] === v); return b },
        is: (c, v) => { filters.push((r) => (r[c] ?? null) === v); return b },
        in: (c, vs) => { filters.push((r) => vs.includes(r[c])); return b },
        gte: (c, v) => { filters.push((r) => String(r[c] ?? '') >= v); return b },
        order: (c, o = {}) => { orders.push([c, o.ascending !== false]); return b },
        single: () => { one = true; return b },
        maybeSingle: () => { one = true; return b },
        insert: (p) => { op = 'insert'; payload = p; return b },
        update: (p) => { op = 'update'; payload = p; return b },
        delete: () => { op = 'delete'; return b },
        then: (ok, err) => Promise.resolve().then(run).then(ok, err),
      }
      const match = () => tables[table].filter((r) => filters.every((f) => f(r)))
      function run() {
        if (op === 'insert') {
          if (table === 'study_enrollments' && tables[table].some((e) =>
            e.study_id === payload.study_id && (e.external_id === payload.external_id || e.profile_id === payload.profile_id))) {
            return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "uq_enrollment_external"' } }
          }
          const row = { id: `${table}-${tables[table].length + 1}`, created_at: stamp(), status: 'enrolled', ...payload }
          if (table === 'participant_schedule') Object.assign(row, { link_id: null, completed_at: null, ...payload })
          if (table === 'participant_links') Object.assign(row, { token: `tok-${tables[table].length + 1}`, parallel: false, ...payload })
          tables[table].push(row)
          return { data: one ? row : [row], error: null }
        }
        if (op === 'update') { for (const r of match()) Object.assign(r, payload); return { data: null, error: null } }
        if (op === 'delete') { const gone = new Set(match()); tables[table] = tables[table].filter((r) => !gone.has(r)); return { data: null, error: null } }
        let rows = match().map((r) => ({ ...r }))
        for (const [c, asc] of orders.slice().reverse()) {
          rows.sort((a, z) => (String(a[c] ?? '') < String(z[c] ?? '') ? -1 : String(a[c] ?? '') > String(z[c] ?? '') ? 1 : 0) * (asc ? 1 : -1))
        }
        return { data: one ? rows[0] ?? null : rows, error: null }
      }
      return b
    },
  }
  return db
}

const account = (db, o = {}) => accountForJoin(db, { email: EMAIL, displayName: 'SONA 12345', sleep: noSleep, ...o })
const enrollment = (profileId) => ({ study_id: 'study-1', profile_id: profileId, external_id: '12345', external_source: 'sona', external_meta: {} })

test('a new participant: the account is created, no lookup', async () => {
  const db = makeDb()
  assert.deepEqual(await account(db), { id: 'user-1', existing: false })
  assert.deepEqual(db.lookups, [])
})

test('the address already has an account (another study, or the other tab won): carry on as it', async () => {
  const db = makeDb()
  db.users.push({ id: 'user-other-tab', email: EMAIL })
  assert.deepEqual(await account(db), { id: 'user-other-tab', existing: true })
  assert.equal(db.users.length, 1)
})

test('ANY createUser failure looks the address up (was: only "already been registered" / email_exists)', async () => {
  for (const err of [
    { message: 'Database error creating new user', status: 500 },
    { message: 'A user with this email address has already been registered', code: 'email_exists' },
    { message: 'something else' },
  ]) {
    const db = makeDb({ createError: err, lookupResults: ['user-9'] })
    assert.deepEqual(await account(db), { id: 'user-9', existing: true }, err.message)
  }
})

test('the other request\'s account is not visible at first: the lookup waits and tries again', async () => {
  const waited = []
  const db = makeDb({ createError: { message: 'Database error creating new user' }, lookupResults: [null, null, 'user-late'] })
  assert.deepEqual(await account(db, { sleep: async (ms) => { waited.push(ms) } }), { id: 'user-late', existing: true })
  assert.deepEqual(waited, [250, 750])
  assert.equal(db.lookups.length, 3)
})

test('nothing found after the waits, or the lookup errors: a "please reload" message, never the database text', async () => {
  const missing = makeDb({ createError: { message: 'Database error creating new user' }, lookupResults: [null, null, null] })
  assert.deepEqual(await account(missing), { error: RELOAD_MESSAGE })
  assert.equal(RELOAD_MESSAGE, 'Something went wrong. Please reload this page to try again.')
  const broken = makeDb({ createError: { message: 'Database error creating new user' }, lookupError: 'boom' })
  assert.deepEqual(await account(broken), { error: RELOAD_MESSAGE })
})

test('enrollment: inserted when there is none', async () => {
  const db = makeDb()
  assert.deepEqual(await enrollForJoin(db, { enrollment: enrollment('user-1'), participantId: 'user-1', sleep: noSleep }), { ok: true, joined: false })
  assert.equal(db.tables.study_enrollments.length, 1)
})

test('enrollment: the other tab enrolled the same account first: use it, no second enrollment', async () => {
  const db = makeDb({ enrollments: [enrollment('user-1')] })
  assert.deepEqual(await enrollForJoin(db, { enrollment: enrollment('user-1'), participantId: 'user-1', sleep: noSleep }), { ok: true, joined: true })
  assert.equal(db.tables.study_enrollments.length, 1)
})

test('enrollment: a failure that is not this account\'s enrollment keeps the old refusal; withdrawn is final', async () => {
  // the same SONA id held by a different account (cannot come from the race)
  const other = makeDb({ enrollments: [enrollment('user-x')] })
  assert.deepEqual(await enrollForJoin(other, { enrollment: enrollment('user-1'), participantId: 'user-1', sleep: noSleep }),
    { ok: false, status: 500, error: ENROLL_FAILED })
  const gone = makeDb({ enrollments: [{ ...enrollment('user-1'), status: 'withdrawn' }] })
  assert.deepEqual(await enrollForJoin(gone, { enrollment: enrollment('user-1'), participantId: 'user-1', sleep: noSleep }),
    { ok: false, status: 409, error: PARTICIPATION_ENDED })
})

// auto-enroll steps 3, 5 and 6a for two requests at once, as index.ts runs them.
async function join(db) {
  const acc = await accountForJoin(db, { email: EMAIL, displayName: 'SONA 12345', sleep: noSleep })
  if ('error' in acc) return { status: 500, body: { error: acc.error } }
  const enrolled = await enrollForJoin(db, { enrollment: enrollment(acc.id), participantId: acc.id, sleep: noSleep })
  if (!enrolled.ok) return { status: enrolled.status, body: { error: enrolled.error } }
  return enterSingleShotStudy(db, { participantId: acc.id, studyId: 'study-1', today: '2026-12-03' })
}

test('two tabs, a new participant, at the same moment: one account, one enrollment, one row, one link, the same token', async () => {
  const db = makeDb({ sessions: [{ id: 'ss-1', study_id: 'study-1', send_time: '09:00', link_expires_hours: 48, order_index: 0 }] })
  const [a, b] = await Promise.all([join(db), join(db)])
  assert.equal(a.status, 200, JSON.stringify(a.body))
  assert.equal(b.status, 200, JSON.stringify(b.body))
  assert.equal(a.body.token, b.body.token)
  assert.equal(db.users.length, 1)
  assert.equal(db.lookups.length, 1, 'the second createUser failed and the lookup found the first tab\'s account')
  assert.equal(db.tables.study_enrollments.length, 1)
  assert.equal(db.tables.participant_schedule.length, 1)
  assert.deepEqual(db.tables.participant_links.filter((l) => l.status === 'active').map((l) => l.token), [a.body.token])
})
