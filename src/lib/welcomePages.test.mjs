// The study welcome page (2026-12-03): which page a study shows, when it is looked for, and that a missing column,
// a failed read or an unknown name shows none. Run: node --test src/lib/welcomePages.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { WELCOME_PAGES, welcomePageFor, welcomeMayShow, loadWelcomePage } from './welcomePages.js'
import { deviceProblem } from '../games/BcatThreshold/device.js'
import { DEVICE } from '../games/BcatThreshold/texts.js'

const STUDY = 'd8356aff-e801-5ab1-865c-16613bd686e5'

// A fake participant client: from('studies').select(col).eq('id', id).maybeSingle() -> result; records the calls
function client(result) {
  const calls = []
  const q = { select: c => { calls.push(['select', c]); return q }, eq: (k, v) => { calls.push(['eq', k, v]); return q },
    maybeSingle: async () => (result instanceof Error ? Promise.reject(result) : result) }
  return { calls, from: t => { calls.push(['from', t]); return q } }
}
const quiet = async f => { const w = console.warn; console.warn = () => {}; try { return await f() } finally { console.warn = w } }

test('the pool study\'s page: Norm\'s approved words, word for word, with the device check', () => {
  const p = WELCOME_PAGES.bcat_pool
  assert.equal(p.heading, 'Welcome to the Sensory Attention Study')
  assert.deepStrictEqual([...p.paragraphs], [
    'This study takes about 45 minutes and is done in one sitting.',
    'You need a desktop or laptop computer with a physical keyboard. It cannot be done on a phone or tablet.',
    'Please find a quiet place where you will not be interrupted, and close other programs and tabs.',
  ])
  assert.equal(p.deviceCheck, true)
  assert.ok(Object.isFrozen(p) && Object.isFrozen(p.paragraphs))
})

test('a page by name: null, empty and unknown names show none', async () => {
  assert.equal(welcomePageFor('bcat_pool'), WELCOME_PAGES.bcat_pool)
  assert.equal(welcomePageFor(null), null)
  assert.equal(welcomePageFor(undefined), null)
  assert.equal(welcomePageFor(''), null)
  await quiet(() => { assert.equal(welcomePageFor('no_such_page'), null); assert.equal(welcomePageFor('toString'), null) })
})

test('looked for only before consent', () => {
  assert.equal(welcomeMayShow(null), true)
  assert.equal(welcomeMayShow({ consent_date: null }), true)
  assert.equal(welcomeMayShow({ consent_date: '2026-12-03T10:00:00Z' }), false)
})

test('loadWelcomePage reads studies.welcome_page for the link\'s study', async () => {
  const c = client({ data: { welcome_page: 'bcat_pool' }, error: null })
  assert.equal(await loadWelcomePage(c, { link: { study_id: STUDY }, enrollment: { consent_date: null } }), WELCOME_PAGES.bcat_pool)
  assert.deepStrictEqual(c.calls, [['from', 'studies'], ['select', 'welcome_page'], ['eq', 'id', STUDY]])
})

test('loadWelcomePage shows none: NULL, no column yet, a failed read, a thrown read, consent given, no study', async () => {
  const data = { link: { study_id: STUDY }, enrollment: {} }
  assert.equal(await loadWelcomePage(client({ data: { welcome_page: null }, error: null }), data), null)
  assert.equal(await loadWelcomePage(client({ data: null, error: null }), data), null)
  // the code merged before the migration: PostgREST's missing-column error, quietly
  assert.equal(await loadWelcomePage(client({ data: null, error: { code: '42703', message: 'column studies.welcome_page does not exist' } }), data), null)
  await quiet(async () => {
    assert.equal(await loadWelcomePage(client({ data: null, error: { code: '08006', message: 'network' } }), data), null)
    assert.equal(await loadWelcomePage(client(new Error('offline')), data), null)
  })
  const after = client({ data: { welcome_page: 'bcat_pool' }, error: null })
  assert.equal(await loadWelcomePage(after, { link: { study_id: STUDY }, enrollment: { consent_date: '2026-12-03T10:00:00Z' } }), null)
  assert.equal(after.calls.length, 0, 'after consent nothing is read')
  assert.equal(await loadWelcomePage(client({ data: { welcome_page: 'bcat_pool' }, error: null }), { link: {} }), null)
})

test('the device rule the page runs: a phone, an iPad and a small screen are stopped, with the step\'s own messages', () => {
  const desktop = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0', finePointer: true, screenW: 1920, screenH: 1080 }
  assert.equal(deviceProblem(desktop), null)
  assert.equal(deviceProblem({ ...desktop, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148', hasTouch: true, finePointer: false, screenW: 390, screenH: 844 }), 'mobile')
  assert.equal(deviceProblem({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', hasTouch: true, finePointer: false, maxTouchPoints: 5, screenW: 1024, screenH: 1366 }), 'mobile')
  assert.equal(deviceProblem({ ...desktop, screenW: 760, screenH: 480 }), 'small_screen')
  assert.match(DEVICE.mobile, /cannot be done on a phone or tablet/)
})

test('SessionEntry: the welcome page comes after the hard gates and before the screener and consent', () => {
  const src = readFileSync(new URL('../pages/SessionEntry.jsx', import.meta.url), 'utf8')
  const gate = src.indexOf("rpc('session_entry_block'")
  const welcome = src.indexOf('await loadWelcomePage(sb, data)')
  const screener = src.indexOf("setState('needs_screener')")
  const consent = src.indexOf("setState('needs_consent')")
  assert.ok(gate !== -1 && welcome !== -1 && screener !== -1 && consent !== -1)
  assert.ok(gate < welcome && welcome < screener && welcome < consent, `gate ${gate}, welcome ${welcome}, screener ${screener}, consent ${consent}`)
})

test('the migration: one nullable column, set for the one study', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/20261203_study_welcome_page.sql', import.meta.url), 'utf8')
  assert.match(sql, /ADD COLUMN IF NOT EXISTS welcome_page text/)
  assert.doesNotMatch(sql, /welcome_page text[^;]*DEFAULT/i)
  assert.match(sql, new RegExp(`SET welcome_page = 'bcat_pool' WHERE id = '${STUDY}'`))
  for (const name of (sql.match(/welcome_page = '([a-z0-9_]+)'/g) || []).map(m => m.split("'")[1])) {
    assert.ok(WELCOME_PAGES[name], `the migration names a page the code has: ${name}`)
  }
})
