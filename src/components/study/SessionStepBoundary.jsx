import { Component } from 'react'
import Button from '../ui/Button'

// Catches a step component throwing while it renders, inside a participant
// session (/s/:token).
//
// WHY THIS EXISTS. Until 2026-09-05 the session route had no boundary at all,
// while Ripple, Workbench and the whole academic partition each had one. A step
// that threw on mount therefore unmounted the entire tree and left the
// participant on a blank white page — no message, no reload prompt, nothing
// recorded. On 2026-08-27 twelve Sandy Study 3 sessions ended exactly that way:
// a step exits cleanly, the next never enters. Two of the affected participants
// had been working for 22 minutes.
//
// WHAT IT OFFERS. Reloading reopens the same step with the earlier ones done:
// SessionEntry keeps the step reached in sessionStorage. Until 2026-12-23 this
// screen said the opposite ("Reloading this page would start the session again
// from the beginning"), written before resuming existed, and told people to stop
// and write to us. All but one of the eight participants who met it in October
// and November reloaded anyway, and finished.
//
//   first crash on a step    a button that reloads and carries on
//   the same step again      reloading is not going to fix it: who to write to,
//                            with a reference, and the button still there
//   nothing saved to resume  (storage blocked) reloading really would start over,
//                            so it says so
//
// The `onCrash` callback records the row. It is fired from componentDidCatch,
// which React calls after the fallback has already been committed, so a failure
// to log can never stop the message from appearing.
export default class SessionStepBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, repeat: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    console.error('[session step]', error, info)
    this.setState({ repeat: noteCrash(this.props.crashKey) > 1 })
    // Never let diagnostics throw over the top of the real error.
    try { this.props.onCrash?.(error) } catch (e) { console.warn('crash log failed:', e) }
  }

  // Remounts on step change (SessionEntry keys this by step index), so a
  // recovered session does not stay stuck on a previous step's error.
  render() {
    if (!this.state.hasError) return this.props.children
    const { stepLabel, onReload = () => window.location.reload() } = this.props
    // Asked now, not when the step first rendered: the place is saved just after.
    const canResume = this.props.canResume?.() ?? true
    const { repeat } = this.state
    return (
      <div style={S.wrap} role="alert">
        <p style={S.eyebrow}>Session</p>
        <h1 style={S.title}>This screen didn’t load</h1>
        {!canResume ? (
          <p style={S.body}>
            <strong>Everything you finished before this screen is saved.</strong> Your browser
            isn’t letting us remember your place, so reloading would start the session from the
            beginning. Please email research@radlab.zone before you do that.
          </p>
        ) : repeat ? (
          <p style={S.body}>
            It happened again on the same screen. <strong>Everything you finished before it is
            saved.</strong> Please email research@radlab.zone with the reference below. Turning off
            page translation or browser extensions and trying again may also help.
          </p>
        ) : (
          <p style={S.body}>
            <strong>Everything you finished before this screen is saved.</strong> Reload to pick up
            from here. If you had started answering on this screen, you’ll answer it again.
          </p>
        )}
        {canResume && (
          <Button style={S.button} onClick={onReload}>
            {repeat ? 'Try again' : 'Reload and continue'}
          </Button>
        )}
        {(repeat || !canResume) && stepLabel && (
          <p style={S.detail}>Reference: {stepLabel}</p>
        )}
      </div>
    )
  }
}

// How many times this step has crashed in this tab. Unreadable storage counts as
// the first time.
function noteCrash(key) {
  if (!key) return 1
  try {
    const k = `session_crash_${key}`
    const n = (Number(sessionStorage.getItem(k)) || 0) + 1
    sessionStorage.setItem(k, String(n))
    return n
  } catch { return 1 }
}

const MONO  = '"Space Mono", "Courier New", monospace'
const SERIF = '"DM Serif Display", Georgia, serif'
const SANS  = '"DM Sans", system-ui, sans-serif'

const S = {
  wrap: {
    maxWidth: 480, margin: '0 auto', padding: '48px 32px', textAlign: 'center',
    display: 'flex', flexDirection: 'column', gap: 16, fontFamily: SANS,
  },
  eyebrow: { fontFamily: MONO, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', color: 'var(--pkd)', margin: 0 },
  title:   { fontFamily: SERIF, fontSize: 28, fontWeight: 400, color: 'var(--tx)', margin: 0 },
  body:    { fontSize: 16, lineHeight: 1.6, color: 'var(--tx2)', margin: 0 },
  button:  { alignSelf: 'center' },
  detail:  { fontFamily: MONO, fontSize: 12, color: 'var(--tx2)', margin: 0 },
}
