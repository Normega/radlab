// Breath Belt must never say "All data saved" when it was not (2026-12-23).
// Run: node src/games/BreathBelt/hooks/useBeltSession.test.mjs
//
// The hook needs React and the app's Supabase client, so this reads the source:
// the save reports each part, a retry skips what is in, and the screen obeys.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const hook = read('./useBeltSession.js')
const game = read('../BreathBelt.jsx')
const done = read('../components/SessionComplete.jsx')

test('endSession reports every part that did not save', () => {
  for (const part of ['!saved.accel', '!saved.hr', '!saved.session', 'flushedCountRef.current < trialsRef.current.length']) {
    assert.ok(hook.includes(`${part.padEnd(1)}`), part)
  }
  assert.match(hook, /return \{ ok: failed\.length === 0, failed \}/)
  assert.match(hook, /if \(!sessionId\) return \{ ok: false/, 'a session row that was never made is a failed save')
})

test('a retry writes nothing twice', () => {
  assert.match(hook, /if \(saved\[part\]\) return/)
  assert.match(hook, /saved\.session \? \{ error: null \} : await db\.from\('belt_sessions'\)\.insert/)
})

test('the complete screen comes only after a save, or a decision to go on without it', () => {
  const unsaved = game.indexOf('phase === S.SESSION_COMPLETE && unsaved')
  assert.ok(unsaved > 0 && unsaved < game.indexOf('<SessionComplete'))
  assert.match(game, /setUnsaved\(result\.ok \? null : result\.failed\)/)
  assert.match(done, /saved \? 'All data saved\.' : 'Part of this session was not saved\.'/)
})
