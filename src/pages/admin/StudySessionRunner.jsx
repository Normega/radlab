// v2 — reads session_template_nodes; route param :studySessionId
import { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { dbWrite } from '../../lib/dbWrite'
import { advanceSchedule } from '../../lib/scheduleGenerator'
import StepDispatcher from '../../components/study/StepDispatcher'
import { PhysioProvider } from '../../components/study/PhysioContext'
import ConsentGate from '../../components/study/ConsentGate'
import { useStudySessionPalette } from '../../lib/studySessionPalette'
import { useScrollToTopOn } from '../../lib/scrollToTop'

const PHASE = { LOADING: 'LOADING', CONSENT: 'CONSENT', RUNNING: 'RUNNING', SAVING: 'SAVING', COMPLETE: 'COMPLETE' }

// Why the hard gate is closed, for the RA. Reasons: schedule_row_block_reason().
const CLOSED_REASON = {
  study_inactive:  'This study is switched off.',
  withdrawn:       'This participant has withdrawn from the study.',
  screened_out:    'This participant did not pass screening. Grant a retake first if they should screen again.',
  no_consent:      'This participant has not consented yet. Start with their first session.',
  enrollment_full: 'The study has reached its enrolment cap.',
  gate_incomplete: 'An earlier session has to be completed first.',
}

// Uploaded questionnaires are referenced via questionnaire_id and have no
// activities row. StepDispatcher keys off activity.category/subcategory, so
// synthesize an activity-shaped object from the questionnaire for those nodes.
function normalizeNode(n) {
  if (n.activities) return n
  if (n.questionnaires) {
    return {
      ...n,
      activities: {
        id:          n.questionnaires.id,
        category:    'questionnaire',
        subcategory: n.questionnaires.slug,
        label:       n.questionnaires.name,
      },
    }
  }
  if (n.module_id) {
    return {
      ...n,
      activities: {
        id:          n.module_id,
        category:    'training',
        subcategory: n.module_id,
        label:       n.label ?? `Training: ${n.module_id}`,
      },
    }
  }
  return n
}

export default function StudySessionRunner() {
  const { id: studyId, enrollmentId, studySessionId } = useParams()
  const navigate   = useNavigate()
  const location   = useLocation()
  const isSimMode  = new URLSearchParams(location.search).get('sim') === '1'
  const [phase,       setPhase]       = useState(PHASE.LOADING)
  const [currentStep, setCurrentStep] = useState(0)
  // Each step starts at the top of the page (see scrollToTop.js).
  useScrollToTopOn(currentStep)
  useStudySessionPalette()

  // Fetch enrollment (for participant context and debrief HTML)
  const { data: enrollment, isLoading: enrollLoading } = useQuery({
    queryKey: ['enrollment', enrollmentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('study_enrollments')
        .select(`
          id, profile_id, external_id, status, consent_date,
          studies!study_id(
            id, name, consent_required, active_consent_form_id,
            study_debrief_forms:active_debrief_form_id(html_content)
          )
        `)
        .eq('id', enrollmentId)
        .single()
      if (error) throw error
      return data
    },
  })

  // Fetch session template nodes for this study_session
  const { data: nodes = [], isLoading: nodesLoading } = useQuery({
    queryKey: ['session-nodes', studySessionId],
    enabled: !!studySessionId,
    queryFn: async () => {
      const { data: sessionRow, error: se } = await supabase
        .from('study_sessions')
        .select('session_template_id')
        .eq('id', studySessionId)
        .single()
      if (se) throw se

      const { data, error } = await supabase
        .from('session_template_nodes')
        .select('id, order_index, label, activity_id, questionnaire_id, module_id, activities!activity_id(id, category, subcategory, label), questionnaires!questionnaire_id(id, slug, name)')
        .eq('session_template_id', sessionRow.session_template_id)
        .order('order_index', { ascending: true })
      if (error) throw error
      return (data ?? []).map(normalizeNode)
    },
  })

  // Find the participant_schedule row for this session (for completion tracking)
  // together with the hard gate's answer for it (CLAUDE.md "Hard gates"). Without
  // a row there is nothing to mark complete, so the runner says so at the start
  // instead of showing "complete" at the end with nothing recorded.
  const { data: slot, isLoading: slotLoading, error: slotError } = useQuery({
    queryKey: ['sched-row', enrollmentId, studySessionId, isSimMode],
    enabled: !!enrollment?.profile_id && !!studySessionId,
    // Asked once, before the session starts. A refetch part-way (the window
    // regaining focus) must not replace the step a participant is on.
    staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from('participant_schedule')
        .select('id, status, completed_at')
        .eq('participant_id', enrollment.profile_id)
        .eq('study_session_id', studySessionId)
        .order('scheduled_date', { ascending: true })
      if (error) throw error
      const row = (rows ?? []).find(r => !r.completed_at) ?? rows?.[0] ?? null
      if (!row || isSimMode) return { row, block: null }
      const { data: block, error: gateErr } = await supabase.rpc('admin_session_block', { p_schedule_id: row.id })
      if (gateErr) throw gateErr
      return { row, block }
    },
  })
  const scheduleRow = slot?.row ?? null

  const isLoading = enrollLoading || nodesLoading || slotLoading

  // Fails closed: a check that could not run does not open the session.
  const closedMessage = isSimMode || isLoading ? null
    : slotError && !slot ? `This session could not be checked, so it was not opened: ${slotError.message}`
    : !scheduleRow       ? 'This session is not on this participant’s schedule, so nothing could be marked complete. Go back to the study and start it from there.'
    : slot.block         ? (CLOSED_REASON[slot.block] ?? `This session is closed (${slot.block}).`)
    : null

  // In-lab participants consent here, on the lab computer, before step 1.
  // EnrollmentPanel leaves consent_date null for a study with a consent form.
  const needsConsent = !!(
    enrollment?.studies?.consent_required &&
    enrollment?.studies?.active_consent_form_id &&
    !enrollment?.consent_date
  )
  const firstPhase = nodes.length > 0 ? PHASE.RUNNING : PHASE.COMPLETE

  // Only ever leaves LOADING: a background refetch of the enrollment (which
  // flips needsConsent once consent is recorded) must not reset a running session.
  useEffect(() => {
    if (isLoading) return
    setPhase(p => p === PHASE.LOADING ? (needsConsent ? PHASE.CONSENT : firstPhase) : p)
  }, [isLoading, needsConsent, firstPhase])

  // The RA is signed in, not the participant, so record_consent (auth.uid())
  // cannot be used; write the participant's own enrollment. The first answer
  // stands, as in record_consent: only a row with no consent yet is updated.
  async function recordConsent(scope) {
    const { data, error } = await supabase
      .from('study_enrollments')
      .update({ consent_date: new Date().toISOString(), consent_scope: scope })
      .eq('id', enrollmentId)
      .is('consent_date', null)
      .select('id')
    if (error) return { error }
    if (data?.length) return { error: null }
    // No row updated: either consent was already on record, or RLS refused silently.
    const { data: row } = await supabase
      .from('study_enrollments')
      .select('consent_date')
      .eq('id', enrollmentId)
      .maybeSingle()
    return row?.consent_date
      ? { error: null }
      : { error: new Error('Consent could not be saved. Please ask the researcher.') }
  }

  const advanceStep = useMutation({
    mutationFn: async () => {
      const newStep = currentStep + 1
      const isDone  = newStep >= nodes.length

      if (isDone && scheduleRow?.id) {
        // Both writes are checked: an RLS denial or a zero-row update used to
        // show COMPLETE with nothing saved. A failure throws, so the RA sees a
        // retry instead of the complete screen.
        const now = new Date().toISOString()
        const sched = await dbWrite(
          supabase
            .from('participant_schedule')
            .update({ status: 'completed', completed_at: now })
            .eq('id', scheduleRow.id)
            .select('id'),
          'participant_schedule.completed (admin runner)',
          { expectRows: true },
        )
        if (!sched.ok) throw new Error('The session could not be marked complete.')

        // Mark enrollment in-progress or completed
        const { data: allRows, error: rowsErr } = await supabase
          .from('participant_schedule')
          .select('id, status')
          .eq('participant_id', enrollment.profile_id)
          .eq('study_id', studyId)
        if (rowsErr) throw new Error("The participant's schedule could not be read.")
        const allDone = allRows.every(r => r.status === 'completed')
        const enr = await dbWrite(
          supabase
            .from('study_enrollments')
            .update({ status: allDone ? 'completed' : 'in_progress' })
            .eq('id', enrollmentId)
            .select('id'),
          'study_enrollments.status (admin runner)',
          { expectRows: true },
        )
        if (!enr.ok) throw new Error("The participant's enrollment status could not be updated.")

        if (!allDone) {
          await advanceSchedule(enrollment.profile_id, studyId, scheduleRow.id)
        }
      }

      return { newStep, isDone }
    },
    onSuccess: ({ newStep, isDone }) => {
      if (isDone) {
        setPhase(PHASE.COMPLETE)
      } else {
        setCurrentStep(newStep)
        setPhase(PHASE.RUNNING)
      }
    },
  })

  async function handleStepComplete() {
    setPhase(PHASE.SAVING)
    advanceStep.mutate()
  }

  const externalId    = enrollment?.external_id ?? ''
  const debriefHtml   = enrollment?.studies?.study_debrief_forms?.html_content ?? null
  const totalSteps    = nodes.length
  const node          = nodes[currentStep]
  const activity      = node?.activities
  const stepLabel     = node
    ? `Step ${currentStep + 1} of ${totalSteps} — ${activity?.label ?? activity?.subcategory ?? ''}`
    : ''
  const progressPct   = totalSteps > 0 ? (currentStep / totalSteps) * 100 : 0

  // PhysioProvider always wraps the full tree so the belt connection (BT + calib)
  // survives phase transitions like SAVING, which previously unmounted the provider
  // and reset the connection to IDLE before the Breath Belt step could use it.
  return (
    <PhysioProvider isSimMode={isSimMode}>
      {(isLoading || phase === PHASE.LOADING) ? (
        <div data-scroll-root style={S.fullScreen}>
          <p style={S.loadingText}>Loading session…</p>
        </div>
      ) : closedMessage && currentStep === 0 && phase !== PHASE.COMPLETE ? (
        <div data-scroll-root style={S.fullScreen}>
          <div style={S.completeBox}>
            <h1 style={S.completeTitle}>Session not opened</h1>
            <p style={S.completeBody}>{closedMessage}</p>
            <button style={S.btnPrimary} onClick={() => navigate(`/admin/studies/${studyId}`)}>
              Return to study
            </button>
          </div>
        </div>
      ) : phase === PHASE.CONSENT ? (
        <div data-scroll-root style={S.fullScreen}>
          <ConsentGate
            studyId={studyId}
            participantId={enrollment.profile_id}
            supabaseClient={supabase}
            recordConsent={recordConsent}
            onComplete={() => setPhase(firstPhase)}
          />
        </div>
      ) : phase === PHASE.COMPLETE ? (
        <div data-scroll-root style={S.fullScreen}>
          <div style={S.completeBox}>
            <div style={S.checkmark}>✓</div>
            <h1 style={S.completeTitle}>Session Complete</h1>
            <p style={S.completeBody}>
              {externalId
                ? <>Participant <span style={S.monoInline}>{externalId}</span> has finished this session.</>
                : 'Session complete.'}
            </p>
            <button style={S.btnPrimary} onClick={() => navigate(`/admin/studies/${studyId}`)}>
              Return to Study →
            </button>
          </div>
        </div>
      ) : phase === PHASE.SAVING ? (
        <div data-scroll-root style={S.fullScreen}>
          {advanceStep.isError ? (
            <div style={S.completeBox}>
              <h1 style={S.completeTitle}>Not saved yet</h1>
              <p style={S.completeBody}>
                {advanceStep.error?.message} The participant's answers are recorded; only the
                session's completion is missing. Check the connection and try again.
              </p>
              <button style={S.btnPrimary} onClick={() => advanceStep.mutate()}>
                Try again
              </button>
            </div>
          ) : (
            <p style={S.loadingText}>Saving…</p>
          )}
        </div>
      ) : (
        <div data-scroll-root style={S.fullScreen}>
          <div style={S.progressBarWrap}>
            <div style={{ ...S.progressBarFill, width: `${progressPct}%` }} />
          </div>
          {!['game', 'physio', 'training'].includes(activity?.category) && <p style={S.stepLabel}>{stepLabel}</p>}

          <div data-scroll-root style={S.stepContent}>
            {node ? (
              // key: adjacent steps of the same category (two questionnaires in
              // a row -- here PANAS then PHQ-4) must not share a component
              // instance. Without it the wrapper's submit lock carried over from
              // PANAS and froze two live sessions on PHQ-4 (2026-08-20).
              // SessionEntry and SessionDemoModal already key their own.
              <StepDispatcher
                key={currentStep}
                node={node}
                enrollment={enrollment}
                scheduleId={scheduleRow?.id}
                stepIndex={currentStep}
                totalSteps={totalSteps}
                onComplete={handleStepComplete}
                debriefHtml={debriefHtml}
                isSimMode={isSimMode}
              />
            ) : (
              <p style={S.loadingText}>No content at step {currentStep}</p>
            )}
          </div>
        </div>
      )}
    </PhysioProvider>
  )
}

const S = {
  fullScreen:       { position: 'fixed', inset: 0, background: 'var(--bg)', display: 'flex', flexDirection: 'column', zIndex: 200, overflowY: 'auto' },
  progressBarWrap:  { height: 4, background: '#e9d5e4', flexShrink: 0 },
  progressBarFill:  { height: '100%', background: 'var(--pk)', transition: 'width 0.4s ease' },
  stepLabel:        { fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'var(--tx3)', textAlign: 'center', padding: '8px 24px 0', margin: 0, flexShrink: 0 },
  stepContent:      { flex: 1, overflowY: 'auto' },
  loadingText:      { textAlign: 'center', padding: '80px 24px', fontSize: 16, color: 'var(--tx3)', fontFamily: '"DM Sans",system-ui,sans-serif' },
  completeBox:      { maxWidth: 480, margin: 'auto', padding: '60px 32px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center' },
  checkmark:        { width: 64, height: 64, borderRadius: '50%', background: '#f0fdf4', border: '2px solid #86efac', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, color: '#15803d' },
  completeTitle:    { fontFamily: '"DM Serif Display",Georgia,serif', fontSize: 30, fontWeight: 400, color: 'var(--tx)', margin: 0 },
  completeBody:     { fontSize: 15, color: 'var(--tx2)', fontFamily: '"DM Sans",system-ui,sans-serif', margin: 0, lineHeight: 1.6 },
  monoInline:       { fontFamily: '"Space Mono",monospace', fontSize: 14, color: 'var(--tx)' },
  btnPrimary:       { background: 'var(--pkd)', color: '#fff', border: 'none', borderRadius: 10, padding: '12px 28px', fontSize: 15, fontWeight: 600, cursor: 'pointer', fontFamily: '"DM Sans",system-ui,sans-serif', marginTop: 8 },
}
