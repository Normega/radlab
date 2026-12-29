// Saves one Camera Scope session to public.camera_scope_sessions
// (supabase/migrations/20261228_camera_scope_sessions.sql): the contents of the
// camera_scope_*.json file, which hold movement numbers and never a picture.
//
// Append-only: ON CONFLICT (id) DO NOTHING, so sending a session again never
// duplicates or overwrites the copy that landed. `insert` is supabase-js shaped:
// (row) → Promise<{ error }>.
const WAIT_MS = 60000        // a session is 1 to 4 MB, and phones can be on slow networks
const RETRY_MS = [2000, 5000]

export async function sessionRow({ id, file, wallMs, sessionType, pageVersion }) {
  const data = JSON.parse(await file.text())
  if (!data || typeof data !== 'object') throw new Error('The session file is empty.')
  return { id, recorded_at: new Date(wallMs).toISOString(), file_name: file.name, session_type: sessionType, page_version: pageVersion, data }
}

// Resolves once the row is in, or throws with the last reason.
export async function sendSession(row, insert, { waitMs = WAIT_MS, retryMs = RETRY_MS } = {}) {
  let last
  for (let i = 0; i <= retryMs.length; i++) {
    if (i) await new Promise(r => setTimeout(r, retryMs[i - 1]))
    let timer
    try {
      const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('no answer from the server')), waitMs) })
      const { error } = await Promise.race([insert(row), late])
      if (!error) return
      last = new Error(error.message || 'refused')
      if (error.code === '42501' || error.code === '23514') break       // not allowed, or too big: trying again changes nothing
    } catch (err) { last = err } finally { clearTimeout(timer) }
  }
  throw last
}
