// send_message — core email sending primitive.
// Called by check_schedule (cron) or directly for test sends from the admin UI.
//
// POST body: { schedule_id: string, test_override_email?: string,
//              is_reminder?: boolean, final_notice?: 'gate'|'terminal'|'window',
//              hold_resend?: boolean }
// When test_override_email is provided this is a test send — the opt-out check is
// skipped (the hard gates are not),
// recipient is the override address, subject is prefixed with [TEST].
// When is_reminder is true (reminder resends from check_schedule) the copy is
// framed as a follow-up nudge rather than a first-time invitation.
// final_notice is the deadline-anchored last-chance reminder on a critical
// session; check_schedule decides both whether it applies and which kind, since
// that derivation needs the study's design_graph (see _shared/criticalSession.ts).
// A first send whose preceding session went unused additionally leads with a
// short, non-punitive acknowledgment — or, at MAX_ACK_STREAK+ consecutive
// misses, a get-back-on-track note with a formal-withdrawal offer (see
// missedSessionState below).
// hold_resend is check_schedule's daily re-send of a hold session (a baseline
// nobody has completed yet): its link is issued parallel (see issueLink) and the
// copy says the session is still waiting rather than inviting to a new one.
//
// HARD GATES: every send asks schedule_row_block_reason() first (see CLAUDE.md
// "Hard gates"). That database function is the only place that decides whether
// a session may reach a participant; nothing here or in any caller may send
// around it.

import { createClient, SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { Resend } from 'npm:resend'
import { renderEmail } from '../_shared/emailTemplate.ts'
import { gatesFork } from '../_shared/criticalSession.ts'
import { getOrCreateUnsubscribeToken } from '../_shared/unsubscribeToken.ts'
import { issueLink } from '../_shared/issueLink.ts'
import { resolveParticipantEmail } from '../_shared/participantEmail.ts'
import { studyDayPosition, scheduleRank } from '../_shared/studyDayPosition.ts'
import { RESEARCH_REPLY_TO } from '../_shared/replyTo.ts'
import { holdCalendar } from '../_shared/holdCalendar.ts'
import { todayInLabTz } from '../_shared/labDate.ts'
import { loadPhaseOutOfReach, formatPhaseEnd } from '../_shared/phaseReach.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceKey  = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  // Require service-role Bearer (from check_schedule) or a valid lab-member JWT.
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Unauthorized' }, 401)

  if (authHeader !== `Bearer ${serviceKey}`) {
    // Caller JWT path. Deliberately does NOT use SUPABASE_ANON_KEY: that var is
    // deprecated in favour of publishable keys, and the legacy JWT pair it used
    // to hold was revoked 2026-07-30 — when it eventually stops being injected,
    // this path would 401 in a way indistinguishable from an expired session.
    // getUser(jwt) validates the token server-side; the service key is only the
    // apikey for that call, and the role read below is a gate, so reading the
    // true role rather than the RLS-visible one is what we want.
    const auth = createClient(supabaseUrl, serviceKey)
    const token = authHeader.replace(/^Bearer\s+/i, '')
    const { data: { user }, error: authErr } = await auth.auth.getUser(token)
    if (authErr || !user) return json({ error: 'Unauthorized' }, 401)

    const { data: profile } = await auth
      .from('profiles').select('role').eq('id', user.id).single()
    if (!profile || profile.role !== 'lab') return json({ error: 'Forbidden' }, 403)
  }

  try {
    const body = await req.json().catch(() => ({}))
    const { schedule_id, test_override_email, is_reminder, final_notice, hold_resend } = body

    // 1. Validate input
    if (!schedule_id) {
      return json({ error: 'schedule_id is required' }, 400)
    }

    const isTest = !!test_override_email

    // Service role client — bypasses RLS; required for auth.users lookups.
    const db: SupabaseClient = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    })

    // 2. Fetch the schedule row
    const { data: row, error: rowErr } = await db
      .from('participant_schedule')
      .select('id, participant_id, study_id, study_session_id, scheduled_date, send_time, study_day, link_id, status, attempts, hold_resends, resend_note')
      .eq('id', schedule_id)
      .single()

    if (rowErr || !row) {
      return json({ error: 'Schedule row not found' }, 400)
    }

    // A session waiting for its calendar date, or one whose date passed before
    // the participant enrolled, is never sent — whoever asks. The scheduler
    // never selects these rows; this is the backstop for any other caller,
    // since the rule is that an undated placeholder must not fire until a
    // person sets its date (20260911_fixed_date_timepoints.sql).
    if (row.status === 'awaiting_date' || row.status === 'skipped') {
      return json({ error: `Schedule row is ${row.status}; not sendable` }, 409)
    }

    // Link expiry from the compiled session slot. The label rides along for the
    // final notice, which names the session it's about ("your Midpoint
    // Assessment") — the same source renderTerminationEmail names it by.
    let expiresHours = 48
    let sessionLabel: string | null = null
    let sessionDayNumber: number | null = null
    let sessionNodeKey: string | null = null
    if (row.study_session_id) {
      const { data: session } = await db
        .from('study_sessions')
        .select('link_expires_hours, label, day_number, node_key')
        .eq('id', row.study_session_id)
        .single()
      if (session?.link_expires_hours) expiresHours = session.link_expires_hours
      sessionLabel     = session?.label ?? null
      sessionDayNumber = session?.day_number ?? null
      sessionNodeKey   = session?.node_key ?? null
    }

    // ── The participant's own position, NOT the protocol's ───────────────────
    //
    // Which session number the participant is told they are on. Derived in
    // _shared/studyDayPosition.ts, whose header carries the two wrong answers
    // that shipped before it: the date-derived participant_schedule.study_day
    // (inflated by any real-world slippage), and the rank of this session's
    // day_number among the study's distinct day_numbers (canonical, so it
    // disagrees with every participant whose counterbalance drew a non-
    // canonical block order — observed 2026-08-31 as a first email reading
    // "Study Day 10 of 27").
    //
    // Counting the participant's own schedule rows needs all of them, not just
    // the ones already sent: position is a rank within the whole materialized
    // schedule. Bounded by the protocol length (~30 rows), so it is ranked here
    // rather than pushed into a filter the ordering would have to be duplicated
    // in.
    //
    // Rows that were never handed to the participant do not take a slot:
    // 'awaiting_date' has no date yet (and a null date sorts FIRST, which
    // would push every number up by one), and 'skipped' is a calendar date
    // that had passed before they enrolled (20260911_fixed_date_timepoints).
    const { data: ownRows } = await db
      .from('participant_schedule')
      .select('id, scheduled_date, send_time')
      .eq('participant_id', row.participant_id)
      .eq('study_id', row.study_id)
      .not('status', 'in', '(awaiting_date,skipped)')

    const { data: allSessions } = await db
      .from('study_sessions')
      .select('day_number')
      .eq('study_id', row.study_id)
      .not('day_number', 'is', null)

    const { ordinal: dayOrdinal, total: dayTotal } = studyDayPosition({
      studyDayNumbers: (allSessions ?? []).map(s => s.day_number as number),
      position: ownRows ? scheduleRank(ownRows, row.id) : null,
      sessionDayNumber: sessionDayNumber,
    })

    // Per-study custom email subject/body (nullable — null uses default template).
    const { data: study } = await db
      .from('studies')
      .select('email_subject, email_body, reply_to_email, compensation_kind, active, design_graph')
      .eq('id', row.study_id)
      .single()

    const customSubject = study?.email_subject ?? null
    const customBody    = study?.email_body ?? null

    // 3. Fetch participant profile and email
    const { data: profile } = await db
      .from('profiles')
      .select('id, display_name')
      .eq('id', row.participant_id)
      .single()

    const displayName = profile?.display_name ?? ''
    const firstName   = displayName.split(' ')[0] || 'Participant'

    // Prefers study_enrollments.contact_email; falls back to the auth email
    // only when it isn't a synthetic ext-*@participants.radlab.zone address
    // (external enrollments' auth email is undeliverable by construction).
    const participantEmail = await resolveParticipantEmail(db, row.participant_id, row.study_id)

    // 4. Email opt-out check (skipped for test sends). Not gated on
    // consent_date: the first link is emailed at enrollment, before the
    // participant consents at /s/{token}, so requiring consent would block
    // all first sends. No enrollment row => treat as opted in.
    if (!isTest) {
      const { data: enrollment, error: enrollmentErr } = await db
        .from('study_enrollments')
        .select('email_reminders, status')
        .eq('study_id', row.study_id)
        .eq('profile_id', row.participant_id)
        .maybeSingle()
      // A failed read must not count as "opted in" for someone who withdrew.
      if (enrollmentErr) return json({ error: `enrollment lookup failed: ${enrollmentErr.message}` }, 500)

      // Never email a withdrawn participant, or anyone in a study that has been
      // switched off (studies.active = false). check_schedule already filters
      // both; the admin Participants tab's "Send reminder" did not, and a
      // withdrawn person's schedule rows are never closed, so it offered them
      // a fresh link (found 2026-10-03). Enforced here so no caller can.
      if (enrollment?.status === 'withdrawn') {
        return json({ suppressed: true, reason: 'withdrawn' })
      }
      if (study?.active === false) {
        return json({ suppressed: true, reason: 'study_inactive' })
      }

      if (enrollment?.email_reminders === false) {
        return json({ suppressed: true, reason: 'consent_not_given' })
      }
    }

    // The hard gates (20261007_hard_gates.sql): screened out, no consent
    // past the entry session, an earlier gate session (baseline, midpoint)
    // not completed, enrollment full. Decided in the database so that every
    // caller -- the scheduler, the admin "Send reminder", anything added
    // later -- gets the same answer. A failed check sends nothing. Test sends
    // ask too: they carry a real, working link.
    const { data: blockReason, error: gateErr } = await db
      .rpc('schedule_row_block_reason', { p_schedule_id: row.id })
    if (gateErr) return json({ error: `gate check failed: ${gateErr.message}` }, 500)
    if (blockReason) return json({ suppressed: true, reason: blockReason })

    // 4b. Resolve the recipient BEFORE issuing a link. A row with no deliverable
    // address must not mint a link it can never send: the new active link would
    // defer the participant's other rows (check_schedule 2b) for nothing. It is
    // reported as suppressed, not failed: the row stays 'pending' after a failed
    // send (see step 11) and would otherwise be retried on every tick, forever.
    // check_schedule blocks a suppressed row and logs the reason.
    const to = isTest ? test_override_email : participantEmail
    if (!to) {
      if (!isTest) return json({ suppressed: true, reason: 'no_recipient_email' })
      await logMessage(db, row.participant_id, 'failed', isTest, null)
      return json({ success: false, error: 'No recipient email found for participant' })
    }

    // 5. Resolve or create participant link
    let token: string | null = null
    let issuedNewLink = false
    let linkExpiresAt: string | null = null

    if (row.link_id) {
      const { data: existingLink } = await db
        .from('participant_links')
        .select('token, status, expires_at')
        .eq('id', row.link_id)
        .single()

      const stillActive = existingLink?.status === 'active' &&
        (!existingLink.expires_at || new Date(existingLink.expires_at) > new Date())

      if (stillActive) {
        token = existingLink!.token
        linkExpiresAt = existingLink!.expires_at ?? null
      }
    }

    if (!token) {
      // Reusing an expired or revoked token would email a dead link.
      const link = await issueLink(db, {
        scheduleId: row.id,
        participantId: row.participant_id,
        studyId: row.study_id,
        linkExpiresHours: expiresHours,
        parallel: !!hold_resend,
      })
      token = link.token
      issuedNewLink = true
    }

    const siteUrl = Deno.env.get('SITE_URL') ?? 'https://radlab.zone'
    const linkUrl = `${siteUrl}/s/${token}`

    // 6. Generate unsubscribe URL (omitted for test sends). The token is the
    // permanent per-participant/study one — the withdrawal link below reuses it.
    let unsubToken: string | null = null
    let unsubscribeUrl: string | null = null
    if (!isTest) {
      unsubToken = await getOrCreateUnsubscribeToken(db, row.participant_id, row.study_id)
      unsubscribeUrl = `${siteUrl}/unsubscribe/${unsubToken}`
    }

    // For a reminder the link has already been alive a while, so its remaining
    // lifetime is shorter than the session's full expiry window. Show whole
    // hours REMAINING, rounded down so we never promise more time than is
    // actually left. First sends (and the rare case where we lack the link's
    // expires_at) keep the full window, which is accurate at issue time.
    // Load-bearing for the final notice, whose whole point is the countdown —
    // and where the floor keeps "about 12 hours" from ever overstating.
    let displayExpiresHours = expiresHours
    if ((is_reminder || final_notice) && linkExpiresAt) {
      const remainingHours = Math.floor((new Date(linkExpiresAt).getTime() - Date.now()) / 3_600_000)
      displayExpiresHours = Math.max(1, remainingHours)
    }

    // Acknowledge a previous session the participant didn't get to, on the
    // email that gives them the next one. Skipped for test sends (no real
    // history to reason about) and for reminders (renderEmail's reminder
    // lead-in takes precedence — see MISSED_INTRO there).
    const missState: MissState = !isTest && !is_reminder && !final_notice
      ? await missedSessionState(db, row)
      : 'none'
    const afterMissed = missState === 'ack'
    const lapsed = missState === 'lapsed'

    // Only on an email that already speaks to a miss: once the phase's
    // enforcing adherence rule can't be met, that email's "nothing to make up"
    // would be false (see phaseReach.ts). Copy only; enforcement is unchanged.
    const outOfReach = afterMissed || lapsed
      ? await loadPhaseOutOfReach(db, row, study?.design_graph)
      : null

    // The assessment a participant below an 'assess_then_withdraw' check still
    // sits (Liliana's midpoint, 2026-10-14). Its ordinary copy -- "you're
    // halfway", and the final notice's "miss this and you're withdrawn" --
    // would be false for them: they stop after it either way. They are told
    // that, and asked to complete it anyway; it counts toward compensation.
    // The same SQL rule the materializer and MidpointStep read. Copy only: a
    // failed lookup falls back to the ordinary copy and never blocks the send.
    let assessOnly: { min_required: number; of_total: number } | null = null
    if (sessionNodeKey && study?.design_graph && gatesFork(study.design_graph, sessionNodeKey)) {
      const { data: ao, error: aoErr } = await db.rpc('adherence_assess_only', {
        p_participant: row.participant_id, p_study: row.study_id,
      })
      if (aoErr) console.warn('assess-only lookup failed (ordinary copy used):', aoErr.message)
      else if (ao) assessOnly = { min_required: ao.min_required, of_total: ao.of_total }
    }

    // The withdrawal offer that rides the lapsed (and out-of-reach) email.
    // Reuses the permanent per-participant/study token the unsubscribe link is
    // built from — the route decides the action, and /withdraw requires an
    // explicit confirm click before anything changes (safe against link-scanner
    // prefetch).
    const withdrawUrl = (lapsed || outOfReach) && unsubToken ? `${siteUrl}/withdraw/${unsubToken}` : null

    // Response rate so far — on reminders and on the email that follows a
    // missed session (single miss or lapsed streak), i.e. only where the
    // participant has lapsed and we're already writing about it. Never on a
    // plain first send: there the number changes nothing and reads as a
    // running score. Only computed once there's enough history for it to mean
    // anything (see checkInProgress). It also selects the missed-session
    // lead-in, so a low rate doesn't get told the miss was "occasional" (see
    // LOW_RATE_PCT in emailTemplate.ts).
    // Never computed for a final notice — renderEmail suppresses the line there
    // anyway, so the query would be pure waste on the one send that is timing-
    // critical (it fires within a 12 h deadline window).
    const progress = !isTest && !final_notice && (is_reminder || afterMissed || lapsed)
      ? await checkInProgress(db, row)
      : null

    // 7. Render email (subject + HTML + plain text)
    const { subject, html, text } = renderEmail({
      first_name:      firstName,
      // The participant's own position (see the derivation above). Falls back
      // to the elapsed counter only when neither their schedule nor a compiled
      // day map could be read, so single-shot studies behave exactly as before.
      study_day:       dayOrdinal ?? row.study_day,
      study_day_total: dayTotal,
      link_url:        linkUrl,
      expires_hours:   displayExpiresHours,
      custom_subject:  customSubject,
      custom_body:     customBody,
      unsubscribe_url: unsubscribeUrl,
      is_test:         isTest,
      is_reminder:     !!is_reminder,
      after_missed:    afterMissed,
      lapsed,
      phase_out_of_reach: outOfReach
        ? { min_required: outOfReach.minRequired, of_total: outOfReach.ofTotal, ends: formatPhaseEnd(outOfReach.endDate), assess_first: outOfReach.assessFirst }
        : null,
      withdraw_url:    withdrawUrl,
      final_notice:    final_notice ?? null,
      // told_out: their row records that they were reinstated after a
      // termination email (20261014_liliana3_reinstate_for_midpoint), so the
      // copy may say we told them. Without that fact it never claims we did.
      assess_only_checkin: assessOnly
        ? { ...assessOnly, told_out: row.resend_note === 'reinstated_after_termination' }
        : null,
      compensation:    study?.compensation_kind === 'pay' ? 'pay' : 'credit',
      session_label:   sessionLabel,
      progress,
      // A catch-up for someone already past this session gets the apology;
      // any other re-send of a held session says it is still waiting.
      baseline_hold:   row.resend_note === 'baseline_catchup' ? 'catchup'
        : (hold_resend || (row.hold_resends ?? 0) > 0) ? 'repeat'
        : null,
      // A fixed calendar changes what the repeat copy can truthfully say.
      hold_calendar:   holdCalendar(study?.design_graph, todayInLabTz()),
    })

    // Warn if any template variables remain unresolved after substitution
    for (const [label, content] of [['subject', subject], ['text', text]] as const) {
      const unresolved = content.match(/\{\{[^}]+\}\}/g)
      if (unresolved) console.warn(`Unresolved template variables in ${label}:`, unresolved)
    }

    // 8. Send via Resend
    const resend    = new Resend(Deno.env.get('RESEND_API_KEY'))
    const fromEmail = Deno.env.get('FROM_EMAIL') ?? 'research@radlab.zone'

    const { data: sendData, error: sendErr } = await resend.emails.send({
      from: fromEmail,
      // camelCase: the SDK maps replyTo -> reply_to on the wire and drops
      // unrecognised keys silently. See _shared/replyTo.ts.
      // Per study when set (Liliana Study 3 -> Liliana, 2026-10-01).
      replyTo: study?.reply_to_email || RESEARCH_REPLY_TO,
      to,
      subject,
      html,
      text,
    })

    const sendStatus = sendErr ? 'failed' : 'sent'

    // 9. Log the send attempt. Final notices get their own kind: they are the
    // only session email that names a consequence, so "did this participant
    // actually receive their warning before being withdrawn?" has to be
    // answerable from message_log alone.
    await logMessage(db, row.participant_id, sendStatus, isTest, null, final_notice ? 'final_notice' : 'session_link')

    // 10. Return result
    if (sendErr) {
      console.error('Resend error:', sendErr)
      return json({ success: false, error: sendErr.message })
    }

    // 11. Only now is the row 'link_sent'. This used to happen at link issue,
    // before the send: a Resend error then left the row 'link_sent' with
    // attempts=0 and last_sent_at NULL, so it was never retried (the scheduler
    // reads only 'pending'), never reminded (the reminder pass needs
    // last_sent_at), and step 0b marked it 'missed' the next day. On a gating
    // session that miss can trigger adherence withdrawal for a participant who
    // was never emailed. A failed send now leaves the row 'pending' with its
    // link, and the next tick retries with the same token.
    if (issuedNewLink || row.status === 'pending') {
      const { error: statusErr } = await db
        .from('participant_schedule')
        .update({ status: 'link_sent' })
        .eq('id', row.id)
      if (statusErr) console.error(`link_sent update failed for row ${row.id}:`, statusErr.message)
    }

    return json({ success: true, message_id: sendData?.id, recipient: to })

  } catch (err) {
    console.error('send_message unexpected error:', err)
    const msg = err instanceof Error ? err.message : 'Unexpected error'
    return json({ error: msg }, 500)
  }
})

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Rows are ordered by the (date, time) pair, which Postgres can't compare as a
 *  tuple over PostgREST — same lexicographic key trick as check_schedule. */
function scheduleKey(date: string, time: string | null): string {
  return `${date}T${time ?? '00:00:00'}`
}

// Beyond this many consecutive misses, stop the warm single-miss ack. Someone
// who has missed four in a row has disengaged, and a warm "no problem" on every
// email starts to read as tone-deaf rather than kind. Instead of falling back
// to generic copy (which read as the system not noticing), that case now gets
// the lapsed tier: a plain get-back-on-track note plus a formal-withdrawal
// offer (see LAPSED_INTRO in emailTemplate.ts and the /withdraw page).
const MAX_ACK_STREAK = 4

// What the immediately-preceding schedule rows say about this send:
//   'none'   — previous session wasn't a miss (or there's no history)
//   'ack'    — previous session was missed, streak below MAX_ACK_STREAK:
//              lead with the warm single-miss acknowledgment
//   'lapsed' — MAX_ACK_STREAK+ consecutive misses: lead with the
//              get-back-on-track + withdrawal-offer copy
type MissState = 'none' | 'ack' | 'lapsed'

/**
 * Whether the session immediately before this one closed unused — i.e. the
 * participant was emailed a link (attempts >= 1), never completed it, and its
 * window has since closed — and if so, whether the miss streak is short enough
 * for the warm ack ('ack') or long enough for the withdrawal offer ('lapsed').
 *
 * A miss is defined by the CLOSED WINDOW, not by status === 'missed'. The
 * 'missed' label is only applied by check_schedule step 0b, which considers
 * rows with scheduled_date < today — so in a several-times-a-day study an
 * intra-day miss keeps a non-terminal 'link_sent' status until the next day.
 * Keying off the label meant the 20:00 email never acknowledged a missed 14:00
 * (observed live 2026-07-25), which is exactly the case this feature exists
 * for. A dead link is the reliable signal in both cases.
 *
 * Deliberately the *immediately* preceding row, so a miss is only acknowledged
 * on the very next email: if they've completed anything since, that completion
 * is the preceding row and nothing is said. Rows that were never emailed
 * (system-blocked, or 'unlocked' first sessions the cron never sends) are
 * excluded by the attempts check — apologizing for a link the participant never
 * received would only confuse them. A row whose link is still live isn't a miss
 * yet: the participant can still do it, and the reminder pass covers that.
 */
async function missedSessionState(
  db: SupabaseClient,
  row: { id: string; participant_id: string; study_id: string; scheduled_date: string; send_time: string | null },
): Promise<MissState> {
  const { data, error } = await db
    .from('participant_schedule')
    .select('id, scheduled_date, send_time, status, attempts')
    .eq('participant_id', row.participant_id)
    .eq('study_id', row.study_id)
    .neq('id', row.id)
    .lte('scheduled_date', row.scheduled_date)
    .order('scheduled_date', { ascending: false })
    .order('send_time', { ascending: false })
    .limit(MAX_ACK_STREAK + 4)

  if (error) {
    console.warn('missed-session lookup failed:', error.message)
    return 'none'
  }

  // The date-only filter above keeps same-day siblings scheduled later than
  // this row (3-check-ins-a-day studies), so drop them by full key.
  const thisKey = scheduleKey(row.scheduled_date, row.send_time)
  const prior = (data ?? []).filter((r) => scheduleKey(r.scheduled_date, r.send_time) < thisKey)
  if (prior.length === 0) return 'none'

  // Which of those rows still have an openable link? Same liveness test as the
  // link reuse check above — status 'active' and not past expires_at.
  const { data: priorLinks, error: linkErr } = await db
    .from('participant_links')
    .select('schedule_id, status, expires_at')
    .in('schedule_id', prior.map((r) => r.id))

  if (linkErr) {
    console.warn('missed-session link lookup failed:', linkErr.message)
    return 'none'
  }

  const nowMs = Date.now()
  const stillOpen = new Set(
    (priorLinks ?? [])
      .filter((l) => l.status === 'active' && (!l.expires_at || new Date(l.expires_at).getTime() > nowMs))
      .map((l) => l.schedule_id),
  )

  const isMiss = (r: { id: string; status: string; attempts: number | null }) =>
    r.status !== 'completed' && (r.attempts ?? 0) >= 1 && !stillOpen.has(r.id)

  if (!isMiss(prior[0])) return 'none'

  let streak = 0
  for (const r of prior) {
    if (!isMiss(r)) break
    streak++
  }
  if (streak < MAX_ACK_STREAK) return 'ack'

  // The lapsed offer rides only the FIRST emailed send of a day. Repeating
  // "are we wasting each other's time" three times a day turns a reality
  // check into pestering. Later sends that day fall back to generic copy —
  // not the warm ack, which the streak has already outgrown. Note the guard
  // is positional, not "was it offered": if the streak crosses MAX_ACK_STREAK
  // mid-day, the day's earlier sends carried the ack, not the offer, and the
  // first offer still waits for the next day's first send — a few hours'
  // delay, accepted for the simpler rule. A suppressed/blocked same-day row
  // (attempts 0) doesn't count: no email went out.
  const offeredToday = prior.some(
    (r) => r.scheduled_date === row.scheduled_date && (r.attempts ?? 0) >= 1,
  )
  return offeredToday ? 'none' : 'lapsed'
}

// Below this many closed check-ins the number is noise, and worse than noise
// early on: someone who misses their first would read "0 out of 1 (0%)" at
// exactly the moment a nudge should be encouraging.
const MIN_PROGRESS_SESSIONS = 3

/**
 * The participant's response rate over check-ins that have already closed.
 *
 * Denominator = prior rows that were actually emailed (`attempts >= 1`), so
 * system-blocked and never-sent rows can't score anyone down for something they
 * were never asked to do. It excludes the row this email is about, whose window
 * is still open on a reminder by construction.
 *
 * No link-liveness check is needed here, unlike followsMissedSession: issueLink
 * revokes every other active link when it issues one, so at most one link is
 * live at a time and it is this row's. Any *prior* row is therefore closed
 * already, and its status alone settles whether it was answered.
 *
 * Returns null below MIN_PROGRESS_SESSIONS — the caller omits the line entirely
 * rather than rendering a number built on one or two data points.
 *
 * NOTE: "responded to" here means the schedule row reached 'completed'. That is
 * the display-side twin of the enforcement counter, which is still unsettled
 * (docs/markdowns/adherence_copy_linkage_scope.md §2.6/§2.8 — the two candidate
 * definitions disagree for 3 of 17 live participants). This deliberately does
 * NOT try to match the enforcement rule: it makes no claim about standing, so
 * it only has to be an honest description of the schedule. If a threshold is
 * ever stated alongside it, the two must be reconciled first.
 */
async function checkInProgress(
  db: SupabaseClient,
  row: { id: string; participant_id: string; study_id: string; scheduled_date: string; send_time: string | null },
): Promise<{ completed: number; total: number; pct: number } | null> {
  const { data, error } = await db
    .from('participant_schedule')
    .select('scheduled_date, send_time, status, attempts')
    .eq('participant_id', row.participant_id)
    .eq('study_id', row.study_id)
    .neq('id', row.id)
    .gte('attempts', 1)
    .lte('scheduled_date', row.scheduled_date)

  if (error) {
    console.warn('check-in progress lookup failed:', error.message)
    return null
  }

  // Date-only filter above still admits same-day siblings scheduled later than
  // this row (several-check-ins-a-day studies) — drop them by full key.
  const thisKey = scheduleKey(row.scheduled_date, row.send_time)
  const prior = (data ?? []).filter((r) => scheduleKey(r.scheduled_date, r.send_time) < thisKey)

  const total = prior.length
  if (total < MIN_PROGRESS_SESSIONS) return null

  const completed = prior.filter((r) => r.status === 'completed').length
  return { completed, total, pct: Math.round((completed / total) * 100) }
}

async function logMessage(
  db: SupabaseClient,
  participantId: string,
  status: string,
  isTest: boolean,
  suppressedReason: string | null,
  kind: 'session_link' | 'final_notice' = 'session_link',
) {
  const { error } = await db.from('message_log').insert({
    participant_id: participantId,
    sent_at: new Date().toISOString(),
    channel: 'email',
    status,
    is_test: isTest,
    suppressed_reason: suppressedReason,
    kind,
  })
  if (error) console.error('Failed to write message_log:', error.message)
}
