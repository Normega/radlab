// auto-enroll's step 6 for a study with no design_graph (singleShotEntry.ts): a
// returning participant reuses their open schedule row, a completer gets 409,
// a row is inserted only when there is none, the gate is asked before any link,
// and two joins at once converge on one row.
//
// Run: node --experimental-strip-types --test supabase/functions/_shared/singleShotEntry.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { enterSingleShotStudy, ENTRY_MESSAGES, ALREADY_COMPLETED } from './singleShotEntry.ts'

// ─── An in-memory supabase-js stand-in that honours the filters used ────────
// eq / is / in / gte / order / single / maybeSingle on select, update and delete;
// insert with .select().single(); rpc('schedule_row_block_reason'). `onInsert`
// runs after a participant_schedule insert lands and before the caller sees it: a
// concurrent request inserting in that gap. `onLinkInsert` does the same for a
// participant_links insert.
function makeDb({ sessions, schedule = [], links = [], gate = null, gateError = null, onInsert = null, onLinkInsert = null }) {
  const tables = {
    study_sessions: sessions.map((s) => ({ ...s })),
    participant_schedule: schedule.map((r) => ({ link_id: null, completed_at: null, ...r })),
    participant_links: links.map((l) => ({ parallel: false, ...l })),
  }
  let clock = 0
  const stamp = () => `2026-12-03T10:00:${String(10 + clock++).padStart(2, '0')}.000000+00:00`
  const gateAsked = []
  const db = {
    tables,
    gateAsked,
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
          const row = { id: `${table}-${tables[table].length + 1}`, created_at: stamp(), ...payload }
          if (table === 'participant_schedule') Object.assign(row, { link_id: null, completed_at: null, ...payload })
          if (table === 'participant_links') row.token = `tok-${tables[table].length + 1}`
          tables[table].push(row)
          if (table === 'participant_schedule' && onInsert) onInsert(db, row, stamp)
          if (table === 'participant_links' && onLinkInsert) onLinkInsert(db, row, stamp)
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
    rpc: async (fn, args) => {
      assert.equal(fn, 'schedule_row_block_reason')
      gateAsked.push(args.p_schedule_id)
      return gateError ? { data: null, error: { message: gateError } } : { data: gate, error: null }
    },
  }
  return db
}

const P = 'participant-a', S = 'study-1', TODAY = '2026-12-03'
const ONE = [{ id: 'ss-1', study_id: S, send_time: '09:00', link_expires_hours: 48, order_index: 0 }]
const enter = (db) => enterSingleShotStudy(db, { participantId: P, studyId: S, today: TODAY })
const active = (db) => db.tables.participant_links.filter((l) => l.status === 'active')
const row = (o) => ({ participant_id: P, study_id: S, study_session_id: 'ss-1', scheduled_date: '2026-12-01', send_time: '09:00', created_at: '2026-12-01T09:00:00.000000+00:00', ...o })
const link = (o) => ({ participant_id: P, study_id: S, expires_at: '2026-12-03T09:00:00.000Z', ...o })

test('first join: one row inserted, the gate asked, one link for it', async () => {
  const db = makeDb({ sessions: ONE })
  const r = await enter(db)
  assert.equal(r.status, 200)
  const rows = db.tables.participant_schedule
  assert.equal(rows.length, 1)
  assert.deepEqual([rows[0].status, rows[0].scheduled_date, rows[0].study_session_id], ['unlocked', TODAY, 'ss-1'])
  assert.deepEqual(db.gateAsked, [rows[0].id])
  assert.equal(active(db).length, 1)
  assert.equal(r.body.token, active(db)[0].token)
  assert.equal(active(db)[0].schedule_id, rows[0].id)
  assert.equal(rows[0].link_id, active(db)[0].id)
})

test('completed: 409 "already completed", no row, no link (was: a whole new session)', async () => {
  const db = makeDb({
    sessions: ONE,
    schedule: [row({ id: 'r1', status: 'completed', completed_at: '2026-12-01T10:00:00Z', link_id: 'l1' })],
    links: [link({ id: 'l1', schedule_id: 'r1', status: 'used' })],
  })
  const r = await enter(db)
  assert.deepEqual(r, { status: 409, body: { error: ENTRY_MESSAGES.completed, code: ALREADY_COMPLETED } })
  assert.equal(ALREADY_COMPLETED, 'already_completed')
  assert.equal(db.tables.participant_schedule.length, 1)
  assert.equal(db.tables.participant_links.length, 1)
  assert.deepEqual(db.gateAsked, [])
})

test('completed with a later open row (the old path\'s second session): still 409', async () => {
  const db = makeDb({
    sessions: ONE,
    schedule: [
      row({ id: 'r1', status: 'completed', completed_at: '2026-12-01T10:00:00Z' }),
      row({ id: 'r2', status: 'unlocked', created_at: '2026-12-02T09:00:00.000000+00:00' }),
    ],
  })
  assert.equal((await enter(db)).status, 409)
  assert.equal(db.tables.participant_links.length, 0)
})

test('open and unfinished, link lapsed: the same row reused with a new link, nothing inserted', async () => {
  for (const status of ['unlocked', 'missed']) {   // check_schedule marks a dead row from an earlier day 'missed'
    const db = makeDb({
      sessions: ONE,
      schedule: [row({ id: 'r1', status, link_id: 'l1' })],
      links: [link({ id: 'l1', schedule_id: 'r1', status: 'expired' })],
    })
    const r = await enter(db)
    assert.equal(r.status, 200, status)
    assert.equal(db.tables.participant_schedule.length, 1, `${status}: no second row`)
    assert.equal(db.tables.participant_schedule[0].status, 'unlocked')
    assert.deepEqual(db.gateAsked, ['r1'])
    assert.equal(active(db).length, 1)
    assert.equal(active(db)[0].schedule_id, 'r1', 'the new link opens the same schedule row')
    assert.equal(r.body.token, active(db)[0].token)
  }
})

test('ended early (the task closed its chain; the row stays open): the same row again, so the task shows its end page', async () => {
  // An early end does not complete the step, so the row keeps completed_at NULL and its link stays active until
  // it expires. Past expires_at the early return in index.ts no longer finds it; issueLink closes it as superseded.
  const db = makeDb({
    sessions: ONE,
    schedule: [row({ id: 'r1', status: 'unlocked', link_id: 'l1' })],
    links: [link({ id: 'l1', schedule_id: 'r1', status: 'active', expires_at: '2026-12-01T09:00:00.000Z' })],
  })
  const r = await enter(db)
  assert.equal(r.status, 200)
  assert.equal(db.tables.participant_schedule.length, 1)
  const old = db.tables.participant_links.find((l) => l.id === 'l1')
  assert.deepEqual([old.status, old.ended_reason], ['expired', 'superseded'])
  assert.deepEqual(active(db).map((l) => l.schedule_id), ['r1'])
})

test('gate refuses a new participant: the new row is blocked, no link', async () => {
  const db = makeDb({ sessions: ONE, gate: 'enrollment_full' })
  const r = await enter(db)
  assert.deepEqual(r, { status: 409, body: { error: ENTRY_MESSAGES.full } })
  assert.equal(db.tables.participant_schedule[0].status, 'blocked')
  assert.equal(db.tables.participant_links.length, 0)
})

test('gate refuses a returning participant: their row keeps its status, no link', async () => {
  const db = makeDb({ sessions: ONE, gate: 'screened_out', schedule: [row({ id: 'r1', status: 'unlocked' })] })
  const r = await enter(db)
  assert.deepEqual(r, { status: 409, body: { error: ENTRY_MESSAGES.unavailable } })
  assert.equal(db.tables.participant_schedule[0].status, 'unlocked')
  assert.equal(db.tables.participant_links.length, 0)
})

test('gate check errors: fails closed (500), no link', async () => {
  const db = makeDb({ sessions: ONE, gateError: 'boom' })
  const r = await enter(db)
  assert.deepEqual(r, { status: 500, body: { error: ENTRY_MESSAGES.gateError } })
  assert.equal(db.tables.participant_links.length, 0)
})

test('no sessions configured: 500, nothing created', async () => {
  const db = makeDb({ sessions: [] })
  assert.deepEqual(await enter(db), { status: 500, body: { error: ENTRY_MESSAGES.noSessions } })
  assert.equal(db.tables.participant_schedule.length, 0)
})

test('two joins at once, the other request inserted first: this one drops its row and uses the older', async () => {
  const db = makeDb({
    sessions: ONE,
    onInsert: (d, mine) => {
      // the concurrent request's row, created a moment earlier
      d.tables.participant_schedule.push({ ...mine, id: 'other', created_at: '2026-12-03T09:59:59.000000+00:00' })
    },
  })
  const r = await enter(db)
  assert.equal(r.status, 200)
  assert.deepEqual(db.tables.participant_schedule.map((x) => x.id), ['other'], 'one open row left')
  assert.deepEqual(db.gateAsked, ['other'])
  assert.deepEqual(active(db).map((l) => l.schedule_id), ['other'])
})

test('two joins at once, this request inserted first: it keeps its row (the other request drops its own)', async () => {
  const db = makeDb({
    sessions: ONE,
    onInsert: (d, mine, stamp) => { d.tables.participant_schedule.push({ ...mine, id: 'other', created_at: stamp() }) },
  })
  const r = await enter(db)
  assert.equal(r.status, 200)
  const mine = db.tables.participant_schedule.find((x) => x.id !== 'other')
  assert.deepEqual(db.gateAsked, [mine.id])
  assert.deepEqual(active(db).map((l) => l.schedule_id), [mine.id])
})

test('several sessions (the Sense Foraging 2b retest): the first one not completed, as before', async () => {
  const TWO = [...ONE, { id: 'ss-2', study_id: S, send_time: null, link_expires_hours: null, order_index: 1 }]
  const db = makeDb({ sessions: TWO, schedule: [row({ id: 'r1', status: 'completed', completed_at: '2026-12-01T10:00:00Z' })] })
  const r = await enter(db)
  assert.equal(r.status, 200)
  const added = db.tables.participant_schedule.find((x) => x.id !== 'r1')
  assert.deepEqual([added.study_session_id, added.send_time, added.status], ['ss-2', '09:00', 'unlocked'])
  assert.equal(active(db)[0].schedule_id, added.id)

  const both = makeDb({ sessions: TWO, schedule: [
    row({ id: 'r1', status: 'completed', completed_at: '2026-12-01T10:00:00Z' }),
    row({ id: 'r2', study_session_id: 'ss-2', status: 'completed', completed_at: '2026-12-02T10:00:00Z' }),
  ] })
  assert.equal((await enter(both)).status, 409)
})

// ─── Two tabs, one link (2026-12-03, live testing) ──────────────────────────
// Until then both requests issued a link for the one row and the later one
// superseded the earlier, so one tab landed on "link expired".
const FUTURE = '2099-01-01T00:00:00.000Z'

test('two joins at once, the other request already issued the row\'s link: this one hands back the same token, no new link', async () => {
  const db = makeDb({
    sessions: ONE,
    schedule: [row({ id: 'r1', status: 'unlocked', link_id: 'l1' })],
    links: [link({ id: 'l1', schedule_id: 'r1', status: 'active', token: 'tok-other', expires_at: FUTURE, created_at: '2026-12-03T10:00:00.000000+00:00' })],
  })
  const r = await enter(db)
  assert.deepEqual(r, { status: 200, body: { token: 'tok-other' } })
  assert.equal(db.tables.participant_links.length, 1, 'no second link')
  assert.equal(db.tables.participant_links[0].status, 'active', 'the other tab\'s link is not superseded')
  assert.equal(db.tables.participant_schedule.length, 1)
})

test('two joins at once, the other request issued its link while this one was issuing: both keep the older link', async () => {
  // the other request's link lands just before this one's insert completes (an older created_at)
  const db = makeDb({
    sessions: ONE,
    onLinkInsert: (d, mine) => {
      if (mine.id === 'other-link') return
      d.tables.participant_links.push({ ...mine, id: 'other-link', token: 'tok-other', created_at: '2026-12-03T09:59:59.000000+00:00' })
    },
  })
  const r = await enter(db)
  assert.deepEqual(r, { status: 200, body: { token: 'tok-other' } })
  assert.deepEqual(active(db).map((l) => l.id), ['other-link'], 'one live link: the older one')
  const mine = db.tables.participant_links.find((l) => l.id !== 'other-link')
  assert.deepEqual([mine.status, mine.ended_reason], ['expired', 'superseded'])
  assert.equal(db.tables.participant_schedule[0].link_id, 'other-link')
})

test('two joins at once, this request\'s link is the older: it keeps it, and the other link is not superseded by this one', async () => {
  const db = makeDb({
    sessions: ONE,
    onLinkInsert: (d, mine, stamp) => {
      if (mine.id === 'other-link') return
      d.tables.participant_links.push({ ...mine, id: 'other-link', token: 'tok-other', created_at: stamp() })
    },
  })
  const r = await enter(db)
  const mine = db.tables.participant_links.find((l) => l.id !== 'other-link')
  assert.deepEqual(r, { status: 200, body: { token: mine.token } })
  assert.equal(mine.status, 'active')
  // the other request, on its own read-back, finds this older link and expires its own (tested above)
})

test('two joins at once from a standing start, run concurrently: one row, one live link, the same token for both', async () => {
  const db = makeDb({ sessions: ONE })
  const [a, b] = await Promise.all([enter(db), enter(db)])
  assert.equal(a.status, 200)
  assert.equal(b.status, 200)
  assert.equal(a.body.token, b.body.token, 'both tabs get the same session link')
  assert.equal(db.tables.participant_schedule.length, 1, 'one schedule row')
  assert.deepEqual(active(db).map((l) => l.token), [a.body.token], 'one live link')
  assert.equal(db.tables.participant_schedule[0].link_id, active(db)[0].id)
})

test('a link of another row, or this row\'s link past its expiry, is still superseded (one live link per study)', async () => {
  const db = makeDb({
    sessions: ONE,
    schedule: [row({ id: 'r1', status: 'unlocked', link_id: 'l1' })],
    links: [
      link({ id: 'l1', schedule_id: 'r1', status: 'active', expires_at: '2026-12-01T09:00:00.000Z' }),
      link({ id: 'l0', schedule_id: 'r0', status: 'active', expires_at: FUTURE }),
    ],
  })
  const r = await enter(db)
  assert.equal(r.status, 200)
  for (const id of ['l1', 'l0']) {
    const l = db.tables.participant_links.find((x) => x.id === id)
    assert.deepEqual([l.status, l.ended_reason], ['expired', 'superseded'], id)
  }
  assert.deepEqual(active(db).map((l) => l.schedule_id), ['r1'])
})
