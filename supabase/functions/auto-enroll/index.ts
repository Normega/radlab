// auto-enroll — creates a participant account and session link for SONA / Prolific participants.
//
// No Authorization header needed; called unauthenticated from the study join page.
// Uses the service role key internally.
//
// POST body: { study_id, external_id, source: 'sona'|'prolific', prolific_study_id?, prolific_session_id?, test? }
// `test: true` marks a NEW enrollment is_test (staff runs; the join page sends it
// for `test=1` on the link). A study with separate_external_identity never
// stores external_id outside external_identities (see _shared/externalIdentity.ts).
// Returns:   { token } | { error } | { error, exclusion: { can_email } } (409, see findExclusionConflict)
//            | { error, code: 'already_completed' } (409: every session done; the join page shows a thank-you)
//            | { error, code: 'link_emailed', email_hint } (409: a multi-day SONA participant came back on a
//              browser we don't know; `reentry_keys` in the request is how a known one says so. _shared/sonaReentry.ts)
//
// With action: 'send_exclusion_withdraw_link' and the same three fields, emails
// the withdrawal link for the study that blocked the join instead.
// Returns { status: 'sent' | 'already_sent' } | { error }.

import { createClient, SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { baselineTimeOfDay, materializeSchedule } from '../_shared/materializeSchedule.ts'
import type { Graph } from '../_shared/materializeSchedule.ts'
import { processAdherenceWithdrawal } from '../_shared/processAdherenceWithdrawal.ts'
import { todayInLabTz } from '../_shared/labDate.ts'
import { isPlaceholderExternalId, normalizeExternalId } from '../_shared/externalIdGuard.ts'
import { surrogateFor } from '../_shared/externalIdentity.ts'
import { PRIOR_STUDY_MESSAGE, tookPriorStudy } from '../_shared/priorStudy.ts'
import { hashClientIp } from '../_shared/clientIp.ts'
import { issueLink } from '../_shared/issueLink.ts'
import { enterSingleShotStudy, ALREADY_COMPLETED } from '../_shared/singleShotEntry.ts'
import { accountForJoin, enrollForJoin } from '../_shared/joinRace.ts'
import { answerWithLink, presentedKeys } from '../_shared/sonaReentry.ts'
import { getOrCreateUnsubscribeToken } from '../_shared/unsubscribeToken.ts'
import { resolveParticipantEmail } from '../_shared/participantEmail.ts'
import { renderExclusionWithdrawEmail } from '../_shared/exclusionWithdrawEmail.ts'
import { RESEARCH_REPLY_TO } from '../_shared/replyTo.ts'
import { Resend } from 'npm:resend'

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

// ── Exclusion groups ──────────────────────────────────────────────────────────
// Studies sharing a non-null studies.exclusion_group must not run concurrently
// for one participant (20260924_study_exclusion_group.sql). Found 2026-09-24: a
// SONA participant joined Zerin and Liliana Study 3 24 minutes apart, and the
// first study's open link starved the second of three days of sessions.
//
// The same SONA id is the same person across studies, so the enrollment rows
// are matched on external_id + external_source -- no account lookup needed.
//
// Only ACTIVE participation blocks: consented, enrolled/in_progress, not
// screened out on the latest attempt, and with a session still to come. A screen-out stays 'enrolled' on purpose
// (the staff retake route needs it), so a status-only check would turn away
// exactly the people who failed one study's screener and are eligible for the
// other -- which on 2026-09-24 was every one of the 12 people in both studies.

interface ExclusionConflict {
  profileId: string
  studyId: string
  studyName: string
}

async function findExclusionConflict(
  admin: SupabaseClient,
  study: { id: string; exclusion_group: string | null },
  externalId: string,
  source: string,
): Promise<ExclusionConflict | null> {
  if (!study.exclusion_group) return null

  const { data: rows, error } = await admin
    .from('study_enrollments')
    .select('profile_id, study_id, studies!inner(name, active, exclusion_group)')
    .eq('external_id', externalId)
    .eq('external_source', source)
    .neq('study_id', study.id)
    .in('status', ['enrolled', 'in_progress'])
    .not('consent_date', 'is', null)
    .eq('studies.exclusion_group', study.exclusion_group)
    .eq('studies.active', true)

  // Fail open, like the rate limiter: a lookup error must never stand between
  // a participant and a study.
  if (error) {
    console.error('auto-enroll: exclusion lookup failed -- allowing through:', error.message)
    return null
  }

  for (const r of rows ?? []) {
    if (!r.profile_id) continue
    const { data: latest } = await admin
      .from('screener_results')
      .select('phase1_passed, phase2_passed')
      .eq('participant_id', r.profile_id)
      .eq('study_id', r.study_id)
      .is('resubmission_of', null)
      .order('screened_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (latest && (latest.phase1_passed === false || latest.phase2_passed === false)) continue

    // Nothing left to sit means nothing to run concurrently with. Enrollment
    // status alone overstates this: on 2026-09-24 four Zerin participants from
    // July were still 'enrolled' with no session left to send.
    const { count: open } = await admin
      .from('participant_schedule')
      .select('id', { count: 'exact', head: true })
      .eq('participant_id', r.profile_id)
      .eq('study_id', r.study_id)
      .in('status', ['pending', 'link_sent', 'unlocked'])
    if (!open) continue

    const st = r.studies as unknown as { name: string }
    return { profileId: r.profile_id, studyId: r.study_id, studyName: st.name }
  }
  return null
}

// Participant-facing refusal. Deliberately does not name the other study: the
// SONA id arrives on the URL, so this response goes to whoever typed it. The
// study is named in the email, which only reaches the participant's own inbox.
const EXCLUSION_MESSAGE =
  "You're currently taking part in another of our multi-week studies. These run one at a time, " +
  'so to join this one you first need to withdraw from the other.'

// At most one withdrawal-link email per participant per window, so the button
// cannot be used to flood someone's inbox by typing their SONA id.
const EXCLUSION_EMAIL_WINDOW_MIN = 10

// ── Rate limiting ─────────────────────────────────────────────────────────────
// `enrollment_attempts` was created for this in 20260617_external_enrollment.sql
// and then never wired up — the table sat empty for six weeks while this
// endpoint stayed open (found 2026-07-30).
//
// The exposure is real: `external_id` comes straight off the join URL
// (`PROLIFIC_PID` / `id`), so anyone holding the link can vary it and mint a
// participant account, enrollment and materialized schedule per request.
// Repeating the SAME id is already harmless — that path returns the existing
// link — so only brand-new accounts are throttled, and a participant reloading
// their own link is never told to wait.
//
// Limits are env-tunable; defaults are one new account per IP per 60s.
const RATE_MAX      = Number(Deno.env.get('ENROLL_RATE_MAX')      ?? '1')
const RATE_WINDOW_S = Number(Deno.env.get('ENROLL_RATE_WINDOW_S') ?? '60')

// Re-entry lookups (2026-09-28). The same-id path above is harmless to the
// participant but not to anyone else: it hands back the enrollment's live link,
// so walking short numeric SONA ids against a join URL collected other
// people's sessions. Every lookup, hit or miss, now counts. The cap is loose
// on purpose: a campus network puts many students behind one address, and a
// real participant reloads their own link a handful of times at most. At the
// default it still slows a prober to about two ids a minute per address.
const LOOKUP_MAX      = Number(Deno.env.get('ENROLL_LOOKUP_MAX')      ?? '20')
const LOOKUP_WINDOW_S = Number(Deno.env.get('ENROLL_LOOKUP_WINDOW_S') ?? '600')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    const { study_id, external_id: platformId, source, prolific_study_id, prolific_session_id, action, test, reentry_keys } =
      await req.json()
    // Reassigned to a surrogate for separate-identity studies (1a), so that
    // nothing below can write the platform id anywhere. Trimmed first
    // (_shared/externalIdGuard.ts), before any lookup or insert: `id=12345%20`
    // is the same participant as `id=12345`. Case is left as it arrives.
    let external_id: string = normalizeExternalId(platformId)

    if (!study_id || !external_id || !source) {
      return json({ error: 'Missing required fields: study_id, external_id, source.' }, 400)
    }

    // An unsubstituted platform placeholder is not an id. Accepting one put every
    // participant who arrived that way into a single shared enrollment -- see
    // _shared/externalIdGuard.ts. Checked before anything touches the database,
    // so a misconfigured link creates nothing.
    if (isPlaceholderExternalId(external_id)) {
      console.warn('auto-enroll: refused placeholder external_id for study ' + study_id)
      return json({
        error: 'This study link is missing your participant ID. Please go back to the recruitment site and open the study from there. If this keeps happening, contact the study team.',
      }, 400)
    }

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    // 1. Verify the study exists and permits external enrollment from this source.
    const { data: study, error: studyErr } = await admin
      .from('studies')
      .select('id, active, allow_external_enrollment, external_enrollment_source, design_graph, exclusion_group, separate_external_identity, excludes_study_ids')
      .eq('id', study_id)
      .single()

    if (studyErr || !study) return json({ error: 'Study not found.' }, 404)

    // `studies.active` was decorative until 2026-08-18 — nothing read it but an
    // admin dashboard counter — so a study Norm believed he had archived kept
    // accepting joins. Someone enrolled in a superseded dry-run study the
    // morning it was found. Checked before allow_external_enrollment so the
    // clearer message wins.
    if (study.active === false) {
      return json({ error: 'This study is no longer accepting participants.' }, 403)
    }

    if (!study.allow_external_enrollment) {
      return json({ error: 'This study is not open for external enrollment.' }, 403)
    }

    const src: string = study.external_enrollment_source
    if (src !== 'both' && src !== source) {
      return json({ error: 'This study does not accept enrollments from this platform.' }, 403)
    }

    // 1. Lookup rate limit (see LOOKUP_MAX). Before anything reads or writes
    //    under the id, including the withdrawal-link request below, so a hit and
    //    a miss are indistinguishable once limited. Fail-open.
    const ipHash = await hashClientIp(req)
    if (ipHash) {
      const since = new Date(Date.now() - LOOKUP_WINDOW_S * 1000).toISOString()
      const { count, error: lookupErr } = await admin
        .from('enrollment_attempts')
        .select('id', { count: 'exact', head: true })
        .eq('study_id', study_id)
        .eq('ip_hash', ipHash)
        .eq('kind', 'lookup')
        .gte('attempted_at', since)
      if (lookupErr) {
        console.error('enrollment_attempts lookup count failed — allowing through:', lookupErr.message)
      } else if ((count ?? 0) >= LOOKUP_MAX) {
        console.warn(`auto-enroll lookup limited: study ${study_id}, ${count} lookups in ${LOOKUP_WINDOW_S}s`)
        return json({
          error: 'Too many attempts from this connection. Please wait a few minutes and try again.',
        }, 429)
      } else {
        const { error: insErr } = await admin
          .from('enrollment_attempts')
          .insert({ study_id, ip_hash: ipHash, kind: 'lookup' })
        if (insErr) console.error('enrollment_attempts lookup insert failed:', insErr.message)
      }
    }

    // 1a. Separate external identity (20261009_external_identities.sql). The
    //     platform id is kept in external_identities and nowhere else; from here
    //     on every lookup, the auth email, the display name, the enrollment and
    //     every log line see only the surrogate. A lookup error refuses the join
    //     rather than fall back to storing the id. Exclusion groups match on
    //     external_id, so they cannot span separate-identity studies.
    const platform_id = external_id   // for the earlier-study check only, never written
    if (study.separate_external_identity) {
      const surrogate = await surrogateFor(admin, study_id, external_id)
      if (!surrogate) return json({ error: 'Enrollment failed. Please contact the study team.' }, 500)
      external_id = surrogate
    }

    // 1b. Withdrawal-link request from the exclusion refusal page. Recomputes the
    //     conflict server-side, so it can only ever send the link for the study
    //     that actually blocked this join, and only to that enrollment's own
    //     contact email.
    if (action === 'send_exclusion_withdraw_link') {
      const conflict = await findExclusionConflict(admin, study, external_id, source)
      if (!conflict) {
        return json({ error: 'There is nothing to withdraw from. Please go back to SONA and open the study again.' }, 409)
      }

      const since = new Date(Date.now() - EXCLUSION_EMAIL_WINDOW_MIN * 60 * 1000).toISOString()
      const { count: recent } = await admin
        .from('message_log')
        .select('id', { count: 'exact', head: true })
        .eq('participant_id', conflict.profileId)
        .eq('kind', 'exclusion_withdraw_link')
        .eq('status', 'sent')
        .gte('sent_at', since)
      if ((recent ?? 0) > 0) return json({ status: 'already_sent' })

      const to = await resolveParticipantEmail(admin, conflict.profileId, conflict.studyId)
      if (!to) {
        return json({ error: `We don't have an email address on file for you. Please write to ${RESEARCH_REPLY_TO} with your SONA ID.` }, 422)
      }

      const token   = await getOrCreateUnsubscribeToken(admin, conflict.profileId, conflict.studyId)
      const siteUrl = Deno.env.get('SITE_URL') ?? 'https://radlab.zone'
      const mail    = renderExclusionWithdrawEmail({
        current_study_name: conflict.studyName,
        withdraw_url:       `${siteUrl}/withdraw/${token}`,
        contact_email:      RESEARCH_REPLY_TO,
      })

      const resend = new Resend(Deno.env.get('RESEND_API_KEY')!)
      const { error: sendErr } = await resend.emails.send({
        from:    Deno.env.get('FROM_EMAIL') ?? 'RADlab <research@radlab.zone>',
        to,
        replyTo: RESEARCH_REPLY_TO,
        subject: mail.subject,
        html:    mail.html,
        text:    mail.text,
      })

      await admin.from('message_log').insert({
        participant_id: conflict.profileId,
        sent_at:        new Date().toISOString(),
        channel:        'email',
        status:         sendErr ? 'failed' : 'sent',
        kind:           'exclusion_withdraw_link',
        is_test:        false,
      })

      if (sendErr) {
        console.error('auto-enroll: exclusion withdraw email failed:', sendErr.message)
        return json({ error: `We couldn't send the email. Please write to ${RESEARCH_REPLY_TO} with your SONA ID.` }, 502)
      }
      return json({ status: 'sent' })
    }

    // Every answer that would hand over a session link goes through this. For a
    // multi-day SONA participant with an address on file it returns the link only
    // to a browser we know, and otherwise emails it (_shared/sonaReentry.ts).
    const linkAnswer = async (participantId: string, token: string) => {
      const answer = await answerWithLink(admin, {
        studyId: study_id,
        participantId,
        token,
        hasDesignGraph: !!study.design_graph,
        keys: presentedKeys(reentry_keys),
        callerHash: ipHash,
        siteUrl: Deno.env.get('SITE_URL') ?? 'https://radlab.zone',
        supportEmail: RESEARCH_REPLY_TO,
        send: async (mail) => {
          const resend = new Resend(Deno.env.get('RESEND_API_KEY')!)
          const { error } = await resend.emails.send({
            from: Deno.env.get('FROM_EMAIL') ?? 'RADlab <research@radlab.zone>',
            replyTo: RESEARCH_REPLY_TO,
            ...mail,
          })
          return { error: error?.message ?? null }
        },
      })
      return json(answer.body, answer.status)
    }

    // 2. Check for an existing enrollment to support re-entry.
    const { data: existing } = await admin
      .from('study_enrollments')
      .select('id, profile_id, status')
      .eq('study_id', study_id)
      .eq('external_id', external_id)
      .maybeSingle()

    let participantId: string

    if (existing?.profile_id) {
      // Withdrawn (adherence termination or manual admin withdraw) is final —
      // exit before materializeSchedule, whose adherence gate would otherwise
      // re-detect the failure and re-run the whole withdrawal (+ email) on
      // every re-entry click.
      if (existing.status === 'withdrawn') {
        return json({ error: 'Your participation in this study has ended.' }, 409)
      }

      participantId = existing.profile_id

      // Return a still-active link if one exists.
      const { data: activeLink } = await admin
        .from('participant_links')
        .select('token')
        .eq('participant_id', participantId)
        .eq('study_id', study_id)
        .eq('status', 'active')
        .gte('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (activeLink) return await linkAnswer(participantId, activeLink.token)

      // Existing enrollment but link expired — fall through to create a new link.
    } else {
      // 2. Earlier studies that keep someone out of this one for good
      //    (_shared/priorStudy.ts). New joiners only, after the lookup limit.
      //    The database function also drops the identity row 1a just made, so a
      //    refused person leaves nothing behind.
      const prior = await tookPriorStudy(admin, study.excludes_study_ids, study_id, platform_id)
      if (prior === 'unknown') return json({ error: 'Enrollment failed. Please try again in a moment, or contact the study team.' }, 500)
      if (prior === 'yes') {
        console.log(`auto-enroll: refused a ${source} joiner for study ${study_id}: took an excluded study`)
        return json({ error: PRIOR_STUDY_MESSAGE }, 403)
      }

      // 2a. Exclusion group — NEW enrollments only. Checked before the rate
      //     limiter and before anything is created, so a refused participant
      //     leaves no account, enrollment or schedule behind. Someone already
      //     enrolled here (the branch above) is never turned away by it.
      const conflict = await findExclusionConflict(admin, study, external_id, source)
      if (conflict) {
        console.log(`auto-enroll: refused a ${source} joiner for study ${study_id}: active in ${conflict.studyId}`)
        return json({ error: EXCLUSION_MESSAGE, exclusion: { can_email: true } }, 409)
      }

      // 2b. Rate limit — NEW accounts only (see the note by hashClientIp). Every
      //     check is fail-open: a limiter that errors must never stand between a
      //     real participant and their study.
      if (ipHash) {
        const since = new Date(Date.now() - RATE_WINDOW_S * 1000).toISOString()
        const { count, error: rateErr } = await admin
          .from('enrollment_attempts')
          .select('id', { count: 'exact', head: true })
          .eq('study_id', study_id)
          .eq('ip_hash', ipHash)
          .eq('kind', 'new_account')
          .gte('attempted_at', since)

        if (rateErr) {
          console.error('enrollment_attempts lookup failed — allowing through:', rateErr.message)
        } else if ((count ?? 0) >= RATE_MAX) {
          console.warn(`auto-enroll rate limited: study ${study_id}, ${count} new account(s) in ${RATE_WINDOW_S}s`)
          return json({
            error: 'Too many new sign-ups from this connection. Please wait a minute and try again.',
          }, 429)
        }

        const { error: attemptErr } = await admin
          .from('enrollment_attempts')
          .insert({ study_id, ip_hash: ipHash, kind: 'new_account' })
        if (attemptErr) console.error('enrollment_attempts insert failed:', attemptErr.message)

        // Keep the ledger from growing forever — nothing reads past the window.
        // Runs only on the new-account path, so this is rare by construction.
        const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
        await admin.from('enrollment_attempts').delete().lt('attempted_at', cutoff)
      } else {
        console.warn('auto-enroll: no client IP header — rate limit skipped')
      }

      // 3. Create (or find) the auth account for this external participant.
      //    Any createUser failure looks the address up, so a tab that joined at
      //    the same moment and lost the insert ("Database error creating new
      //    user") carries on as the account the other tab made
      //    (_shared/joinRace.ts). Never the database's own message.
      //    One account per person PER STUDY (2026-12-23): the platform id alone
      //    opens an account, so an account shared across studies let a session in
      //    one read the answers given in another. The enrollment's external_id
      //    still links the same person across studies, for exclusions and for
      //    analysis. Accounts made before this keep their address; they are found
      //    through their enrollment above.
      const safeId = external_id.toLowerCase().replace(/[^a-z0-9]/g, '-')
      const email  = `ext-${source}-${safeId}-${study_id.slice(0, 8)}@participants.radlab.zone`

      const account = await accountForJoin(admin, { email, displayName: `${source.toUpperCase()} ${external_id}` })
      if ('error' in account) return json({ error: account.error }, 500)
      participantId = account.id

      // 4. Update the auto-created profile row (inserted by DB trigger on auth.users).
      await admin
        .from('profiles')
        .update({ role: 'participant', study_id, is_anonymous: true })
        .eq('id', participantId)

      // 5. Create the enrollment record.
      const meta: Record<string, string> = {}
      if (prolific_study_id)   meta.prolific_study_id   = prolific_study_id
      // The Prolific session id is the submission id on Prolific's dashboard,
      // so it re-identifies; a separate-identity study does not keep it.
      if (prolific_session_id && !study.separate_external_identity) meta.prolific_session_id = prolific_session_id

      //    A concurrent request for the same person that enrolled first makes
      //    this insert fail on the unique index; the enrollment it made is then
      //    used, so there is one (_shared/joinRace.ts).
      const enrolled = await enrollForJoin(admin, {
        participantId,
        enrollment: {
          study_id,
          profile_id:      participantId,
          external_id,
          external_source: source,
          external_meta:   meta,
          ...(test === true ? { is_test: true } : {}),
        },
      })
      if (!enrolled.ok) return json({ error: enrolled.error }, enrolled.status)
    }

    // Lab-local, not UTC: an 8 PM+ Toronto enrollment must still anchor the
    // schedule to today's date, not UTC's already-rolled-over tomorrow.
    const today = todayInLabTz()

    // 6. Longitudinal studies (Experiment Builder): materialize the full
    // multi-day schedule from the graph. Other delivery modes fall through
    // to the legacy single-session path below.
    if (study.design_graph) {
      const graph = study.design_graph as Graph

      let result
      try {
        result = await materializeSchedule(admin, {
          participantId,
          studyId: study_id,
          graph,
          t0Date: today,
          baselineSendTime: baselineTimeOfDay(graph),
          // Participant is in the browser right now — unlock the first row
          // and issue its link so it can be returned in this response.
          unlockFirst: true,
        })
      } catch (err) {
        console.error('materializeSchedule failed:', err)
        return json({ error: 'Failed to schedule this study for the participant.' }, 500)
      }

      // Defense-in-depth only — the adherence gate can't realistically
      // resolve at enrollment time, before any daily sessions exist. Real
      // handling lives in check_schedule's advance pass.
      if (result.withdrawal) {
        try {
          await processAdherenceWithdrawal(admin, { participantId, studyId: study_id, withdrawal: result.withdrawal })
        } catch (err) {
          console.error('processAdherenceWithdrawal failed:', err)
        }
        return json({ error: 'Your participation in this study has ended.' }, 409)
      }

      if (result.completedStudy) {
        return json({ error: 'You have already completed this study — thank you for participating!', code: ALREADY_COMPLETED }, 409)
      }

      if (result.inserted === 0) {
        // Idempotent no-op: schedule already existed for this participant.
        // The early re-entry check above only returns a link that is still
        // active and unexpired; if we got here none was found. Reissuing an
        // expired link for a later due session is check_schedule's job.
        const { data: activeLink } = await admin
          .from('participant_links')
          .select('token')
          .eq('participant_id', participantId)
          .eq('study_id', study_id)
          .eq('status', 'active')
          .gte('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()

        if (activeLink) return await linkAnswer(participantId, activeLink.token)

        // A late starter: signed up, never completed a session, and let the
        // entry session's link lapse. Nothing will ever email them -- the
        // entry session is handed out here, never sent -- so "a new link will
        // be sent" is a dead end. Reopen the entry session with a fresh link.
        // Found 2026-09-21: a Zerin student signed up on the 17th, came back on
        // the 21st having answered nothing, and was withdrawn by the missed-
        // gate rule (now fixed in materializeSchedule).
        //
        // Someone who was screened out gets a link too, and lands on
        // SessionEntry's "not the right fit" screen: the screener gate reads
        // their failed attempt, not the link, so this can never hand them a
        // second screening. That stays a staff decision (grant_screener_retake).
        //
        // Before reopening, a participant who has not consented restarts at
        // day 1: restart_unstarted_schedule shifts their calendar so the entry
        // session is today, instead of re-entering mid-Phase-1 with the days
        // they never had already counted as missed (20260930). It is a no-op
        // for anyone who has consented or completed a session.
        const { error: restartErr } = await admin.rpc('restart_unstarted_schedule', {
          p_participant: participantId,
          p_study: study_id,
        })
        if (restartErr) console.error('restart_unstarted_schedule failed:', restartErr.message)

        const { data: ownRows } = await admin
          .from('participant_schedule')
          .select('id, status, study_session_id, completed_at')
          .eq('participant_id', participantId)
          .eq('study_id', study_id)
          .order('scheduled_date', { ascending: true })
          .order('send_time', { ascending: true })
        const rows = ownRows ?? []
        const startedAny = rows.some((r) => r.status === 'completed')
        const entry = rows.find((r) => r.completed_at == null)

        if (!startedAny && entry) {
          const { data: entrySession } = await admin
            .from('study_sessions')
            .select('link_expires_hours')
            .eq('id', entry.study_session_id)
            .maybeSingle()
          // A screen-out's entry row is 'blocked' and stays so: the link only
          // shows them "not the right fit", and un-blocking would make the row
          // one the scheduler may act on.
          if (entry.status !== 'blocked') {
            await admin.from('participant_schedule').update({ status: 'unlocked' }).eq('id', entry.id)
          }
          const link = await issueLink(admin, {
            scheduleId: entry.id,
            participantId,
            studyId: study_id,
            linkExpiresHours: entrySession?.link_expires_hours ?? 72,
          })
          return await linkAnswer(participantId, link.token)
        }

        return json(
          { error: 'Your session link has expired. A new link will be sent when your next session is due.' },
          409,
        )
      }

      const { data: unlockedSchedule, error: unlockedErr } = await admin
        .from('participant_schedule')
        .select('link_id')
        .eq('participant_id', participantId)
        .eq('study_id', study_id)
        .eq('status', 'unlocked')
        .maybeSingle()

      if (unlockedErr) {
        return json({ error: 'Failed to issue a session link.' }, 500)
      }

      // Rows were created but none was unlocked: the next session is not due
      // yet (canUnlockNow). That is the re-entry case -- someone who finished a
      // session and came back through the recruitment link -- and it is not an
      // error. The scheduler emails the session when its time comes; minting a
      // link here would strand the row in 'unlocked' and lose it.
      if (!unlockedSchedule?.link_id) {
        return json(
          { error: 'Your next session is not ready yet. We will email you a link when it is due.' },
          409,
        )
      }

      const { data: link, error: linkErr } = await admin
        .from('participant_links')
        .select('token')
        .eq('id', unlockedSchedule.link_id)
        .single()

      if (linkErr || !link) {
        return json({ error: 'Failed to issue a session link.' }, 500)
      }

      return await linkAnswer(participantId, link.token)
    }

    // 6a. Single-shot studies (no design_graph: in_person / online_single),
    // one session or several (_shared/singleShotEntry.ts). A returning
    // participant gets the first session they have not completed, reusing its
    // open schedule row, and a completer is told so (409) instead of being given
    // the session again. The row is asked the hard gate before any link exists
    // (CLAUDE.md "Hard gates"). Until 2026-12-03 a one-session study took a
    // separate path that inserted a new row and link on every re-entry without
    // a live link, so a completer, or anyone whose link had lapsed, sat the
    // whole session a second time.
    const entry = await enterSingleShotStudy(admin, { participantId, studyId: study_id, today })
    return json(entry.body, entry.status)

  } catch (err) {
    console.error('auto-enroll unhandled error:', err)
    return json({ error: 'An unexpected error occurred.' }, 500)
  }
})
