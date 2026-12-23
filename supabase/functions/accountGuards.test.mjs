// Account guards (2026-12-23). Run: node supabase/functions/accountGuards.test.mjs
//
// Three rules, each checked against the source so an edit cannot quietly undo it:
//  1. A session link never signs anyone in to a staff account it names
//     (sign_in_with_link), unless that person's own login comes with it.
//  2. A U of T verification token is stored hashed, in a table no browser role
//     can read, and profiles.utoronto_email is written only on proof.
//  3. A staff check in SQL never relies on NOT (my_role() = ...), which does not
//     refuse when the role is NULL.
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..', '..')
const read = (...p) => readFileSync(join(ROOT, ...p), 'utf8').replace(/\r\n/g, '\n')
const uncomment = (src) => src.replace(/^\s*\/\/.*$/gm, '')

test('sign_in_with_link refuses staff accounts before minting a session', () => {
  const src = uncomment(read('supabase', 'functions', 'sign_in_with_link', 'index.ts'))
  const guard = src.indexOf("owner.role === 'lab' || owner.super_admin === true")
  const mint = src.indexOf('generateLink(')
  assert.ok(guard > 0, 'the staff check is gone')
  assert.ok(mint > 0 && guard < mint, 'the staff check must come before generateLink')
  assert.match(src, /if \(!owner\) return json\(\{ error: 'not_found' \}, 404\)/, 'no profile must mean no session')
  assert.match(src, /staff\?\.user\?\.id !== link\.participant_id/, 'staff_token must be compared with the link owner')
})

test('SessionEntry sends the staff token only when asked for it', () => {
  const src = read('src', 'pages', 'SessionEntry.jsx')
  assert.match(src, /authResult\.error === 'staff_account'\) \{\n\s*const \{ data: \{ session: staff \} \}/)
})

test('verification tokens are hashed and never touch profiles', () => {
  const src = uncomment(read('supabase', 'functions', 'send-class-verification-email', 'index.ts'))
  assert.match(src, /token_hash: await sha256Hex\(token\)/)
  assert.doesNotMatch(src, /from\('profiles'\)\s*\.update/, 'this function must not write to profiles')
  assert.doesNotMatch(src, /insert\(\{[^}]*\btoken\b\s*[,:}]/, 'the raw token must not be stored')
})

test('the Lounge bridge matches verified addresses only and refuses staff', () => {
  const src = uncomment(read('api', 'lounge-continue.js'))
  assert.match(src, /\.not\('utoronto_verified_at', 'is', null\)/)
  assert.match(src, /prof\.role === 'lab' \|\| prof\.super_admin/)
})

// Migrations before this date are history; the live functions were corrected by it.
const FROM = '20261224'
test('no new migration writes a role check that NULL slips past', () => {
  const dir = join(ROOT, 'supabase', 'migrations')
  const bad = []
  for (const f of readdirSync(dir)) {
    if (!/^\d{8}.*\.sql$/.test(f) || f.slice(0, 8) < FROM) continue
    const sql = readFileSync(join(dir, f), 'utf8').replace(/--.*$/gm, '')
    if (/if\s+not\s*\(\s*(public\.)?my_role\(\)\s*(=|in)/i.test(sql) || /if\s+(public\.)?my_role\(\)\s*(<>|!=|not\s+in)/i.test(sql)) bad.push(f)
  }
  assert.deepEqual(bad, [], "write COALESCE(public.my_role(), '') = 'lab' or IS DISTINCT FROM")
})
