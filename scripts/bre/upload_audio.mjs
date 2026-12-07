// WP-M2: upload the four rendered audio files (scripts/tts/bre_audio.py) to the private `audios`
// bucket and study_audios (folder "ER Audio"), titled by key. Idempotent: an existing title is
// skipped, unless it is named in --replace, which uploads the new file and points the existing row at it
// (the old object stays in the bucket, so the earlier version can be restored by pointing back).
//
//   node scripts/bre/upload_audio.mjs "I:/Shared drives/Maya/Design/audio" [--upload] [--replace k1,k2]
import { readFileSync, statSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const dir = process.argv[2]
const doUpload = process.argv.includes('--upload')
const ri = process.argv.indexOf('--replace')
const replace = new Set(ri > 0 ? (process.argv[ri + 1] ?? '').split(',').filter(Boolean) : [])
if (!dir) { console.error('usage: upload_audio.mjs <audio dir> [--upload]'); process.exit(1) }
const env = Object.fromEntries(readFileSync('.env.local', 'utf8').split(/\r?\n/)
  .filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
const db = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })

const FOLDER = 'ER Audio'
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))
const { data: existing, error } = await db.from('study_audios').select('title, storage_path').eq('folder', FOLDER)
if (error) throw error
const have = new Set((existing ?? []).map(r => r.title))
const unknown = [...replace].filter(k => !have.has(k))
if (unknown.length) { console.error(`--replace: not in ${FOLDER}: ${unknown.join(', ')}`); process.exit(1) }

let failed = 0
for (const [key, clip] of Object.entries(manifest.clips)) {
  const file = `${key}.mp3`
  const { size } = statSync(join(dir, file))
  const line = `${key.padEnd(13)} ${clip.seconds.toFixed(2)}s ${(size / 1e3).toFixed(0)} KB`
  const swap = have.has(key) && replace.has(key)
  if (have.has(key) && !swap) { console.log(`${line}  exists`); continue }
  if (!doUpload) { console.log(`${line}  would ${swap ? 'replace' : 'upload'}`); continue }
  const path = `er_audio/${randomUUID().replace(/-/g, '').slice(0, 8)}_${key}.mp3`
  const { error: upErr } = await db.storage.from('audios').upload(path, readFileSync(join(dir, file)), {
    contentType: 'audio/mpeg', cacheControl: '3600', upsert: false,
  })
  if (upErr) { console.log(`${line}  UPLOAD FAILED: ${upErr.message}`); failed++; continue }
  const fields = { storage_path: path, file_name: file, file_size_bytes: size, duration_seconds: Math.round(clip.seconds) }
  const { error: rowErr } = swap
    ? await db.from('study_audios').update(fields).eq('folder', FOLDER).eq('title', key)
    : await db.from('study_audios').insert({ title: key, folder: FOLDER, ...fields })
  if (rowErr) { await db.storage.from('audios').remove([path]); console.log(`${line}  ROW FAILED: ${rowErr.message}`); failed++; continue }
  const was = swap ? ` (was ${existing.find(r => r.title === key).storage_path}, kept)` : ''
  console.log(`${line}  ${swap ? 'replaced' : 'uploaded'} -> ${path}${was}`)
}
if (failed) process.exit(1)
