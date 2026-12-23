import { supabase } from './supabase'

/**
 * generateSchedule(participantId, studyId, enrollmentDate)
 *
 * Reads study_sessions for the study, sorted by day_number asc.
 * Creates one participant_schedule row per study_session.
 * Day 1 row: scheduled_date = enrollmentDate (as date string).
 * All other rows: scheduled_date = null (filled in when prior session completes).
 * Returns array of inserted row ids.
 */
export async function generateSchedule(participantId, studyId, enrollmentDate) {
  const { data: sessions, error } = await supabase
    .from('study_sessions')
    .select('id, day_number, send_time, link_expires_hours, order_index')
    .eq('study_id', studyId)
    .order('day_number', { ascending: true })
  if (error) throw error
  if (!sessions?.length) return []

  const enrollDate = typeof enrollmentDate === 'string'
    ? enrollmentDate
    : enrollmentDate.toISOString().slice(0, 10)

  const rows = sessions.map((s, i) => ({
    participant_id:   participantId,
    study_id:         studyId,
    study_session_id: s.id,
    scheduled_date:   i === 0 ? enrollDate : null,
    send_time:        s.send_time,
    status:           'pending',
  }))

  const { data, error: insertErr } = await supabase
    .from('participant_schedule')
    .insert(rows)
    .select('id')
  if (insertErr) throw insertErr
  return data.map(r => r.id)
}

/**
 * advanceSchedule(participantId, studyId, completedScheduleId)
 *
 * Called when a participant completes a session.
 * Finds the next study_session by day_number and sets its scheduled_date
 * based on the day offset from the just-completed session's completion date.
 */
export async function advanceSchedule(participantId, studyId, completedScheduleId) {
  const { data: completedRow, error: rowErr } = await supabase
    .from('participant_schedule')
    .select('study_session_id, completed_at')
    .eq('id', completedScheduleId)
    .single()
  if (rowErr) throw rowErr

  const { data: completedSession, error: sessErr } = await supabase
    .from('study_sessions')
    .select('day_number')
    .eq('id', completedRow.study_session_id)
    .single()
  if (sessErr) throw sessErr

  const { data: nextScheduleRow, error: nextRowErr } = await supabase
    .from('participant_schedule')
    .select('id, study_sessions(day_number)')
    .eq('participant_id', participantId)
    .eq('study_id', studyId)
    .eq('status', 'pending')
    .is('scheduled_date', null)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (nextRowErr) throw nextRowErr
  if (!nextScheduleRow) return

  const completedAt = new Date(completedRow.completed_at)
  const dayOffset = (nextScheduleRow.study_sessions?.day_number ?? 1) - completedSession.day_number
  const nextDate = new Date(completedAt)
  nextDate.setDate(nextDate.getDate() + dayOffset)
  const scheduledDate = nextDate.toISOString().slice(0, 10)

  const { error: updateErr } = await supabase
    .from('participant_schedule')
    .update({ scheduled_date: scheduledDate })
    .eq('id', nextScheduleRow.id)
  if (updateErr) throw updateErr
}

/**
 * issueLink(scheduleRowId)
 *
 * The admin schedule table's "Issue link". The link itself is made in the
 * database by admin_session_link(), which asks the hard gate first (CLAUDE.md
 * "Hard gates") and raises, making nothing, when the session is closed. Only
 * then are the participant's other links in this study closed, so a refusal
 * never costs them the one they were using. Returns the link token.
 */
export async function issueLink(scheduleRowId) {
  const { data: made, error: linkErr } = await supabase
    .rpc('admin_session_link', { p_schedule_id: scheduleRowId })
  if (linkErr) throw linkErr

  const { data: schedRow, error: schedErr } = await supabase
    .from('participant_schedule')
    .select('participant_id, study_id')
    .eq('id', scheduleRowId)
    .single()
  if (schedErr) throw schedErr

  // 'expired' rather than 'revoked': the session being closed is one the
  // participant missed, not one a person cancelled. Parallel links are left
  // alone. Both match _shared/issueLink.ts.
  const { error: closeErr } = await supabase
    .from('participant_links')
    .update({
      status:       'expired',
      ended_reason: 'superseded',
      ended_at:     new Date().toISOString(),
    })
    .eq('participant_id', schedRow.participant_id)
    .eq('study_id', schedRow.study_id)
    .eq('status', 'active')
    .eq('parallel', false)
    .neq('schedule_id', scheduleRowId)
  if (closeErr) throw new Error(`The link was made, but an earlier one is still open: ${closeErr.message}`)

  return made.token
}
