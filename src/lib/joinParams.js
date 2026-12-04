// The study join link's parameters, from the query string and/or the fragment.
//
// SONA links (and Prolific links made before 2026-10-09) put them in the query:
//   /study/join?study_id=…&id=%SURVEY_CODE%
// Separate-identity studies (website.md §26c) put them in the fragment:
//   /study/join#study_id=…&PROLIFIC_PID={{%PROLIFIC_PID%}}&STUDY_ID={{%STUDY_ID%}}
// A browser never sends the fragment to a server, so a Prolific ID there reaches
// no request log; it leaves the browser only inside auto-enroll's POST body.
// Where both carry a key, the fragment wins.
export function joinParams(location) {
  const params = new URLSearchParams(location?.search ?? '')
  const hash = String(location?.hash ?? '').replace(/^#/, '')
  for (const [k, v] of new URLSearchParams(hash)) params.set(k, v)
  return params
}

// The auto-enroll request body, or null when required parts are missing.
export function joinRequest(params) {
  const study_id = params.get('study_id')
  let body = null
  if (params.get('PROLIFIC_PID')) {
    body = { study_id, external_id: params.get('PROLIFIC_PID'), source: 'prolific' }
    if (params.get('STUDY_ID'))   body.prolific_study_id   = params.get('STUDY_ID')
    if (params.get('SESSION_ID')) body.prolific_session_id = params.get('SESSION_ID')
  } else if (params.get('id')) {
    body = { study_id, external_id: params.get('id'), source: 'sona' }
  }
  if (!study_id || !body?.external_id) return null
  // Staff test runs: `test=1` marks the new enrollment is_test, so it never
  // counts as a participant (port of the open-join flag, 49f9d93).
  if (params.get('test') === '1') body.test = true
  return body
}

// What the join page shows for auto-enroll's answer. `code: 'already_completed'`
// (since 2026-12-03) is a finished participant clicking the join link again: a
// thank-you, not an error. The page and the function deploy separately, so an
// answer without the code (the older function) falls through to the error view
// with its `error` text, as before, and the newer function still sends `error`
// and status 409 for an older cached page.
export const ALREADY_COMPLETED = 'already_completed'
export const COMPLETED_VIEW = Object.freeze({
  heading: 'Study complete',
  message: 'You have already completed this study. Thank you for taking part!',
})

export function joinOutcome(ok, data) {
  const d = data ?? {}
  if (d.exclusion) return { kind: 'exclusion', message: d.error }
  if (d.code === ALREADY_COMPLETED) return { kind: 'completed' }
  if (!ok || d.error || !d.token) return { kind: 'error', message: d.error ?? 'Enrollment failed. Please contact the study team.' }
  return { kind: 'token', token: d.token }
}
