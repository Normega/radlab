// The scheduler's advance pass must stay small enough to finish (2026-12-23).
// Run: node supabase/functions/schedulerAdvance.test.mjs
//
// It once read every schedule row and re-walked every finished participant on
// every tick, outgrew the Edge Function CPU limit, and was killed on every run
// without an error anyone saw. The database now picks who needs walking.
import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'

const src = readFileSync(new URL('./check_schedule/index.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const pass = src.slice(src.indexOf('// 4. Advance pass'), src.indexOf('const summary ='))

test('the advance pass asks the database whom to walk, with a limit', () => {
  assert.match(pass, /rpc\('schedule_advance_candidates', \{ p_limit: ADVANCE_PER_RUN \}\)/)
  assert.doesNotMatch(pass, /from\('participant_schedule'\)\s*\.select/, 'it must not read schedule rows itself')
})

test('only a settled walk is remembered', () => {
  assert.match(pass, /if \(settled\) \{\s*const \{ error: doneErr \} = await db\.rpc\('schedule_walk_done'/)
  assert.match(pass, /result\.inserted > 0 \|\| result\.concurrentWalk\) settled = false/)
  assert.equal(pass.match(/settled = false/g).length, 4, 'inserted, failed withdrawal, failed completion mark, thrown error')
})

test('a finished run leaves a heartbeat, last thing before it answers', () => {
  const beat = src.indexOf("from('job_heartbeats')")
  assert.ok(beat > src.indexOf('schedule_walk_done') && beat < src.indexOf('return json(summary)'))
})
