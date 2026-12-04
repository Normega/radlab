// joinRace — auto-enroll's account and enrollment steps for a NEW participant,
// safe when two requests for the same person arrive together (two tabs opening
// the join link at the same moment). Node-testable with a fake client
// (joinRace.test.mjs).
//
// Found in live testing of the Sensory Attention Study, 2026-12-03: one tab got a
// session and the other showed "Unable to start session | Database error creating
// new user". Both requests found no enrollment and both called createUser for the
// same deterministic address. The first insert won; the second hit the unique
// address index inside GoTrue, which reports that as a generic "Database error
// creating new user" (500), not as email_exists, so the old fallback (matched on
// "already been registered" / email_exists only) did not catch it and the raw
// message reached the participant.
//
// Now:
//   account     on ANY createUser failure, look the address up
//               (auth_user_id_for_email), with short waits, and carry on as that
//               account. A unique-index conflict is raised only once the other
//               insert has committed, so the first lookup normally finds it; the
//               waits are a margin. Nothing found: a "please reload" message,
//               never the database's text.
//   enrollment  an insert that fails (uq_enrollment_external / uq_enrollment_profile:
//               the other request enrolled first) reads the enrollment back and
//               carries on with it when it is this account's, so there is one
//               enrollment and both requests go on to the schedule step, which
//               converges on one row and one link (singleShotEntry.ts).
//
// The profile row needs nothing: the auth.users trigger inserts it in the same
// transaction as the account, so an account the lookup can see has its profile.

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export const RELOAD_MESSAGE = 'Something went wrong. Please reload this page to try again.'
export const ENROLL_FAILED = 'Enrollment failed. Please contact the study team.'
export const PARTICIPATION_ENDED = 'Your participation in this study has ended.'

const LOOKUP_WAITS_MS = [0, 250, 750]
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

type Sleep = (ms: number) => Promise<void>

/**
 * The auth account for this participant's address: a new one, or the one that
 * already holds it (another study's, or a concurrent request's).
 */
export async function accountForJoin(
  admin: SupabaseClient,
  { email, displayName, waits = LOOKUP_WAITS_MS, sleep = defaultSleep }:
    { email: string; displayName: string; waits?: number[]; sleep?: Sleep },
): Promise<{ id: string; existing: boolean } | { error: string }> {
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password:      crypto.randomUUID(),
    email_confirm: true,
    user_metadata: { display_name: displayName },
  })
  if (!createErr && created?.user?.id) return { id: created.user.id, existing: false }

  // Look up the existing user by address, directly. listUsers() returns one page
  // (50 of ~850 accounts), so an account from another study was "not found" and
  // got a 500 (20260911_participant_auth_lookup.sql).
  for (const wait of waits) {
    if (wait > 0) await sleep(wait)
    const { data: foundId, error: lookupErr } = await admin.rpc('auth_user_id_for_email', { p_email: email })
    if (lookupErr) {
      console.error('auto-enroll: existing account lookup failed:', lookupErr.message)
      continue
    }
    if (foundId) return { id: foundId as string, existing: true }
  }
  console.error('auto-enroll: createUser failed and no existing account was found:',
    createErr?.message ?? 'no user returned')
  return { error: RELOAD_MESSAGE }
}

/**
 * Insert this participant's enrollment, or join the one a concurrent request
 * inserted a moment earlier for the same account.
 */
export async function enrollForJoin(
  admin: SupabaseClient,
  { enrollment, participantId, waits = [0, 250], sleep = defaultSleep }:
    { enrollment: Record<string, unknown> & { study_id: string; external_id: string }; participantId: string; waits?: number[]; sleep?: Sleep },
): Promise<{ ok: true; joined: boolean } | { ok: false; status: number; error: string }> {
  const { error: insErr } = await admin.from('study_enrollments').insert(enrollment)
  if (!insErr) return { ok: true, joined: false }

  for (const wait of waits) {
    if (wait > 0) await sleep(wait)
    const { data: existing, error: readErr } = await admin
      .from('study_enrollments')
      .select('id, profile_id, status')
      .eq('study_id', enrollment.study_id)
      .eq('external_id', enrollment.external_id)
      .maybeSingle()
    if (readErr) {
      console.error('auto-enroll: enrollment read-back failed:', readErr.message)
      continue
    }
    if (!existing) continue
    if (existing.profile_id !== participantId) break
    if (existing.status === 'withdrawn') return { ok: false, status: 409, error: PARTICIPATION_ENDED }
    console.warn(`auto-enroll: study ${enrollment.study_id}: concurrent join, using the enrollment already made`)
    return { ok: true, joined: true }
  }
  console.error('auto-enroll: enrollment insert failed:', insErr.code ?? insErr.message)
  return { ok: false, status: 500, error: ENROLL_FAILED }
}
