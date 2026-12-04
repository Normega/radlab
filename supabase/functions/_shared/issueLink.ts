// issueLink — shared participant_links issuance, used by auto-enroll (via
// materializeSchedule) and send_message. Enforces one live link per
// participant **per study**.

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export interface IssueLinkArgs {
  scheduleId: string
  participantId: string
  studyId: string
  linkExpiresHours?: number | null
  // A parallel link lives alongside the participant's routine links: issuing
  // it supersedes nothing, and no later issue supersedes it. Used only for a
  // hold session being caught up after the sessions that followed it were
  // already scheduled (check_schedule's hold re-send) -- the one case where a
  // participant legitimately has two sessions open at once.
  parallel?: boolean
  // Spare the live links (active and unexpired) of THIS schedule row instead of
  // superseding them. Only auto-enroll's single-shot entry sets it, for two tabs
  // opening the join link at the same moment: the other request may have issued
  // this row's link a moment ago and already handed it to its tab, and
  // superseding it would leave that tab on the "link expired" page. The caller
  // then keeps the oldest live link of the row (singleShotEntry.ts). Links of
  // other rows, and this row's links past expires_at, are superseded as usual.
  keepRowLinks?: boolean
}

/**
 * Issue an active link for a schedule row, closing any other live link for the
 * same participant *in the same study* first, and back-filling
 * participant_schedule.link_id.
 */
export async function issueLink(
  db: SupabaseClient,
  { scheduleId, participantId, studyId, linkExpiresHours, parallel = false, keepRowLinks = false }: IssueLinkArgs,
): Promise<{ id: string; token: string }> {
  // 'expired', not 'revoked'. When this fires, the link it closes is the
  // previous session's, still inside its window and unused — the participant
  // simply missed it. SessionEntry shows 'revoked' as "This link is no longer
  // active. Please contact your researcher.", which is alarming and wrong for
  // an ordinary miss, and sign_in_with_link 403s on it. 'expired' gets the
  // soft landing ("that's completely okay… nothing to make up"), which is the
  // truth. ended_reason keeps the distinction from a real timeout.
  //
  // Scoped to study_id: without it, issuing a link in one study would kill a
  // participant's live link in another study they are concurrently enrolled
  // in. No one has hit that yet (0 participants currently hold active links in
  // 2+ studies) but 1 participant is already enrolled in two.
  //
  // Parallel links are left alone either way (see IssueLinkArgs.parallel).
  const superseded = { status: 'expired', ended_reason: 'superseded', ended_at: new Date().toISOString() }
  if (!parallel && !keepRowLinks) {
    await db
      .from('participant_links')
      .update(superseded)
      .eq('participant_id', participantId)
      .eq('study_id', studyId)
      .eq('status', 'active')
      .eq('parallel', false)
  } else if (!parallel) {
    // keepRowLinks (see IssueLinkArgs): the same links as above, less this
    // row's live ones.
    const { data: live } = await db
      .from('participant_links')
      .select('id, schedule_id, expires_at')
      .eq('participant_id', participantId)
      .eq('study_id', studyId)
      .eq('status', 'active')
      .eq('parallel', false)
    const now = Date.now()
    const stale = (live ?? [])
      .filter((l: { schedule_id: string; expires_at: string }) => l.schedule_id !== scheduleId || Date.parse(l.expires_at) < now)
      .map((l: { id: string }) => l.id)
    if (stale.length) await db.from('participant_links').update(superseded).in('id', stale)
  }

  const expiresAt = new Date()
  expiresAt.setHours(expiresAt.getHours() + (linkExpiresHours ?? 48))

  const { data: link, error: linkErr } = await db
    .from('participant_links')
    .insert({
      schedule_id: scheduleId,
      participant_id: participantId,
      study_id: studyId,
      expires_at: expiresAt.toISOString(),
      status: 'active',
      parallel,
    })
    .select('id, token')
    .single()

  if (linkErr) throw linkErr

  // Status is the caller's concern (auto-enroll's first session stays
  // 'unlocked'; send_message's due row moves to 'link_sent') — only the FK
  // back-fill belongs here.
  await db
    .from('participant_schedule')
    .update({ link_id: link.id })
    .eq('id', scheduleId)

  return link
}
