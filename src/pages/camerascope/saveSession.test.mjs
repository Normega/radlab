// Run directly:  node src/pages/camerascope/saveSession.test.mjs
import { sessionRow, sendSession } from './saveSession.js'

let pass = 0, fail = 0
const check = (name, ok) => { if (ok) pass++; else { fail++; console.error(`  FAIL: ${name}`) } }
const quick = { waitMs: 30, retryMs: [1, 1] }
const outcome = async (insert) => { let calls = 0; try { await sendSession({ id: 'a' }, (r) => { calls++; return insert(r, calls) }, quick); return { ok: true, calls } } catch (e) { return { ok: false, calls, why: e.message } } }

const file = new File([JSON.stringify({ format: 'camera-scope-1', grid: { t: [0, 100.5] } })], 'camera_scope_x.json')
const row = await sessionRow({ id: 'a', file, wallMs: Date.UTC(2026, 11, 28), sessionType: 'changing', pageVersion: '2.1' })
check('row holds the file as it is', row.data.grid.t[1] === 100.5 && row.file_name === 'camera_scope_x.json')
check('row has the time and session', row.recorded_at === '2026-12-28T00:00:00.000Z' && row.session_type === 'changing' && row.id === 'a')
check('row never names a user: the database fills it in', !('user_id' in row))

let r = await outcome(async () => ({ error: null }))
check('sent once when it works', r.ok && r.calls === 1)
r = await outcome(async (_, n) => { if (n < 3) throw new Error('Failed to fetch'); return { error: null } })
check('tried again after a lost connection', r.ok && r.calls === 3)
r = await outcome(async () => ({ error: { message: 'row-level security', code: '42501' } }))
check('a refusal is reported at once', !r.ok && r.calls === 1 && r.why.includes('row-level'))
r = await outcome(() => new Promise(() => {}))
check('no answer counts as not saved', !r.ok && r.calls === 3 && r.why.includes('no answer'))

console.log(`saveSession: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
