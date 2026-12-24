import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { joinParams, joinRequest, joinOutcome, COMPLETED_VIEW } from '../lib/joinParams'
import { readReentryKeys } from '../lib/reentryKeys'

const ENROLL_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/auto-enroll`
const RESEARCH_EMAIL = 'research@radlab.zone'

function postEnroll(body) {
  return fetch(ENROLL_URL, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
    body:    JSON.stringify(body),
  }).then(r => r.json().then(data => ({ ok: r.ok, data })))
}

export default function StudyJoin() {
  const navigate    = useNavigate()
  const [error, setError] = useState(null)
  // A finished participant who opened the join link again (auto-enroll's
  // code 'already_completed'): a thank-you, not the error view.
  const [completed, setCompleted] = useState(false)
  // Set when a returning multi-day participant opened the link on a new browser
  // and auto-enroll emailed their session link: { hint } (a masked address).
  const [emailed, setEmailed] = useState(null)
  // Set when auto-enroll refuses the join because the participant is active in
  // another study of the same exclusion group (studies.exclusion_group).
  const [exclusion, setExclusion] = useState(null) // { message, body }
  const [mailState, setMailState] = useState('idle') // idle | sending | sent | error
  const [mailError, setMailError] = useState(null)

  useEffect(() => {
    // Query string or fragment (src/lib/joinParams.js): a separate-identity
    // study's Prolific link carries the ids after `#`, which no server sees.
    const params = joinParams(window.location)
    const body = joinRequest(params, readReentryKeys(params.get('study_id')))

    if (!body) {
      setError('This link is missing required information. Please use the link provided by your study team.')
      return
    }
    const { study_id, external_id, source } = body

    postEnroll(body)
      .then(({ ok, data }) => {
        const outcome = joinOutcome(ok, data)
        if (outcome.kind === 'exclusion') {
          setExclusion({ message: outcome.message, body: { study_id, external_id, source } })
        } else if (outcome.kind === 'completed') {
          setCompleted(true)
        } else if (outcome.kind === 'emailed') {
          setEmailed({ hint: outcome.hint })
        } else if (outcome.kind === 'error') {
          setError(outcome.message)
        } else {
          navigate(`/s/${outcome.token}`, { replace: true })
        }
      })
      .catch(() => setError('A network error occurred. Please check your connection and try again.'))
  }, [])

  function requestWithdrawLink() {
    setMailState('sending')
    setMailError(null)
    postEnroll({ ...exclusion.body, action: 'send_exclusion_withdraw_link' })
      .then(({ ok, data }) => {
        if (ok && (data.status === 'sent' || data.status === 'already_sent')) {
          setMailState('sent')
        } else {
          setMailState('error')
          setMailError(data.error ?? `We couldn't send the email. Please write to ${RESEARCH_EMAIL} with your SONA ID.`)
        }
      })
      .catch(() => {
        setMailState('error')
        setMailError('A network error occurred. Please check your connection and try again.')
      })
  }

  return (
    <>
      <style>{`@keyframes _spin { to { transform: rotate(360deg) } }`}</style>
      <div style={S.page}>
        {exclusion ? (
          <div style={S.card}>
            <p style={S.title}>You're already in one of our studies</p>
            <p style={S.body}>{exclusion.message}</p>
            {mailState === 'sent' ? (
              <p style={S.body}>
                We've emailed a withdrawal link to the address you gave for your current study.
                Once you've withdrawn, come back to SONA and open this study again.
              </p>
            ) : (
              <>
                <p style={S.body}>
                  We can email you a link to withdraw from your current study, sent to the
                  address you gave it.
                </p>
                <button style={S.primaryBtn} onClick={requestWithdrawLink} disabled={mailState === 'sending'}>
                  {mailState === 'sending' ? 'Sending…' : 'Email me a withdrawal link'}
                </button>
                {mailError && <p style={S.errorBody}>{mailError}</p>}
              </>
            )}
            <p style={S.hint}>
              If you'd rather stay in your current study, you don't need to do anything.
              Questions: <a href={`mailto:${RESEARCH_EMAIL}`} style={S.link}>{RESEARCH_EMAIL}</a>
            </p>
          </div>
        ) : emailed ? (
          <div style={S.card} role="status">
            <p style={S.title}>Check your email</p>
            <p style={S.body}>
              We've emailed your study link to {emailed.hint ? <strong style={S.address}>{emailed.hint}</strong> : 'the address you gave us'}.
              Open it on this device to continue.
            </p>
            <p style={S.body}>
              We do this the first time you use a new device or browser, to keep your answers private.
            </p>
            <p style={S.hint}>
              If it isn't there in a few minutes, check your junk folder. Not your address, or no email? Write
              to <a href={`mailto:${RESEARCH_EMAIL}`} style={S.link}>{RESEARCH_EMAIL}</a> with your SONA ID.
            </p>
          </div>
        ) : completed ? (
          <div style={S.card}>
            <p style={S.title}>{COMPLETED_VIEW.heading}</p>
            <p style={{ ...S.body, marginBottom: 0 }}>{COMPLETED_VIEW.message}</p>
          </div>
        ) : error ? (
          <div style={S.card}>
            <p style={S.title}>Unable to start session</p>
            <p style={S.errorBody}>{error}</p>
            <p style={S.hint}>Please contact the study team if you continue to see this message.</p>
          </div>
        ) : (
          <div style={S.card}>
            <div style={S.spinner} />
            <p style={S.loadingTitle}>Setting up your session…</p>
            <p style={S.hint}>This will only take a moment.</p>
          </div>
        )}
      </div>
    </>
  )
}

const S = {
  page:         { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)' },
  card:         { maxWidth: 420, width: '90%', textAlign: 'center', padding: '48px 32px', background: '#fff', border: '1px solid var(--bd)', borderRadius: 16, boxShadow: '0 4px 24px rgba(0,0,0,0.06)' },
  spinner:      { width: 40, height: 40, border: '3px solid var(--bd)', borderTop: '3px solid var(--pk)', borderRadius: '50%', animation: '_spin 0.8s linear infinite', margin: '0 auto 24px' },
  address:      { color: 'var(--tx)', overflowWrap: 'anywhere' },
  loadingTitle: { fontFamily: '"DM Serif Display",Georgia,serif', fontSize: 22, color: 'var(--tx)', margin: '0 0 8px' },
  title:        { fontFamily: '"DM Serif Display",Georgia,serif', fontSize: 28, color: 'var(--tx)', margin: '0 0 12px' },
  errorBody:    { fontSize: 14, color: '#b91c1c', fontFamily: '"DM Sans",system-ui,sans-serif', margin: '0 0 12px', lineHeight: 1.5 },
  body:         { fontSize: 15, color: 'var(--tx)', fontFamily: '"DM Sans",system-ui,sans-serif', margin: '0 0 16px', lineHeight: 1.6 },
  primaryBtn:   { margin: '8px 0 20px', padding: '12px 24px', borderRadius: 8, border: '1px solid var(--pk)', background: '#fff', color: 'var(--pkd)', fontSize: 15, fontWeight: 600, fontFamily: '"DM Sans",system-ui,sans-serif', cursor: 'pointer' },
  hint:         { fontSize: 14, color: 'var(--tx3)', fontFamily: '"DM Sans",system-ui,sans-serif', margin: 0, lineHeight: 1.5 },
  link:         { color: 'var(--pkd)' },
}
