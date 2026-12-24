// v11 — studies with a completion redirect URL now end on a real completion
//       screen (CompletionRedirectScreen) naming SONA/Prolific and the credit
//       being granted, instead of a 2-second "Redirecting…" flash
// v10 — completed links no longer render as "missed": get_session_by_token
//       checks completion before expiry and returns { error: 'completed' },
//       which gets its own copy. Both terminal screens name the next session.
// v9 — expired-link screen is now a soft landing that names the next session
//      (get_session_by_token returns { error: 'expired', next_session })
// v8 — completion screen now says when the next contact will happen
//      (complete_session_by_token returns { next_contact, has_more })
import { useEffect, useState, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { createClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import StepDispatcher from '../components/study/StepDispatcher'
import SessionStepBoundary from '../components/study/SessionStepBoundary'
import { sessionStartRow, stepCrashRow } from '../components/study/sessionDiagnostics'
import ScreenerPage from '../components/ScreenerPage'
import ConsentGate from '../components/study/ConsentGate'
import ContactEmailGate from '../components/study/ContactEmailGate'
import WelcomeGate from '../components/study/WelcomeGate'
import { loadWelcomePage } from '../lib/welcomePages'
import OpenEmailGate from '../components/study/OpenEmailGate'
import Button from '../components/ui/Button'
import CompletionRedirectScreen from '../components/study/CompletionRedirectScreen'
import { useAssignments } from '../hooks/useAssignment'
import { takeScreenerDraft } from '../lib/screenerDraft'
import { useStudySessionPalette } from '../lib/studySessionPalette'
import { useScrollToTopOn } from '../lib/scrollToTop'
import { useNoTranslate } from '../lib/noTranslate'
import { useDomGuard } from '../lib/domGuard'
import { shuffleStepGroups } from '../lib/stepShuffle'
import { armSlotsOf, stepsForArms } from '../lib/armSteps'
import { lazySlotsOf, upfrontSlotsOf } from '../lib/lazySlots'
import { expandAssignments } from '../lib/assignmentSlots'
import SupportResources from '../components/study/SupportResources'
import { supportResourcesFor } from '../lib/supportResources'
import { readReentryKeys, addReentryKey } from '../lib/reentryKeys'
import { hidesSessionStepLabel } from '../components/tasks/taskRegistry'

// Dedicated client for participant sessions — never touches the shared lab/public client.
function makeParticipantClient() {
  return createClient(
    import.meta.env.VITE_SUPABASE_URL,
    import.meta.env.VITE_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: true, storageKey: 'sb-participant' } }
  )
}

// What sign_in_with_link can say about a link. Any other error is about the
// connection or the server.
const LINK_ANSWERS = new Set(['not_found', 'revoked', 'expired', 'completed', 'staff_account'])

// Three tries over about five seconds, then the error itself.
async function withRetry(fn, waits = [0, 1500, 3500]) {
  let last
  for (const ms of waits) {
    if (ms) await new Promise(r => setTimeout(r, ms))
    try { return await fn() } catch (e) { last = e }
  }
  throw last
}

export default function SessionEntry() {
  const { token } = useParams()
  const [state,          setState]          = useState('loading')
  const [screenoutResources, setScreenoutResources] = useState(null)
  const [sessionData,    setSessionData]    = useState(null)
  const [currentIndex,   setCurrentIndex]   = useState(0)
  // Each gate and each step starts at the top of the page (see scrollToTop.js).
  useScrollToTopOn(`${state}:${currentIndex}`)
  // The browser's page translator stays off for the whole session (noTranslate.js).
  useNoTranslate()
  // … and a page altered anyway does not take the step down with it (domGuard.js).
  useDomGuard()
  useStudySessionPalette()
  const [consentStudyId, setConsentStudyId] = useState(null)
  // The email gate in its optional form (open_email_after_consent studies).
  const [contactEmailOptional, setContactEmailOptional] = useState(false)
  const [screenerSpec,   setScreenerSpec]   = useState(null) // { screener, participantId, studyId }
  const [gateReason,     setGateReason]     = useState(null) // session_entry_block's reason
  // The study's welcome page (studies.welcome_page; src/lib/welcomePages.js), shown before the screener and consent.
  const [welcomePage,    setWelcomePage]    = useState(null)
  // Session context for display steps: outputs of completed steps, keyed
  // by element type then slug (see src/lib/elementOutputs.js). Saved with the
  // step position (see writeProgress), so a mid-session reload resumes both.
  const [stepOutputs,    setStepOutputs]    = useState({})
  // { next_contact: {scheduled_date, send_time}|null, has_more: bool|null }
  const [completionInfo, setCompletionInfo] = useState(null)
  // { scheduled_date, send_time } | null — next upcoming session, shown on the
  // expired-link screen so a closed window isn't a dead end.
  const [nextSession,    setNextSession]    = useState(null)
  // True when this participant's next session in this study has no date yet
  // (status 'awaiting_date' — a calendar-date timepoint left to be determined).
  // Only then can the finish screens say anything concrete about "what next".
  const [awaitingDate,   setAwaitingDate]   = useState(false)
  // True when an expired link's session is a baseline (a hold session) that
  // check_schedule re-sends every day until it is done. Only then does the
  // expired screen say the survey is still open.
  const [resendsDaily,   setResendsDaily]   = useState(false)
  // { url, source } | null — set when the study has a completion redirect URL;
  // source is 'sona' | 'prolific' | null and only names the platform in copy.
  const [redirectInfo,   setRedirectInfo]   = useState(null)
  const fullDataRef = useRef(null)
  // Wall-clock (client Date.now) when the current step mounted — used to record
  // per-step time-on-screen. Same clock for entry+exit, so duration is accurate
  // even if the participant's absolute clock is skewed.
  const stepEnteredAtRef = useRef(null)
  // Index whose completion we've already processed. Guards against a step's
  // onComplete firing twice (e.g. a double-tap on a questionnaire's final
  // answer): without it each call runs setCurrentIndex(i => i + 1), advancing
  // two steps and silently skipping one — which is how the debrief (and, before
  // it, whole questionnaires) got skipped. Reset is implicit: each real step has
  // a distinct, increasing index, and a session restart re-enters index 0.
  const completedIndexRef = useRef(-1)
  // The in-flight or settled complete_session_by_token call, shared so the
  // early call (on reaching a closing step) and the final one never both run.
  const completionRef = useRef(null)
  // One session_start diagnostic per run, not one per re-render.
  const diagnosedRef = useRef(false)
  // Isolated Supabase client — never modifies the global lab session.
  const sbRef = useRef(makeParticipantClient())
  const sb    = sbRef.current

  // Condition assignment: draw every slot before the step flow starts.
  // Draws are idempotent server-side, so refresh returns the same arms.
  // Except slots listed in studies.assignment_slot_rules: those are set
  // mid-session by an assignment step (src/lib/lazySlots.js) and arrive in
  // lateArms, read back from participant_assignments on a resume.
  const slotKeys = upfrontSlotsOf(sessionData?.study)
  const lazySlots = lazySlotsOf(sessionData?.study)
  const [lateArms, setLateArms] = useState({})
  const {
    assignments,
    isLoading: assignmentsLoading,
    isError:   assignmentsError,
  } = useAssignments(sessionData?.link?.study_id, slotKeys, {
    enabled: state === 'running' && slotKeys.length > 0,
    client:  sb,
    participantId: sessionData?.link?.participant_id,
  })

  useEffect(() => { resolveToken() }, [token])

  // Remember how far this link got, so a refresh (or a phone discarding the
  // tab) resumes at the current step instead of step 1. Restarting used to
  // re-administer every completed instrument, which the export then carried
  // as spurious _r2 repeats, and re-ran every game. Only reached steps are
  // stored: each index is written after the previous step's own save succeeded.
  useEffect(() => {
    if (state !== 'running' || !sessionData) return
    writeProgress(token, sessionData.nodes, currentIndex, stepOutputs)
  }, [state, sessionData, currentIndex, stepOutputs, token])
  useEffect(() => {
    if (state === 'session_complete' || state === 'redirecting') clearProgress(token)
  }, [state, token])

  // Stamp when each step becomes visible, so handleStepComplete can record how
  // long it was on screen. Fires on entry to step 0 (state → running) and on
  // every subsequent advance (currentIndex change).
  useEffect(() => {
    if (state !== 'running') return
    const nodes = sessionData?.nodes ?? []
    if (!nodes[currentIndex]) return
    stepEnteredAtRef.current = Date.now()
  }, [state, currentIndex, sessionData])

  // One session_start diagnostic per run — the device baseline that makes a
  // crash row interpretable (nothing else in the schema records a user agent).
  // Fire-and-forget and guarded by a ref: it must never block the session, and
  // a re-render must not write a second row.
  useEffect(() => {
    if (state !== 'running' || diagnosedRef.current) return
    const row = sessionStartRow({
      participantId: sessionData?.link?.participant_id,
      studyId:       sessionData?.link?.study_id,
      scheduleId:    sessionData?.schedule?.id ?? null,
      nav: typeof navigator === 'undefined' ? null : navigator,
      win: typeof window === 'undefined' ? null : window,
    })
    if (!row) return
    diagnosedRef.current = true
    sb.from('session_diagnostics').insert(row)
      .then(({ error }) => { if (error) console.warn('session diagnostic failed:', error.message) })
  }, [state, sessionData, sb])

  // Records WHERE a step crashed. Same fire-and-forget contract: the boundary
  // has already rendered by the time this runs, so a failure here costs a row,
  // never the message the participant sees.
  function logStepCrash(error) {
    const row = stepCrashRow({
      participantId: sessionData?.link?.participant_id,
      studyId:       sessionData?.link?.study_id,
      scheduleId:    sessionData?.schedule?.id ?? null,
      stepIndex:     currentIndex,
      node:          (sessionData?.nodes ?? [])[currentIndex],
      error,
      nav: typeof navigator === 'undefined' ? null : navigator,
      win: typeof window === 'undefined' ? null : window,
    })
    if (!row) return
    sb.from('session_diagnostics').insert(row)
      .then(({ error: e }) => { if (e) console.warn('crash diagnostic failed:', e.message) })
  }

  // link_resends_daily (20261017_expired_link_baseline_still_open.sql) answers
  // without a session, which the expired path never has. It only picks the
  // copy, so it fails soft: on any error the ordinary expired screen shows.
  async function checkResendsDaily() {
    try {
      const { data, error } = await sb.rpc('link_resends_daily', { p_token: token })
      setResendsDaily(!error && data === true)
    } catch {
      setResendsDaily(false)
    }
  }

  async function exchangeToken(staffToken) {
    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
    const resp = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/sign_in_with_link`,
      {
        method:  'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey:          anonKey,
          Authorization:  `Bearer ${anonKey}`,
        },
        body: JSON.stringify(staffToken ? { token, staff_token: staffToken } : { token }),
      }
    )
    const body = await resp.json().catch(() => null)
    // Only an answer about the LINK is an answer. Anything else (a server error,
    // a rate limit, a proxy's error page) says nothing about it, and is thrown so
    // that it is retried and never shown as "this link is not valid".
    if (!body || resp.status >= 500 || (body.error && !LINK_ANSWERS.has(body.error))) {
      throw new Error(`link exchange failed (${resp.status}): ${body?.error ?? 'no answer'}`)
    }
    return body
  }

  async function resolveToken() {
    try {
      await openLink()
    } catch (e) {
      console.error('session link could not be opened:', e)
      setState('connection_error')
    }
  }

  async function openLink() {
    // 1. Exchange link token for a participant Supabase session
    let authResult = await withRetry(() => exchangeToken())
    // A link naming a staff account opens only for that person, already signed
    // in: their own login is the proof (sign_in_with_link step 1c).
    if (authResult.error === 'staff_account') {
      const { data: { session: staff } } = await supabase.auth.getSession()
      if (staff?.access_token) authResult = await withRetry(() => exchangeToken(staff.access_token))
      if (authResult.error === 'staff_account') { setState('staff_account'); return }
    }

    if (authResult.error === 'not_found') { setState('not_found'); return }
    if (authResult.error === 'revoked')   { setState('revoked');   return }
    // Expired or finished links no longer get a session (sign_in_with_link,
    // 2026-09-28); the function answers the soft-landing questions itself.
    if (authResult.error === 'expired' || authResult.error === 'completed') {
      setNextSession(authResult.next_session ?? null)
      setAwaitingDate(!!authResult.awaiting_date)
      if (authResult.error === 'expired') await checkResendsDaily()
      setState(authResult.error)
      return
    }

    // 2. Set session on the isolated client only — never touches the global lab session
    await sb.auth.setSession({
      access_token:  authResult.access_token,
      refresh_token: authResult.refresh_token,
    })

    // 3. Load session data via RPC (now authenticated)
    const data = await withRetry(async () => {
      const { data: found, error } = await sb.rpc('get_session_by_token', { p_token: token })
      if (error) throw new Error(`session could not be read: ${error.message}`)
      return found
    })
    if (!data) { setState('not_found'); return }

    // The RPC returns errors for revoked/expired tokens before it builds any
    // link payload, so these — not the link.status checks below — are the paths
    // a real revoked or expired token takes. Folding them into the generic
    // not_found branch is what told expired-link clickers "This link is not
    // valid"; 'expired' carries next_session for the soft-landing copy.
    if (data.error === 'expired' || data.error === 'completed') {
      setNextSession(data.next_session ?? null)
      // No dated next session: check whether one is waiting for its date. The
      // RPC's error payload carries no study id, so it is read off the link.
      if (!data.next_session?.scheduled_date) {
        const { data: own } = await sb
          .from('participant_links').select('study_id').eq('token', token).maybeSingle()
        setAwaitingDate(await hasAwaitingDate(sb, own?.study_id))
      }
      if (data.error === 'expired') await checkResendsDaily()
      setState(data.error)
      return
    }
    if (data.error === 'revoked') { setState('revoked');   return }
    if (data.error)               { setState('not_found'); return }

    // Steps sharing a shuffle_group run in a per-participant order, seeded by the
    // link token so a reload (and the progress resume) sees the same one (P2).
    data.nodes = shuffleStepGroups(data.nodes ?? [], token)
    const { link, schedule, study } = data

    if (link.status === 'revoked')              { setState('revoked');   return }
    if (link.status === 'used' || link.status === 'completed') {
      setAwaitingDate(await hasAwaitingDate(sb, link.study_id))
      setState('completed')
      return
    }
    if (link.status === 'expired') {
      await checkResendsDaily()
      setState('expired')
      return
    }

    if (schedule.scheduled_date && new Date(schedule.scheduled_date) > new Date()) {
      setState('too_early')
      return
    }

    // Hard gates (CLAUDE.md "Hard gates"): the same database decision
    // send_message applies before every email -- withdrawn, screened out,
    // enrollment full, no consent past the entry session, an earlier gate
    // session (baseline, midpoint) not completed. Fails closed: if the check
    // cannot run, the session does not open.
    const { data: blockReason, error: gateErr } = await sb.rpc('session_entry_block', { p_token: token })
    if (gateErr) { setState('gate_error'); return }
    if (blockReason === 'screened_out') { setScreenoutResources(supportResourcesFor(study.screener)); setState('screener_blocked'); return }
    if (blockReason) { setGateReason(blockReason); setState('gate_closed'); return }

    // The study's welcome page, if it names one (studies.welcome_page; src/lib/welcomePages.js): after the hard
    // gates, before the screener and consent, until consent is recorded. Not a gate: an unreadable setting shows none.
    const welcome = await loadWelcomePage(sb, data)
    if (welcome) {
      fullDataRef.current = data
      setWelcomePage(welcome)
      setState('needs_welcome')
      return
    }

    await proceedAfterWelcome(data)
  }

  async function proceedAfterWelcome(data) {
    const { link, study } = data
    // Screener gate — runs before consent
    if (study.screener) {
      // Latest attempt. Screener results are append-only (one row per attempt,
      // CLAUDE.md rule 5), so `.maybeSingle()` alone would error on a second row.
      const { data: priorResult } = await sb
        .from('screener_results')
        .select('phase1_passed, phase2_passed, screened_at')
        .eq('participant_id', link.participant_id)
        .eq('study_id', link.study_id)
        .order('screened_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      const alreadyPassed = priorResult?.phase1_passed === true && priorResult?.phase2_passed === true
      const previouslyFailed = priorResult && !alreadyPassed

      // Staff can grant one more attempt (20260915_screener_retake.sql). The
      // grant is a timestamp and counts only while it is NEWER than the latest
      // attempt, so it buys exactly one: the moment the retake is recorded that
      // row is newer than the grant and this gate closes again behind it.
      let retakeGranted = false
      if (previouslyFailed) {
        const { data: enrolment } = await sb
          .from('study_enrollments')
          .select('screener_retake_granted_at')
          .eq('profile_id', link.participant_id)
          .eq('study_id', link.study_id)
          .maybeSingle()
        const grantedAt = enrolment?.screener_retake_granted_at
        retakeGranted = !!grantedAt && new Date(grantedAt) > new Date(priorResult.screened_at)
      }

      if (previouslyFailed && !retakeGranted) {
        setScreenoutResources(supportResourcesFor(study.screener))
        setState('screener_blocked')
        return
      }

      if (!alreadyPassed) {
        fullDataRef.current = data
        setScreenerSpec({
          screener:      study.screener,
          participantId: link.participant_id,
          studyId:       link.study_id,
        })
        setState('needs_screener')
        return
      }
    }

    proceedAfterScreener(data)
  }

  async function proceedAfterScreener(data) {
    const { schedule, study, enrollment } = data
    fullDataRef.current = data // needed by handleConsentComplete if the consent gate fires below
    // Open recruitment (posters / ads, via /join/:slug): the email comes after
    // a passed screener and BEFORE consent, and the session does not continue
    // in this browser -- the entry link is emailed to the address given, which
    // is how the address is shown to be real. Consent happens from that link.
    //
    // Unless the study sets open_email_after_consent
    // (20261008_open_email_after_consent.sql): then consent comes first and the
    // address is asked, optionally, in this browser afterwards (see
    // proceedAfterConsent). UTMAP 2026 does this; Liliana's study does not.
    if (data.enrollment?.external_source === 'open' && !data.enrollment?.contact_email
        && !study.open_email_after_consent) {
      setState('needs_open_email')
      return
    }
    if (study.consent_required && study.active_consent_form_id && !enrollment?.consent_date) {
      setConsentStudyId(schedule.study_id)
      setState('needs_consent')
      return
    }
    await proceedAfterConsent(data)
  }

  async function proceedAfterConsent(data) {
    const { study, enrollment } = data
    // Optional email after consent (open_email_after_consent). Asked once per
    // link: a participant who declines is not asked again on a reload, and one
    // who gives an address has contact_email set and is not asked either.
    if (study.open_email_after_consent) {
      if (enrollment?.external_source && !enrollment?.contact_email && !emailDeclined(token)) {
        setContactEmailOptional(true)
        setState('needs_contact_email')
        return
      }
      await startStepFlow(data)
      return
    }
    // Contact-email gate: external (SONA/Prolific) enrollments carry a
    // synthetic, undeliverable auth email — for multi-day studies, no daily
    // link or reminder can ever reach them until they give a real address.
    // Admin-enrolled participants have real auth emails, so no gate for them.
    if (study.longitudinal && enrollment?.external_source && !enrollment?.contact_email) {
      setState('needs_contact_email')
      return
    }
    await startStepFlow(data)
  }

  async function startStepFlow(data) {
    rememberBrowser(data)
    // Consent confirmed (or not required) — flush any buffered screener responses
    await flushScreenerDraft(data.link.participant_id, data.link.study_id)
    // Steps that run for one arm only (session_template_nodes.show_if; the Sense
    // Foraging 2b retest). The arm is drawn here, before the first step, so the
    // step list -- every step_index, the progress bar and the resume point -- is
    // final before anything renders. draw_assignment is idempotent, so
    // useAssignments below gets the same arm. Fails closed: a slot the study does
    // not define, a failed draw or a missing arm stops the session here.
    const slots = armSlotsOf(data.nodes)
    // A step cannot be conditioned on a slot that is only set later in the
    // session: the step list must be final before step 1. Fail closed.
    const lazy = lazySlotsOf(data.study)
    if (slots.some(s => lazy.includes(s))) { setState('assignment_error'); return }
    // Slots already set mid-session (a reload, or the RA reopening the link)
    // come back from the database, not from this browser's memory.
    if (lazy.length) {
      const { data: rows, error } = await sb
        .from('participant_assignments')
        .select('node_id, value')
        .eq('study_id', data.link.study_id)
        .eq('participant_id', data.link.participant_id)
        .in('node_id', lazy)
      if (error) { setState('assignment_error'); return }
      setLateArms(Object.fromEntries((rows ?? []).map(r => [r.node_id, r.value])))
    }
    if (slots.length) {
      const defined = data.study?.assignment_slots ?? {}
      const arms = {}
      for (const slot of slots) {
        if (!Object.prototype.hasOwnProperty.call(defined, slot)) { setState('assignment_error'); return }
        const { data: drawn, error } = await sb.rpc('draw_assignment', { p_study_id: data.link.study_id, p_slot_key: slot })
        if (error) { setState('assignment_error'); return }
        arms[slot] = drawn?.value
      }
      const nodes = stepsForArms(data.nodes, arms)
      if (!nodes) { setState('assignment_error'); return }
      data = { ...data, nodes }
      fullDataRef.current = data
    }
    const resumed = readProgress(token, data.nodes)
    if (resumed) {
      setCurrentIndex(resumed.index)
      setStepOutputs(resumed.outputs)
      // Resumed on a closing step: the advance that would have recorded the
      // completion may not have finished before the reload, so record it now.
      const nodes = data.nodes ?? []
      if (onlyClosingStepsFrom(nodes, resumed.index)) recordCompletion()
    }
    setSessionData(data)
    setState('running')
  }

  // A multi-day SONA participant who has got this far (consented, address on
  // file) is remembered in this browser, so opening the study from SONA again
  // goes straight in rather than by email (20261223_sona_reentry.sql). Never
  // holds up the session: if it fails, the next visit is by email.
  async function rememberBrowser(data) {
    if (!data.study?.longitudinal || data.enrollment?.external_source !== 'sona') return
    const studyId = data.link.study_id
    try {
      const { data: key, error } = await sb.rpc('remember_reentry_browser', {
        p_study_id: studyId,
        p_known:    readReentryKeys(studyId),
      })
      if (error) console.warn('browser not remembered:', error.message)
      else if (key) addReentryKey(studyId, key)
    } catch (e) {
      console.warn('browser not remembered:', e)
    }
  }

  async function handleConsentComplete() {
    await proceedAfterConsent(fullDataRef.current)
  }

  async function handleWelcomeContinue() {
    await proceedAfterWelcome(fullDataRef.current)
  }

  async function handleContactEmailComplete() {
    await startStepFlow(fullDataRef.current)
  }

  async function handleContactEmailSkip() {
    markEmailDeclined(token)
    await startStepFlow(fullDataRef.current)
  }

  // Write screener questionnaire answers buffered pre-consent into questionnaire_responses.
  // Called only after consent is confirmed. If no draft exists, this is a no-op.
  async function flushScreenerDraft(participantId, studyId) {
    // Taken from sessionStorage or localStorage (the open-recruitment route
    // consents in a new tab) and removed from both before inserting, so a
    // retry can never flush it twice. See src/lib/screenerDraft.js.
    const draft = takeScreenerDraft(studyId, participantId)
    if (!draft) return
    // Only answers that actually saved may be carried forward. A failed insert
    // used to be logged and then carried anyway: the in-session node skipped
    // the instrument and the baseline measure existed nowhere. A failed one is
    // now simply not carried, so the in-session node asks it again and the
    // answer is still collected. (Not re-queued for a later flush as well:
    // that would record it twice.)
    const saved = []
    for (const q of draft.questionnaires ?? []) {
      const { error } = await sb.from('questionnaire_responses').insert({
        user_id:            participantId,
        questionnaire_slug: q.slug,
        responses:          q.responses,
        completed_at:       draft.completedAt,
      })
      if (error) console.warn('[Screener] flush error for', q.slug, error.message)
      else saved.push(q)
    }
    // Carry-forward: the row(s) above ARE the baseline measure. Mark these slugs
    // so the matching in-session questionnaire node auto-skips instead of asking
    // the same instrument a second time (see QuestionnaireStepWrapper). The
    // marker lives in sessionStorage — it survives a reload of the baseline
    // session but dies when the tab closes, so a later session opened in a fresh
    // tab (e.g. the post-study PHQ-8) re-administers normally.
    if (draft.carryForward) {
      const slugs = saved.map(q => q.slug)
      if (slugs.length) {
        sessionStorage.setItem(
          `screener_carried_${studyId}_${participantId}`,
          JSON.stringify({ slugs, completedAt: draft.completedAt })
        )
      }
    }
  }

  async function handleScreenerPass() {
    await proceedAfterScreener(fullDataRef.current)
  }

  // Which platform recruited this participant — 'sona' | 'prolific' | null.
  // The enrollment's own source is authoritative (auto-enroll stamps it from
  // the join link); the study-level setting is the fallback for enrollments
  // made outside that path, and can't disambiguate a study set to 'both'.
  // Used only to name the platform on the completion screen.
  async function resolveExternalSource() {
    const enrolled = sessionData?.enrollment?.external_source
    if (enrolled === 'sona' || enrolled === 'prolific') return enrolled
    const studyId = sessionData?.link?.study_id
    if (!studyId) return null
    const { data } = await sb
      .from('studies')
      .select('external_enrollment_source')
      .eq('id', studyId)
      .maybeSingle()
    const s = data?.external_enrollment_source
    return (s === 'sona' || s === 'prolific') ? s : null
  }

  // complete_session_by_token, once per page, retried on failure. A settled
  // failure is cleared so the next call (the participant's retry) tries again.
  function recordCompletion() {
    if (!completionRef.current) {
      completionRef.current = (async () => {
        let last = null
        for (const delayMs of [0, 1000, 3000]) {
          if (delayMs) await new Promise(r => setTimeout(r, delayMs))
          last = await sb.rpc('complete_session_by_token', { p_token: token })
          if (!last.error) return last
        }
        console.error('complete_session_by_token failed:', last?.error?.message)
        completionRef.current = null
        return last
      })()
    }
    return completionRef.current
  }

  async function handleStepComplete(result) {
    // Ignore a repeat completion for the step we're already advancing past — a
    // double-fired onComplete must not double-advance (which skips the next
    // step). currentIndex is stable within this render, so both synchronous
    // calls see the same value; the second returns here.
    if (completedIndexRef.current === currentIndex) return
    completedIndexRef.current = currentIndex

    // Record time-on-screen for the step just finished (fire-and-forget; never
    // blocks advancing). Covers both the advance and final-step branches below.
    const exitedAt  = Date.now()
    const enteredAt = stepEnteredAtRef.current
    const timedNodes = sessionData?.nodes ?? []
    const timedNode  = timedNodes[currentIndex]
    if (enteredAt && timedNode) {
      const activity = timedNode.activity ?? timedNode.activities ?? {}
      sb.from('participant_step_timings').insert({
        participant_id:          sessionData?.link?.participant_id,
        participant_schedule_id: sessionData?.schedule?.id ?? null,
        study_id:                sessionData?.link?.study_id ?? null,
        step_index:              currentIndex,
        activity_id:             activity.id ?? timedNode.activity_id ?? null,
        category:                activity.category ?? null,
        subcategory:             activity.subcategory ?? null,
        label:                   activity.label ?? timedNode.label ?? null,
        entered_at:              new Date(enteredAt).toISOString(),
        exited_at:               new Date(exitedAt).toISOString(),
      }).then(({ error }) => { if (error) console.warn('step timing insert failed:', error.message) })
    }

    // Capture named outputs from steps that report them (games, sliders, VAS)
    // so later display steps can interpolate {{game.<slug>.<key>}} etc.
    if (result && typeof result === 'object') {
      const entries = [] // [type, slug, vals]
      if (result.game_slug) {
        const { game_slug, ...rest } = result
        entries.push(['game', game_slug, rest])
      } else if (result.slider_slug) {
        entries.push(['slider', result.slider_slug, { value: result.value }])
      } else if (result.scale_slug) {
        entries.push(['vas', result.scale_slug, { value: result.value }])
      } else if (result.package_slug && Array.isArray(result.item_values)) {
        for (const iv of result.item_values) {
          entries.push([iv.type, iv.slug, { value: iv.value }])
        }
      }
      if (entries.length) {
        setStepOutputs(prev => {
          const next = { ...prev }
          for (const [type, slug, vals] of entries) {
            let v = vals
            // redemption_score: the participant's revised standing after the bonus
            // round, only derivable once both games have reported — no {{}} arithmetic
            // support, so it's precomputed here as a plain step output instead.
            //
            // It is the MEAN of the two percentiles, floored at the Aptitude percentile
            // so a "redemption" can never lower where the participant stands. Summing
            // them (the original) produced a "percentile" above 100 for 13 of 20 pilot
            // participants, median 115 and max 170 — incoherent for people who were
            // just told they were ranked against others, and a threat to the cover
            // story the debrief is written around. See sandy_study3_methods.md 1.9.
            if (type === 'game' && slug === 'color_max' && v.avg_pct != null) {
              const aptitudePct = prev.game?.aptitude_suite?.avg_pct
              if (aptitudePct != null) {
                const combined = (aptitudePct + v.avg_pct) / 2
                v = { ...v, redemption_score: +Math.max(aptitudePct, combined).toFixed(2) }
              }
            }
            next[type] = { ...(next[type] ?? {}), [slug]: v }
          }
          return next
        })
      }
    }

    const nodes = sessionData?.nodes ?? []
    if (currentIndex < nodes.length - 1) {
      setCurrentIndex(i => i + 1)
      // A closing step (the daily farewell) collects nothing, so the session is
      // complete the moment it appears. Waiting for its button lost sessions:
      // it opens "That's it for today… Your responses have been saved", puts
      // the button below a list of support resources, and participants closed
      // the tab there. Three Liliana 3 sessions with every rating saved were
      // marked missed that way (2026-09-22/23), one participant down to 2/4.
      // The same held for a debrief followed by a completion token: UTMAP
      // students showed the token to the table, took a prize and left without
      // tapping Done, so 23 of the first 44 who answered everything were never
      // marked complete (2026-10-20/21). So the session is complete as soon as
      // only closing steps remain, not only when the last one is reached.
      const nextIndex = currentIndex + 1
      if (onlyClosingStepsFrom(nodes, nextIndex)) {
        recordCompletion()
      }
    } else {
      await finishSession()
    }
  }

  async function finishSession() {
    const { data: completion, error: completionErr } = await recordCompletion()
    if (completionErr) {
      // Never show "complete" for a session the server did not record -- that
      // is how a failed call used to pass as success. The answers are saved;
      // only the completion mark is missing, and the retry button re-sends it.
      setState('completion_failed')
      return
    }
    if (!completion?.next_contact) {
      setAwaitingDate(await hasAwaitingDate(sb, sessionData?.link?.study_id))
    }
    const redirectUrl = sessionData?.study?.completion_redirect_url
    if (redirectUrl) {
      setCompletionInfo(completion ?? null)
      setRedirectInfo({ url: redirectUrl, source: await resolveExternalSource() })
      setState('redirecting')
    } else {
      setCompletionInfo(completion ?? null)
      setState('session_complete')
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────

  if (state === 'loading') {
    return <FullScreen><StatusCard>Loading…</StatusCard></FullScreen>
  }

  if (state === 'not_found' || state === 'revoked') {
    return (
      <FullScreen>
        <StatusCard>
          {state === 'revoked'
            ? 'This link is no longer active. Please contact your researcher.'
            : 'This link is not valid.'}
        </StatusCard>
      </FullScreen>
    )
  }

  if (state === 'connection_error') {
    return (
      <FullScreen>
        <RetryCard onRetry={() => { setState('loading'); resolveToken() }}>
          We couldn’t open your session just now. Your link is fine: this is a connection problem.
          Please check your internet connection and try again. If it keeps happening, email research@radlab.zone.
        </RetryCard>
      </FullScreen>
    )
  }

  if (state === 'staff_account') {
    return (
      <FullScreen>
        <StatusCard>
          This session belongs to a lab account. Sign in to radlab.zone with that account in this browser, then open the link again.
        </StatusCard>
      </FullScreen>
    )
  }

  if (state === 'redirecting') {
    return (
      <CompletionRedirectScreen
        redirectUrl={redirectInfo?.url}
        source={redirectInfo?.source ?? null}
        hasMore={completionInfo?.has_more === true}
      />
    )
  }

  if (state === 'completed') {
    return <FullScreen><StatusCard>{completedMessage(nextSession, awaitingDate)}</StatusCard></FullScreen>
  }

  if (state === 'completion_failed') {
    return (
      <FullScreen>
        <RetryCard onRetry={() => { setState('finishing'); finishSession() }}>
          Your answers are saved, but we couldn&apos;t record that this session is finished.
          Please check your connection and try again.
        </RetryCard>
      </FullScreen>
    )
  }

  if (state === 'finishing') {
    return <FullScreen><StatusCard>Finishing up…</StatusCard></FullScreen>
  }

  if (state === 'session_complete') {
    return <FullScreen><StatusCard>{completionMessage(completionInfo, awaitingDate)}</StatusCard></FullScreen>
  }

  if (state === 'expired') {
    return <FullScreen><StatusCard>{expiredMessage(nextSession, awaitingDate, resendsDaily)}</StatusCard></FullScreen>
  }

  if (state === 'too_early') {
    const d = sessionData?.schedule?.scheduled_date
    return (
      <FullScreen>
        <StatusCard>
          Your session opens on {d
            ? new Date(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
            : 'a scheduled date'}.
        </StatusCard>
      </FullScreen>
    )
  }

  if (state === 'needs_screener' && screenerSpec) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg, #FCF0F5)', display: 'flex', justifyContent: 'center' }}>
        <ScreenerPage
          study={{ id: screenerSpec.studyId, screener: screenerSpec.screener }}
          participant={{ id: screenerSpec.participantId }}
          supabaseClient={sb}
          onPass={handleScreenerPass}
        />
      </div>
    )
  }

  if (state === 'assignment_error') {
    return (
      <FullScreen>
        <StatusCard>
          Something went wrong preparing your session. Please refresh the page, or contact your researcher if the problem continues.
        </StatusCard>
      </FullScreen>
    )
  }

  if (state === 'gate_closed' || state === 'gate_error') {
    return <FullScreen><StatusCard>{gateClosedMessage(state === 'gate_error' ? 'error' : gateReason)}</StatusCard></FullScreen>
  }

  if (state === 'screener_blocked') {
    return (
      <FullScreen>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '32px 16px' }}>
        <StatusCard>
          Thank you for your interest. This study has a specific set of eligibility criteria, and based on your answers to the eligibility questions, you won’t be able to take part in it. Please reach out to the research team if you have any questions.
        </StatusCard>
        <SupportResources resources={screenoutResources} />
        </div>
      </FullScreen>
    )
  }

  if (state === 'needs_welcome' && welcomePage) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg)', display: 'flex', justifyContent: 'center' }}>
        <WelcomeGate page={welcomePage} onContinue={handleWelcomeContinue} />
      </div>
    )
  }

  if (state === 'needs_consent') {
    // Rendered inline (not a navigate-away to the standalone /study/:id/consent
    // route) using this component's own isolated participant client — that
    // route's global-session AuthRoute guard has nothing to authenticate a
    // genuine anonymous participant with, since sb's session is deliberately
    // never persisted to the global client/localStorage. See ConsentGate.jsx.
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg, #FCF0F5)', display: 'flex', justifyContent: 'center' }}>
        <ConsentGate
          studyId={consentStudyId}
          participantId={fullDataRef.current?.link?.participant_id}
          supabaseClient={sb}
          prefetched={{
            consentRequired:     fullDataRef.current?.study?.consent_required,
            activeConsentFormId: fullDataRef.current?.study?.active_consent_form_id,
            consentDate:         fullDataRef.current?.enrollment?.consent_date,
            consentHtml:         fullDataRef.current?.consent_html,
            studyName:           null, // get_session_by_token doesn't return the study name; the form's own heading names it
          }}
          onComplete={handleConsentComplete}
        />
      </div>
    )
  }

  if (state === 'needs_open_email') {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg, #FCF0F5)', display: 'flex', justifyContent: 'center' }}>
        <OpenEmailGate token={token} studyId={fullDataRef.current?.link?.study_id} supabaseClient={sb} />
      </div>
    )
  }

  if (state === 'needs_contact_email') {
    // Same inline pattern as the consent gate above — must use this
    // component's isolated participant client.
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg, #FCF0F5)', display: 'flex', justifyContent: 'center' }}>
        <ContactEmailGate
          studyId={fullDataRef.current?.link?.study_id}
          supabaseClient={sb}
          onComplete={handleContactEmailComplete}
          optional={contactEmailOptional}
          onSkip={handleContactEmailSkip}
        />
      </div>
    )
  }

  if (state === 'running' && sessionData) {
    // Block the step flow until condition draws resolve — never start unassigned.
    if (slotKeys.length > 0 && assignmentsLoading) {
      return <FullScreen><StatusCard>Preparing your session…</StatusCard></FullScreen>
    }
    if (slotKeys.length > 0 && assignmentsError) {
      return (
        <FullScreen>
          <StatusCard>
            Something went wrong preparing your session. Please refresh the page, or contact your researcher if the problem continues.
          </StatusCard>
        </FullScreen>
      )
    }

    const nodes       = sessionData.nodes ?? []
    const node        = nodes[currentIndex]
    const debriefHtml = sessionData.debrief_html ?? null

    // Build a minimal enrollment object for StepDispatcher child components.
    // user_id must match profile_id — GameStepWrapper passes this as userId to games.
    const enrollment = {
      id:         sessionData.enrollment?.id,
      profile_id: sessionData.link?.participant_id,
      user_id:    sessionData.link?.participant_id,
      study_id:   sessionData.link?.study_id,
      studies:    { id: sessionData.link?.study_id },
    }

    if (!node) {
      return <FullScreen><StatusCard>No activities in this session.</StatusCard></FullScreen>
    }

    const totalSteps  = nodes.length
    const progressPct = totalSteps > 0 ? (currentIndex / totalSteps) * 100 : 0

    return (
      <div data-scroll-root style={{ position: 'fixed', inset: 0, background: 'var(--bg)', display: 'flex', flexDirection: 'column', zIndex: 200, overflowY: 'auto' }}>
        <div style={{ height: 4, background: '#e9d5e4', flexShrink: 0 }}>
          <div style={{ height: '100%', background: 'var(--pk)', width: `${progressPct}%`, transition: 'width 0.4s ease' }} />
        </div>
        {/* Not above a task that counts its own parts (taskRegistry hidesSessionStepLabel: the BCAT
            threshold task, where "Step 1 of 6" stayed up for the whole task and read as its block counter) */}
        {!hidesSessionStepLabel(node) && (
          <p style={{ fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'var(--tx3)', textAlign: 'center', padding: '8px 24px 0', margin: 0, flexShrink: 0 }}>
            Step {currentIndex + 1} of {totalSteps}
          </p>
        )}
        <div data-scroll-root style={{ flex: 1, overflowY: 'auto' }}>
          {/* key: adjacent steps of the same category (e.g. two questionnaires)
              must not share a component instance — stale per-step state hangs
              the flow (Zerin baseline PHQ-8 carry-forward → LMS-14).
              The boundary is keyed the same way so a crash is scoped to the step
              that threw: it catches a step component failing on mount, which
              previously unmounted the whole tree and left a blank page with
              nothing recorded (2026-09-05). */}
          <SessionStepBoundary
            key={`b-${currentIndex}`}
            onCrash={logStepCrash}
            stepLabel={`step ${currentIndex + 1} of ${totalSteps}`}
            crashKey={`${token}_${currentIndex}`}
            canResume={() => currentIndex === 0 || readProgress(token, nodes)?.index === currentIndex}
          >
          <StepDispatcher
            key={currentIndex}
            node={node}
            enrollment={enrollment}
            scheduleId={sessionData.schedule?.id ?? null}
            studyDay={sessionData.schedule?.study_day ?? null}
            sendTime={sessionData.schedule?.send_time ?? null}
            stepIndex={currentIndex}
            totalSteps={totalSteps}
            onComplete={handleStepComplete}
            debriefHtml={debriefHtml}
            supabaseClient={sb}
            assignments={slotKeys.length > 0 || lazySlots.length > 0
              ? { ...assignments, ...expandAssignments(lateArms) }
              : null}
            stepOutputs={stepOutputs}
            slotRules={sessionData.study?.assignment_slot_rules ?? null}
            onAssigned={(slot, value) => setLateArms(prev => ({ ...prev, [slot]: value }))}
          />
          </SessionStepBoundary>
        </div>
      </div>
    )
  }

  return null
}

function FullScreen({ children }) {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)' }}>
      {children}
    </div>
  )
}

// A message with one way forward.
function RetryCard({ children, onRetry }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <StatusCard>{children}</StatusCard>
      <Button onClick={onRetry} style={{ marginTop: 24 }}>Try again</Button>
    </div>
  )
}

function StatusCard({ children }) {
  return (
    <p style={{ maxWidth: 480, padding: '0 24px', fontSize: 18, color: 'var(--tx2)', textAlign: 'center', lineHeight: 1.6, fontFamily: '"DM Sans",system-ui,sans-serif' }}>
      {children}
    </p>
  )
}

// new Date('YYYY-MM-DD') parses as UTC midnight, which renders as the
// previous day anywhere west of Greenwich — parse as local time instead.
function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d)
}

// Manual 12-hour formatting — toLocaleTimeString gives "6:00 p.m." in
// en-CA, whose trailing period doubles up against the sentence's own.
function formatSendTime(timeStr) {
  if (!timeStr) return null
  const [h, m] = timeStr.split(':').map(Number)
  if (Number.isNaN(h)) return null
  const h12 = ((h + 11) % 12) + 1
  return `${h12}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

// The next session exists but has no date yet: a calendar-date timepoint left
// "to be determined" (20260911_fixed_date_timepoints.sql), whose email goes out
// when a lab member sets the date. Before this, a participant who finished
// their baseline was told to "contact your researcher" if they heard nothing —
// and CHM135 students did exactly that, one of them unsure her answers had
// been recorded at all (2026-09-22/23).
//
// Worded for the only studies that use undated timepoints — Dana's CHM135 and
// PHL245, whose later surveys follow each term test once grades are returned
// (Norm, 2026-09-24). A future study that leaves a date open for a different
// reason needs this made per-study rather than reworded here.
const AWAITING_DATE_NEXT =
  "Your responses have been saved, and there's nothing more you need to do for now. " +
  "Your next survey will be emailed to you after you receive your grade on the course's term test."

// Whether this participant has a session in this study waiting for its date.
// Participants can read their own schedule rows ("own read" RLS). Any failure
// reads as false, which leaves the existing copy in place — this only ever
// makes a message more specific, never blocks one.
async function hasAwaitingDate(sb, studyId) {
  if (!studyId) return false
  try {
    const { data, error } = await sb
      .from('participant_schedule').select('id')
      .eq('study_id', studyId).eq('status', 'awaiting_date').limit(1)
    return !error && (data?.length ?? 0) > 0
  } catch {
    return false
  }
}

// Completion copy from complete_session_by_token's { next_contact, has_more }:
// a concrete date/time for the next interaction — from a materialized schedule
// row, or (next_contact.estimated) derived from the study design when the next
// segment hasn't materialized yet (fork gate). A study-complete line at the end
// of the graph, a soft "watch your email" line only if even the design can't
// name a date, and the old generic text for legacy no-graph studies.
// What a participant sees when a hard gate keeps a session closed. Reasons are
// session_entry_block's (20261007_hard_gates.sql); 'screened_out' has its own
// screen above. The enrollment-full wording is Norm's.
function gateClosedMessage(reason) {
  switch (reason) {
    case 'enrollment_full':
      return 'Recruitment for this study is now complete. Thanks for your interest!'
    case 'withdrawn':
      return 'You have withdrawn from this study, so this session is no longer available. Please contact the research team if you have any questions.'
    case 'study_inactive':
      return 'This study is no longer running. Thank you for your interest.'
    case 'no_consent':
    case 'gate_incomplete':
      return 'This session isn’t open yet: an earlier part of the study needs to be completed first. Please use the most recent link we emailed you, or contact the research team.'
    default:
      return 'We couldn’t open this session just now. Please try the link again in a few minutes, or contact the research team.'
  }
}

function completionMessage(info, awaitingDate = false) {
  const generic = 'You have completed this session. Thank you!'
  if (awaitingDate && !info?.next_contact?.scheduled_date) {
    return `Thank you — this session is complete! ${AWAITING_DATE_NEXT}`
  }
  if (!info) return generic

  const next = info.next_contact
  if (next?.scheduled_date) {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const nextDay = parseLocalDate(next.scheduled_date)
    const days = Math.round((nextDay - today) / 86400000)
    const time = formatSendTime(next.send_time)
    // `estimated` = derived from the design because the schedule row isn't
    // materialized yet; the date/time are still exact for a fixed-cadence study,
    // so we state them and just say to "watch for" the link rather than implying
    // it's already been sent.
    const linkLine = next.estimated
      ? 'Watch for an email with your link when it opens.'
      : 'A link will be emailed to you when it opens.'
    if (days <= 0) {
      return `Thank you — this session is complete! Your next session is later today${time ? ` at ${time}` : ''}. ${linkLine}`
    }
    const dateLabel = nextDay.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
    const when = days === 1 ? `tomorrow (${dateLabel})` : `in ${days} days (${dateLabel})`
    return `Thank you — this session is complete! Your next session is ${when}${time ? ` at ${time}` : ''}. ${linkLine}`
  }

  if (info.has_more) {
    return 'Thank you — this session is complete! Your next session is coming soon — watch your email for the link.'
  }
  if (info.has_more === false) {
    return 'Thank you — you have completed the final session of this study!'
  }
  return generic
}

// Copy for a link whose window has already closed, from get_session_by_token's
// { error: 'expired', next_session }. Someone reading this clicked a link and
// wanted to take part, so it's the single highest-intent moment we have to keep
// them in the study — the previous text ("This link is not valid.") neither
// told them they were still enrolled nor that anything else was coming. Two
// jobs, in order: remove the sense that a miss is a failure, then name the next
// session concretely so the miss converts into a forward commitment.
//
// Reassure about the OCCASIONAL miss only. This originally said a miss "doesn't
// affect your standing in the study", which is not true — adherence withdrawal
// ends participation below the required session count — and a participant
// deciding whether to keep going should not be told otherwise. Same constraint
// as MISSED_INTRO in supabase/functions/_shared/emailTemplate.ts; keep the two
// in step.
//
// Except a baseline that is still open (resendsDaily). A hold session is never
// missed: it is re-sent every day with a fresh link until it is done, so
// "window has closed ... nothing to make up" is false for it. A class-trial
// student who opened an older email read it that way and wrote in believing
// the baseline had closed (2026-10-16).
function expiredMessage(next, awaitingDate = false, resendsDaily = false) {
  if (resendsDaily) {
    return "This link has expired, but the survey is still open. We email you a new link every day until it's done, so open the most recent email from us."
  }
  return `This session's window has closed — that's completely okay. Missing the occasional session is normal, and there's nothing to make up. Just do your best to catch the ones you can. ${nextSessionSentence(next, awaitingDate)}`
}

// Copy for a link whose session was already COMPLETED, from
// get_session_by_token's { error: 'completed', next_session }. Kept strictly
// separate from expiredMessage: a completed session's link is also past its
// expiry window, and before the RPC checked completion first, these
// participants were told they'd missed a session they had actually done —
// the worst possible message to send the most diligent people in the study.
function completedMessage(next, awaitingDate = false) {
  return `You've already completed this session — thank you! ${nextSessionSentence(next, awaitingDate)}`
}

// Shared tail naming the next session, so the completed and expired screens
// can't drift apart. Null next: study finished, participant withdrawn, or the
// next segment is behind a fork gate that hasn't resolved — stay soft and
// don't promise a session we can't name.
function nextSessionSentence(next, awaitingDate = false) {
  if (!next?.scheduled_date && awaitingDate) return AWAITING_DATE_NEXT
  if (!next?.scheduled_date) {
    return "If you're expecting another session and don't hear from us, please contact your researcher."
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const nextDay = parseLocalDate(next.scheduled_date)
  const days = Math.round((nextDay - today) / 86400000)
  const time = formatSendTime(next.send_time)

  if (days <= 0) {
    return `Your next session opens later today${time ? ` at ${time}` : ''} — we'll email you a link when it does.`
  }
  const dateLabel = nextDay.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
  const when = days === 1 ? `tomorrow (${dateLabel})` : `in ${days} days (${dateLabel})`
  return `Your next session opens ${when}${time ? ` at ${time}` : ''} — we'll email you a link when it does.`
}

// A step that only closes the session -- it collects nothing, so reaching it
// means everything has been answered. See the early recordCompletion() call.
// The debrief reports only debriefed_at, which nothing stores; the completion
// token is derived from the date and stores nothing.
const CLOSING_SUBCATEGORIES = new Set(['debrief', 'completion_token'])

function isClosingStep(node) {
  const activity = node?.activity ?? node?.activities ?? {}
  return activity.category === 'daily_farewell' || CLOSING_SUBCATEGORIES.has(activity.subcategory)
}

// True when the step at `index` and every step after it are closing steps. A
// debrief with a questionnaire after it is not the end, so it does not count.
function onlyClosingStepsFrom(nodes, index) {
  return index >= 0 && index < nodes.length && nodes.slice(index).every(isClosingStep)
}

// ── Resume after refresh ────────────────────────────────────────────────────
// Per link token, in sessionStorage: survives a reload of the same tab, never
// leaks into another tab or another participant's link. Stored with the node
// count, so a protocol that changed underneath (or a corrupt entry) is ignored
// and the session simply starts from the top as it always did.
const progressKey = token => `session_progress_${token}`

function readProgress(token, nodes) {
  try {
    const p = JSON.parse(sessionStorage.getItem(progressKey(token)) || 'null')
    const n = Array.isArray(nodes) ? nodes.length : 0
    if (!p || p.n !== n || !Number.isInteger(p.index) || p.index <= 0 || p.index >= n) return null
    return { index: p.index, outputs: (p.outputs && typeof p.outputs === 'object') ? p.outputs : {} }
  } catch { return null }
}

function writeProgress(token, nodes, index, outputs) {
  try {
    const n = Array.isArray(nodes) ? nodes.length : 0
    sessionStorage.setItem(progressKey(token), JSON.stringify({ n, index, outputs }))
  } catch { /* storage full or blocked: resume is a convenience, not a guard */ }
}

function clearProgress(token) {
  try { sessionStorage.removeItem(progressKey(token)) } catch { /* ignore */ }
}

// An optional email that was declined, per link token, so a reload does not ask
// again. sessionStorage, like resume: if it is unavailable the participant is
// simply asked once more, which is harmless.
const emailDeclinedKey = token => `email_declined_${token}`

function emailDeclined(token) {
  try { return sessionStorage.getItem(emailDeclinedKey(token)) === '1' } catch { return false }
}

function markEmailDeclined(token) {
  try { sessionStorage.setItem(emailDeclinedKey(token), '1') } catch { /* ignore */ }
}
