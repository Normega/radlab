// v2
import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { createParticipantAccount } from '../../lib/createParticipantAccount'
import { buildEnrollmentSchedule } from '../../lib/enrollmentSchedule'
import { createSessionParticipant } from '../../lib/createSessionParticipant'

// ── Simulate ──────────────────────────────────────────────────────────────────
// Creates a throwaway enrollment + participant_schedule row for the first
// study session, then navigates to the runner with ?sim=1.
//
// The enrollment is a real row in the study, so it MUST carry is_test or the
// export counts it as a participant (one did, in Liliana Study 3 — Paid, Dec
// 2026). A trigger (20261215_sim_is_test_and_close_liliana3) sets the flag on
// any SIM_ insert as well; this is the first line, not the only one.
export async function startSimulation({ study, navigate }) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not signed in.')

  const now = new Date().toISOString()
  const externalId = `SIM_${Date.now()}`

  // Create the enrollment (profile_id = current admin user so RLS passes)
  const { data: enrollment, error: enrollErr } = await supabase
    .from('study_enrollments')
    .insert({
      study_id:    study.id,
      profile_id:  user.id,
      external_id: externalId,
      enrolled_by: user.id,
      enrolled_at: now,
      consent_date: now,
      status:      'enrolled',
      is_test:     true,
    })
    .select('id')
    .single()
  if (enrollErr) throw enrollErr

  // Fetch the first study_session for this study
  const { data: sessions, error: sessErr } = await supabase
    .from('study_sessions')
    .select('id, send_time')
    .eq('study_id', study.id)
    .order('order_index', { ascending: true })
    .limit(1)
  if (sessErr) throw sessErr
  if (!sessions || sessions.length === 0) throw new Error('No sessions in this study. Add a session first.')

  const studySession = sessions[0]

  // Create a participant_schedule row so the runner can mark completion
  const { error: schedErr } = await supabase
    .from('participant_schedule')
    .insert({
      participant_id:   user.id,
      study_id:         study.id,
      study_session_id: studySession.id,
      scheduled_date:   now.slice(0, 10),
      send_time:        studySession.send_time ?? '09:00',
      status:           'pending',
    })
  if (schedErr) throw schedErr

  navigate(`/admin/studies/${study.id}/session/${enrollment.id}/${studySession.id}?sim=1`)
}

function useEnrollments(studyId) {
  return useQuery({
    queryKey: ['enrollments', studyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('study_enrollments')
        .select('id, profile_id, external_id, contact_email, student_number, enrolled_at, consent_date, status, notes, withdrawal_reason, withdrawal_note, profiles!profile_id(display_name)')
        .eq('study_id', studyId)
        .order('enrolled_at', { ascending: false })
      if (error) throw error
      return data ?? []
    },
  })
}

// Latest screening attempt per participant, for the retake button and its
// warning. One row per participant per attempt and well under PostgREST's
// 1000-row cap for a single study; page it if a study ever outgrows that.
function useLatestScreeners(studyId) {
  return useQuery({
    queryKey: ['screeners', studyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('screener_results')
        .select('participant_id, phase1_passed, phase2_passed, phase2_outcome, phase1_answers, screened_at')
        .eq('study_id', studyId)
        .order('screened_at', { ascending: false })
      if (error) throw error
      const latest = new Map()
      for (const r of data ?? []) if (!latest.has(r.participant_id)) latest.set(r.participant_id, r)
      return latest
    },
  })
}

/**
 * Why this participant was screened out — 'safety' for the two exclusions the
 * REB approved to protect them (PHQ-8 above 9, or saying participation could
 * cause them excessive distress), 'criteria' for everything else, null if they
 * passed or have not been screened. The team may grant a retake either way;
 * 'safety' only changes what the confirmation says.
 */
function screenOutKind(r) {
  if (!r) return null
  if (r.phase1_passed && r.phase2_passed) return null
  if (r.phase2_outcome === 'fail_high') return 'safety'
  const distress = (Array.isArray(r.phase1_answers) ? r.phase1_answers : [])
    .find(a => a?.id === 'p1_distress')
  if (distress?.answer === 'yes') return 'safety'
  return 'criteria'
}

function useScheduleForEnrollment(studyId, profileId) {
  return useQuery({
    queryKey: ['enroll-schedule', studyId, profileId],
    enabled:  !!studyId && !!profileId,
    queryFn:  async () => {
      const { data, error } = await supabase
        .from('participant_schedule')
        .select('id, study_session_id, status, completed_at, study_sessions(label, order_index, day_number)')
        .eq('participant_id', profileId)
        .eq('study_id', studyId)
        .order('created_at', { ascending: true })
      if (error) throw error
      return data ?? []
    },
  })
}

export default function EnrollmentPanel({ study }) {
  const navigate = useNavigate()
  const qc       = useQueryClient()
  const [showForm,    setShowForm]    = useState(false)
  const [externalId,  setExternalId]  = useState('')
  const [enrollError, setEnrollError] = useState(null)
  const [expanded,    setExpanded]    = useState(null) // enrollmentId with sessions visible

  const { data: enrollments = [], isLoading } = useEnrollments(study.id)
  const { data: screeners = new Map() } = useLatestScreeners(study.id)
  const [retakeLink, setRetakeLink] = useState(null)

  // A study whose sessions set assignments mid-way (studies.assignment_slot_rules: Breath Attention)
  // runs only from the participant's own session link: the admin runner has no slot rules and is
  // signed in as the RA, so route_by_score / draw_assignment cannot work there (2026-12-21, TEST-001).
  // For these the RA enrolls with the SONA ID, or as a test participant, through the same Edge
  // Function as "Generate link" (study code, hard gate, is_test), and starts the link on this computer.
  const runsFromLink = !!study.assignment_slot_rules && Object.keys(study.assignment_slot_rules).length > 0
  const [sonaId,  setSonaId]  = useState('')
  const [isTest,  setIsTest]  = useState(false)
  const [started, setStarted] = useState(null)   // { code, token } of the participant just enrolled

  const enrollByLink = useMutation({
    mutationFn: async () => {
      const id = sonaId.trim()
      if (!id && !isTest) throw new Error("Enter the participant's SONA ID, or tick Test participant.")
      return createSessionParticipant({ studyId: study.id, sonaId: id || null, isTest })
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['enrollments', study.id] })
      setStarted({ code: res.studyCode ?? null, token: res.token })
      setSonaId('')
      setIsTest(false)
      setShowForm(false)
      setEnrollError(null)
    },
    onError: (e) => setEnrollError(e.message),
  })

  const enroll = useMutation({
    mutationFn: async () => {
      const pid = externalId.trim()
      if (!pid) throw new Error('Participant ID is required.')

      const dupe = enrollments.find(
        e => e.external_id?.toLowerCase() === pid.toLowerCase() && e.status !== 'withdrawn'
      )
      if (dupe) throw new Error(`ID "${pid}" is already enrolled in this study.`)

      const { data: { user } } = await supabase.auth.getUser()
      const { userId, error: createErr } = await createParticipantAccount(pid, study.id)
      if (createErr) throw createErr

      // consent_date stays null when the study has a consent form, so the
      // session runner shows it before step 1. Stamping it here skipped the
      // form for every in-lab participant (Breath Belt, 2026-09-29), the same
      // defect create_anonymous_participant once had.
      const now = new Date().toISOString()
      const needsConsent = !!(study.consent_required && study.active_consent_form_id)
      const { data: enrollment, error: insertErr } = await supabase
        .from('study_enrollments')
        .insert({
          study_id:    study.id,
          profile_id:  userId,
          external_id: pid,
          enrolled_by: user.id,
          enrolled_at: now,
          consent_date: needsConsent ? null : now,
          status:      'enrolled',
        })
        .select('id')
        .single()
      if (insertErr) throw insertErr

      await buildEnrollmentSchedule(userId, study.id)

      return enrollment.id
    },
    onSuccess: (enrollmentId) => {
      qc.invalidateQueries({ queryKey: ['enrollments', study.id] })
      setExternalId('')
      setShowForm(false)
      setEnrollError(null)
      setExpanded(enrollmentId)
    },
    onError: (e) => setEnrollError(e.message),
  })

  // Re-opens the screener for one more attempt and hands back a fresh link —
  // these participants hold no live one, and auto-enroll will not mint a link
  // for an enrollment whose schedule already exists. The RA sends the link on.
  const grantRetake = useMutation({
    mutationFn: async (id) => {
      const { data, error } = await supabase.rpc('grant_screener_retake', { p_enrollment_id: id })
      if (error) throw error
      return data
    },
    onSuccess: (data, id) => {
      const row = enrollments.find(x => x.id === id)
      setRetakeLink({
        externalId: row?.external_id ?? '',
        url:        `${window.location.origin}/s/${data.token}`,
        expiresAt:  data.expires_at,
      })
      qc.invalidateQueries({ queryKey: ['enrollments', study.id] })
      qc.invalidateQueries({ queryKey: ['screeners', study.id] })
    },
    onError: (err) => window.alert(`Could not grant a retake: ${err.message}`),
  })

  function confirmRetake(e) {
    const kind = screenOutKind(screeners.get(e.profile_id))
    const warning = kind === 'safety'
      ? `${e.external_id} was screened out for a safety reason — a PHQ-8 above 9, or saying that taking part could cause them excessive distress. That exclusion is a protection, not a mis-click, and the screen they saw named the reason, so a second attempt is not an independent measurement.\n\nGrant a retake anyway?`
      : `Allow ${e.external_id} one more screening attempt?`
    if (!window.confirm(`${warning}\n\nBoth attempts are kept and appear separately in the export.`)) return
    grantRetake.mutate(e.id)
  }

  const withdraw = useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase
        .from('study_enrollments')
        .update({ status: 'withdrawn' })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['enrollments', study.id] }),
  })

  return (
    <div style={{ marginTop: 36 }}>
      <div style={S.sectionHeader}>
        <h2 style={S.sectionTitle}>Enrolled Participants</h2>
        <button style={S.btnPrimary} onClick={() => { setShowForm(v => !v); setEnrollError(null) }}>
          {showForm ? 'Cancel' : 'Enroll New Participant'}
        </button>
      </div>

      {retakeLink && (
        <div style={S.enrollForm}>
          <label style={S.fieldLabel}>Retake link for {retakeLink.externalId}</label>
          <p style={S.muted}>
            Send this to the participant. It re-opens the screener for one attempt and expires {fmtDate(retakeLink.expiresAt)}.
          </p>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <span style={{ ...S.mono, flex: 1, wordBreak: 'break-all' }}>{retakeLink.url}</span>
            <button style={S.actionBtn} onClick={() => navigator.clipboard?.writeText(retakeLink.url)}>Copy</button>
            <button style={S.actionBtn} onClick={() => setRetakeLink(null)}>Dismiss</button>
          </div>
        </div>
      )}

      {started && (
        <div style={S.enrollForm}>
          <label style={S.fieldLabel}>Enrolled</label>
          {started.code && (
            <p style={S.studyCode}>{started.code}</p>
          )}
          <p style={S.muted}>
            {started.code
              ? 'Write this study code on the log sheet and name the physiology file with it. '
              : ''}
            The session opens on this computer, starting with the consent form.
          </p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button style={S.btnPrimary} onClick={() => navigate(`/s/${started.token}`)}>
              Start session on this computer →
            </button>
            <button style={S.actionBtn} onClick={() => setStarted(null)}>Close</button>
          </div>
        </div>
      )}

      {showForm && runsFromLink && (
        <div style={S.enrollForm}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={S.fieldLabel}>SONA ID</label>
            <div style={{ display: 'flex', gap: 10 }}>
              <input
                style={{ ...S.input, flex: 1, opacity: isTest ? 0.6 : 1 }}
                placeholder={isTest ? 'Not needed for a test participant' : "The participant's SONA ID"}
                value={sonaId}
                onChange={e => setSonaId(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && enrollByLink.mutate()}
              />
              <button
                style={{ ...S.btnPrimary, opacity: enrollByLink.isPending ? 0.7 : 1 }}
                onClick={() => { setEnrollError(null); enrollByLink.mutate() }}
                disabled={enrollByLink.isPending}
              >
                {enrollByLink.isPending ? 'Enrolling…' : 'Enroll'}
              </button>
            </div>
            <label style={S.checkRow}>
              <input type="checkbox" checked={isTest} onChange={e => setIsTest(e.target.checked)} />
              <span>
                Test participant: not a real participant. Kept out of the real randomization and marked as
                test data in the export.
              </span>
            </label>
          </div>
          {enrollError && <p style={S.errMsg}>{enrollError}</p>}
        </div>
      )}

      {showForm && !runsFromLink && (
        <div style={S.enrollForm}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={S.fieldLabel}>External Participant ID</label>
            <div style={{ display: 'flex', gap: 10 }}>
              <input
                style={{ ...S.input, flex: 1 }}
                placeholder="e.g. P-001"
                value={externalId}
                onChange={e => setExternalId(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && enroll.mutate()}
              />
              <button
                style={{ ...S.btnPrimary, opacity: enroll.isPending ? 0.7 : 1 }}
                onClick={() => { setEnrollError(null); enroll.mutate() }}
                disabled={enroll.isPending}
              >
                {enroll.isPending ? 'Enrolling…' : 'Enroll'}
              </button>
            </div>
          </div>
          {enrollError && <p style={S.errMsg}>{enrollError}</p>}
        </div>
      )}

      {isLoading ? (
        <p style={S.muted}>Loading…</p>
      ) : enrollments.length === 0 ? (
        <div style={S.empty}>
          <p style={S.emptyText}>No participants enrolled yet.</p>
        </div>
      ) : (
        <div style={S.tableWrap}>
          <table style={S.table}>
            <thead>
              <tr>
                {['ID', 'Email', 'Student #', 'Enrolled', 'Consent', 'Status', 'Sessions'].map(h => (
                  <th key={h} style={S.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {enrollments.map(e => (
                <React.Fragment key={e.id}>
                  <tr style={S.tr}>
                    <td style={S.td}><span style={S.mono}>{e.external_id || '—'}</span></td>
                    <td style={S.td}><span style={S.mono}>{e.contact_email || '—'}</span></td>
                    <td style={S.td}><span style={S.mono}>{e.student_number || '—'}</span></td>
                    <td style={S.td}><span style={S.mono}>{fmtDate(e.enrolled_at)}</span></td>
                    <td style={S.td}><span style={S.mono}>{fmtDate(e.consent_date)}</span></td>
                    <td style={S.td}>
                      <span title={e.withdrawal_reason || undefined}>
                        <StatusBadge status={e.status} />
                      </span>
                      {e.withdrawal_note && (
                        <div style={S.withdrawalNote}>&ldquo;{e.withdrawal_note}&rdquo;</div>
                      )}
                    </td>
                    <td style={S.td}>
                      <div style={S.actions}>
                        {e.status !== 'withdrawn' && (
                          <button
                            style={S.actionBtn}
                            onClick={() => setExpanded(v => v === e.id ? null : e.id)}
                          >
                            {expanded === e.id ? 'Hide sessions ▲' : 'Sessions ▼'}
                          </button>
                        )}
                        {e.status !== 'withdrawn' && screenOutKind(screeners.get(e.profile_id)) && (
                          <button
                            style={S.actionBtn}
                            onClick={() => confirmRetake(e)}
                            disabled={grantRetake.isPending}
                          >
                            Allow retake
                          </button>
                        )}
                        {e.status !== 'withdrawn' && (
                          <button
                            style={{ ...S.actionBtn, color: 'var(--tx3)' }}
                            onClick={() => { if (window.confirm(`Withdraw ${e.external_id}?`)) withdraw.mutate(e.id) }}
                          >
                            Withdraw
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  {expanded === e.id && e.profile_id && (
                    <tr>
                      <td colSpan={6} style={{ padding: '0 0 0 24px', background: 'var(--bgp)' }}>
                        <SessionsSubrow
                          studyId={study.id}
                          enrollmentId={e.id}
                          profileId={e.profile_id}
                          navigate={navigate}
                          runsFromLink={runsFromLink}
                        />
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function SessionsSubrow({ studyId, enrollmentId, profileId, navigate, runsFromLink }) {
  const { data: scheduleRows = [], isLoading } = useScheduleForEnrollment(studyId, profileId)
  const [opening, setOpening] = useState(null)

  // A link-run study (see runsFromLink above) opens the participant's own session link for this row.
  // admin_session_link asks the hard gate first and reuses the row's live link, so a closed browser
  // resumes from the same token (20261221_lab_enrollment_links.sql).
  async function run(row) {
    if (!runsFromLink) {
      navigate(`/admin/studies/${studyId}/session/${enrollmentId}/${row.study_session_id}`)
      return
    }
    setOpening(row.id)
    const { data, error } = await supabase.rpc('admin_session_link', { p_schedule_id: row.id })
    setOpening(null)
    if (error || !data?.token) {
      window.alert(`The session could not be opened: ${error?.message ?? 'no link came back'}`)
      return
    }
    navigate(`/s/${data.token}`)
  }

  if (isLoading) return <p style={{ ...S.muted, padding: '12px 0' }}>Loading sessions…</p>
  if (!scheduleRows.length) return <p style={{ ...S.muted, padding: '12px 0' }}>No sessions scheduled.</p>

  return (
    <div style={{ padding: '10px 0 10px 0', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {scheduleRows.map(row => {
        const isDone = row.status === 'completed'
        const label  = row.study_sessions?.label
          || `Day ${row.study_sessions?.day_number ?? '?'}`
        return (
          <div key={row.id} style={S.sessionChip}>
            <span style={S.sessionChipLabel}>{label}</span>
            <SessionStatusDot status={row.status} />
            {!isDone && (
              <button
                style={S.runBtn}
                onClick={() => run(row)}
                disabled={opening === row.id}
              >
                {opening === row.id ? 'Opening…' : 'Run →'}
              </button>
            )}
            {isDone && (
              <span style={S.doneLabel}>Done</span>
            )}
          </div>
        )
      })}
    </div>
  )
}

function SessionStatusDot({ status }) {
  const color = status === 'completed' ? '#15803d' : status === 'in_progress' ? '#1d4ed8' : '#d1d5db'
  return <span style={{ width: 7, height: 7, borderRadius: '50%', background: color, flexShrink: 0 }} />
}

function StatusBadge({ status }) {
  const map = {
    enrolled:    { bg: '#f4f4f5', color: '#52525b' },
    in_progress: { bg: '#eff6ff', color: '#1d4ed8' },
    completed:   { bg: '#f0fdf4', color: '#15803d' },
    withdrawn:   { bg: '#fef2f2', color: '#b91c1c' },
  }
  const c = map[status] ?? map.enrolled
  return (
    <span style={{ fontFamily: '"Space Mono",monospace', fontSize: 12, borderRadius: 6, padding: '2px 7px', background: c.bg, color: c.color }}>
      {status}
    </span>
  )
}

function fmtDate(ts) {
  if (!ts) return '—'
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

const S = {
  sectionHeader:   { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  sectionTitle:    { fontFamily: '"DM Serif Display",Georgia,serif', fontSize: 28, fontWeight: 400, color: 'var(--tx)', margin: 0 },
  btnPrimary:      { display: 'inline-block', background: 'var(--pkd)', color: '#fff', border: 'none', borderRadius: 9, padding: '9px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: '"DM Sans",system-ui,sans-serif', whiteSpace: 'nowrap' },
  enrollForm:      { display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16, background: 'var(--bgc)', border: '1px solid var(--bd)', borderRadius: 10, padding: '16px 20px' },
  fieldLabel:      { fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'var(--tx3)', textTransform: 'uppercase', letterSpacing: '0.06em' },
  input:           { fontSize: 14, fontFamily: '"DM Sans",system-ui,sans-serif', border: '1px solid var(--bd)', borderRadius: 8, padding: '8px 12px', color: 'var(--tx)', background: '#fff', minWidth: 160 },
  errMsg:          { fontSize: 14, color: '#e04', background: '#fff0f0', border: '1px solid #fcc', borderRadius: 8, padding: '8px 14px', margin: 0 },
  muted:           { fontSize: 14, color: 'var(--tx3)', fontFamily: '"DM Sans",system-ui,sans-serif' },
  studyCode:       { fontFamily: '"Space Mono",monospace', fontSize: 36, color: 'var(--tx)', margin: 0, letterSpacing: '0.08em' },
  checkRow:        { display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 14, color: 'var(--tx2)', fontFamily: '"DM Sans",system-ui,sans-serif', cursor: 'pointer' },
  empty:           { textAlign: 'center', padding: '32px 0' },
  emptyText:       { fontFamily: '"DM Serif Display",Georgia,serif', fontSize: 16, color: 'var(--tx)', margin: 0 },
  tableWrap:       { overflowX: 'auto', borderRadius: 10, border: '1px solid var(--bd)', background: '#fff' },
  table:           { width: '100%', borderCollapse: 'collapse' },
  th:              { fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'var(--tx3)', textAlign: 'left', padding: '10px 16px', borderBottom: '1px solid var(--bd)', textTransform: 'uppercase', letterSpacing: '0.06em' },
  tr:              { borderBottom: '1px solid var(--bd)' },
  td:              { padding: '12px 16px', verticalAlign: 'middle' },
  mono:            { fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'var(--tx2)' },
  withdrawalNote:  { marginTop: 4, fontSize: 12, fontStyle: 'italic', color: 'var(--tx3)', maxWidth: 220 },
  actions:         { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' },
  actionBtn:       { background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, color: 'var(--pkd)', padding: 0, fontFamily: '"DM Sans",system-ui,sans-serif', fontWeight: 600 },
  sessionChip:     { display: 'flex', alignItems: 'center', gap: 7, background: '#fff', border: '1px solid var(--bd)', borderRadius: 8, padding: '6px 10px' },
  sessionChipLabel:{ fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'var(--tx2)' },
  runBtn:          { background: 'var(--pkd)', color: '#fff', border: 'none', borderRadius: 6, padding: '3px 9px', fontSize: 12, cursor: 'pointer', fontFamily: '"DM Sans",system-ui,sans-serif', fontWeight: 600 },
  doneLabel:       { fontFamily: '"Space Mono",monospace', fontSize: 12, color: '#15803d' },
}
