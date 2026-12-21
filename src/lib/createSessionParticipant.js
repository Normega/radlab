import { supabase } from './supabase'

// A participant and their first session link, made by the create_anonymous_participant Edge Function:
// the study code (studies.study_code_prefix), the SONA ID kept as the study's identity rules say, the
// hard-gate check before any link exists, and is_test for a test participant. The same call as
// "Generate link" on the study page (AnonymousLinkPanel); EnrollmentPanel uses it for studies that run
// only from a session link. Resolves to { token, participantId, studyCode }.
export async function createSessionParticipant({ studyId, sonaId = null, isTest = false }) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Not signed in.')
  const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create_anonymous_participant`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body:    JSON.stringify({ studyId, sonaId, isTest: isTest === true }),
  })
  const body = await resp.json().catch(() => ({}))
  if (!resp.ok || !body.token) throw new Error(body.error ?? `Server error ${resp.status}`)
  return body
}
