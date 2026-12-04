// singleShotEntry — auto-enroll's step 6 for a study with no design_graph
// (delivery in_person / online_single): one session or several, each sat once.
// Node-testable with a fake client (singleShotEntry.test.mjs).
//
// A returning participant gets the FIRST session they have not completed, and
// never a completed one again:
//   every session completed         409, "already completed"
//   an open row for that session    reused: the row is asked the gate, set
//                                   'unlocked' and given a fresh link
//   no row for that session         a row is inserted, then the same
//
// Until 2026-12-03 a study with ONE session took a separate "legacy" path that
// inserted a new schedule row and link whenever the participant held no live
// link. A completer who clicked the join link again (their link 'used'), or
// anyone whose 48 h link had lapsed, got a whole new session: consent skipped,
// the task run again, a second data set under a second schedule row. Found in
// the pre-launch review of the BCAT pool study; Study 2a had already seen one
// completer re-run. The multi-session rule (written for the Sense Foraging 2b
// retest, 20261123_sf2b_retest_session.sql) already did the right thing, so
// it now covers one session too.
//
// Re-entry reuses the open row: one person's session is one schedule row, so one
// export label, one seeded item order, and a task that resumes by schedule_id
// (the BCAT step closes a chain that already has a result: the participant sees
// the same end page, never a fresh attempt).
//
// The row is asked the hard gate before any link exists (CLAUDE.md "Hard
// gates"): someone without a completed entry session meets enrollment_full
// once baseline_cap is reached, someone unconsented meets no_consent on a later
// session, a screen-out meets screened_out. Fails closed.
//
// Two requests at once (two tabs opening the join link together) can both find
// no row and both insert one: participant_schedule has no unique key for a
// single-shot row (participant_schedule_one_graph_row_per_slot covers graph rows
// only, study_day NOT NULL), and adding one is a migration. So after its insert
// each request reads the open rows for that session back and keeps the OLDEST
// (created_at, then id): every racer converges on the same row, and a request
// that lost removes its own row, which nothing references yet.
//
// The link converges the same way (2026-12-03, after two tabs in live testing).
// Until then both requests issued a link for the one row and issueLink
// superseded the earlier one, so one tab landed on the soft "link expired" page.
// Now a request first reuses a live link the other has already issued for the
// row; otherwise it issues one without superseding the row's live links
// (issueLink keepRowLinks), reads the row's live links back and keeps the OLDEST,
// expiring its own if that is not it. Both tabs get the same token. (Two tabs
// on one token is what a participant gets by opening their link twice.) The
// account and the enrollment of a NEW participant converge before this, in
// auto-enroll (_shared/joinRace.ts).

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { issueLink } from './issueLink.ts'

export interface EntryResult {
  status: number
  body: { token: string } | { error: string; code?: string }
}

/** Machine-readable code on the "already completed" refusal (2026-12-03): the join
 *  page shows a thank-you for it instead of its error view. `error` stays, so an
 *  older cached page still shows the sentence. */
export const ALREADY_COMPLETED = 'already_completed'

interface ScheduleRow {
  id: string
  study_session_id: string
  status: string
  completed_at: string | null
  created_at: string | null
}

const ROW_COLS = 'id, study_session_id, status, completed_at, created_at'

export const ENTRY_MESSAGES = Object.freeze({
  lookupStudy:   'Failed to look up this study. Please try again.',
  noSessions:    'No sessions are configured for this study yet.',
  lookupOwn:     'Failed to look up your sessions. Please try again.',
  completed:     'You have already completed this study — thank you for taking part!',
  createFailed:  'Failed to create session schedule.',
  gateError:     'Something went wrong. Please try again in a few minutes.',
  full:          'Recruitment for this study is now complete. Thanks for your interest!',
  unavailable:   'This study is not available to you at the moment. Please contact the research team if you have any questions.',
})

const fail = (status: number, error: string): EntryResult => ({ status, body: { error } })

/** Oldest first: created_at, then id. The row every racer keeps. */
function oldest(rows: ScheduleRow[]): ScheduleRow {
  return rows.slice().sort((a, b) =>
    String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')) || a.id.localeCompare(b.id))[0]
}

export async function enterSingleShotStudy(
  admin: SupabaseClient,
  { participantId, studyId, today }: { participantId: string; studyId: string; today: string },
): Promise<EntryResult> {
  const { data: allSessions, error: allSessionsErr } = await admin
    .from('study_sessions')
    .select('id, send_time, link_expires_hours, order_index')
    .eq('study_id', studyId)
    .order('order_index', { ascending: true })
  if (allSessionsErr) return fail(500, ENTRY_MESSAGES.lookupStudy)
  if (!allSessions || allSessions.length === 0) return fail(500, ENTRY_MESSAGES.noSessions)

  const { data: ownRows, error: ownErr } = await admin
    .from('participant_schedule')
    .select(ROW_COLS)
    .eq('participant_id', participantId)
    .eq('study_id', studyId)
    .order('created_at', { ascending: false })
  if (ownErr) return fail(500, ENTRY_MESSAGES.lookupOwn)

  const rows = (ownRows ?? []) as ScheduleRow[]
  const done = new Set(rows.filter((r) => r.status === 'completed' || r.completed_at).map((r) => r.study_session_id))
  const target = allSessions.find((s) => !done.has(s.id))
  if (!target) return { status: 409, body: { error: ENTRY_MESSAGES.completed, code: ALREADY_COMPLETED } }

  let row: ScheduleRow | null = rows.find((r) => r.study_session_id === target.id && !r.completed_at) ?? null
  let created = false
  if (!row) {
    const { data: ins, error: insErr } = await admin
      .from('participant_schedule')
      .insert({
        participant_id:   participantId,
        study_id:         studyId,
        study_session_id: target.id,
        scheduled_date:   today,
        // NOT NULL on participant_schedule. A study session with no send_time
        // used to fail every join here, after the enrollment was created
        // (found on the Sense Foraging draft, 2026-10-09). A single-shot session
        // is never sent, so the value is nominal.
        send_time:        target.send_time ?? '09:00',
        status:           'unlocked',
      })
      .select(ROW_COLS)
      .single()
    if (insErr || !ins) return fail(500, ENTRY_MESSAGES.createFailed)
    row = ins as ScheduleRow
    created = true

    // The race guard (see the header). A failed read keeps this request's own
    // row: no worse than before the guard existed.
    const { data: open, error: openErr } = await admin
      .from('participant_schedule')
      .select(ROW_COLS)
      .eq('participant_id', participantId)
      .eq('study_id', studyId)
      .eq('study_session_id', target.id)
      .is('completed_at', null)
    if (openErr) {
      console.error('auto-enroll: open-row read-back failed:', openErr.message)
    } else if ((open ?? []).length > 1) {
      const keep = oldest(open as ScheduleRow[])
      if (keep.id !== row.id) {
        const { error: delErr } = await admin
          .from('participant_schedule')
          .delete()
          .eq('id', row.id)
          .is('link_id', null)
        if (delErr) console.error('auto-enroll: could not remove a duplicate schedule row:', delErr.message)
        console.warn(`auto-enroll: study ${studyId} session ${target.id}: concurrent join, kept the older schedule row`)
        row = keep
        created = false
      }
    }
  }

  const { data: blockReason, error: gateErr } = await admin
    .rpc('schedule_row_block_reason', { p_schedule_id: row.id })
  if (gateErr) {
    console.error('auto-enroll: gate check failed:', gateErr.message)
    return fail(500, ENTRY_MESSAGES.gateError)
  }
  if (blockReason) {
    // Only a row made by this refused request is closed; a row that already
    // existed is the participant's history and keeps its status.
    if (created) await admin.from('participant_schedule').update({ status: 'blocked' }).eq('id', row.id)
    console.log(`auto-enroll: study ${studyId} session ${target.id} refused: ${blockReason}`)
    return fail(409, blockReason === 'enrollment_full' ? ENTRY_MESSAGES.full : ENTRY_MESSAGES.unavailable)
  }

  if (row.status !== 'unlocked') {
    await admin.from('participant_schedule').update({ status: 'unlocked' }).eq('id', row.id)
  }

  // A live link for this row can only be the other request's (index.ts hands a
  // live link back before step 6): it is this session's link too.
  const already = await liveRowLinks(admin, participantId, studyId, row.id)
  if (already && already.length) return { status: 200, body: { token: oldestLink(already).token } }

  const link = await issueLink(admin, {
    scheduleId:       row.id,
    participantId,
    studyId,
    linkExpiresHours: target.link_expires_hours ?? 48,
    keepRowLinks:     true,
  })

  // The link race guard (see the header). A failed read keeps this request's own link.
  const live = await liveRowLinks(admin, participantId, studyId, row.id)
  const keep = live && live.length ? oldestLink(live) : null
  if (keep && keep.id !== link.id) {
    await admin.from('participant_links')
      .update({ status: 'expired', ended_reason: 'superseded', ended_at: new Date().toISOString() })
      .eq('id', link.id)
    await admin.from('participant_schedule').update({ link_id: keep.id }).eq('id', row.id)
    console.warn(`auto-enroll: study ${studyId} session ${target.id}: concurrent join, kept the older link`)
    return { status: 200, body: { token: keep.token } }
  }
  return { status: 200, body: { token: link.token } }
}

interface LinkRow { id: string; token: string; created_at: string | null }

/** The row's active, unexpired, non-parallel links, or null if the read failed. */
async function liveRowLinks(admin: SupabaseClient, participantId: string, studyId: string, scheduleId: string): Promise<LinkRow[] | null> {
  const { data, error } = await admin
    .from('participant_links')
    .select('id, token, created_at')
    .eq('participant_id', participantId)
    .eq('study_id', studyId)
    .eq('schedule_id', scheduleId)
    .eq('status', 'active')
    .eq('parallel', false)
    .gte('expires_at', new Date().toISOString())
  if (error) {
    console.error('auto-enroll: live link read failed:', error.message)
    return null
  }
  return (data ?? []) as LinkRow[]
}

/** Oldest first: created_at, then id. The link every racer keeps. */
function oldestLink(links: LinkRow[]): LinkRow {
  return links.slice().sort((a, b) =>
    String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')) || a.id.localeCompare(b.id))[0]
}
