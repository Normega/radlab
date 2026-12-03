import { useState } from 'react'
import { deviceProblem, readDeviceEnv } from '../../games/BcatThreshold/device.js'
import { DEVICE, CONTINUE } from '../../games/BcatThreshold/texts.js'

// ── WelcomeGate ──────────────────────────────────────────────────────────────
// A study's welcome page (src/lib/welcomePages.js), which SessionEntry shows before the screener and the consent form
// for a study whose studies.welcome_page names one. Its words come from the page; with `deviceCheck`, the device rule
// is run once, on arrival: a phone, a tablet or a small screen sees only the rule's message, with no button, so it
// cannot go on to the consent form. A courtesy, not a hard gate: the task step runs the same check again.

export default function WelcomeGate({ page, onContinue, env = null }) {
  const [problem] = useState(() => (page.deviceCheck ? deviceProblem(env ?? readDeviceEnv()) : null))
  const [busy, setBusy] = useState(false)

  if (problem) {
    return (
      <div style={S.wrap} data-welcome="blocked">
        <h1 style={S.title}>{page.heading}</h1>
        <p style={S.body} role="alert">{DEVICE[problem]}</p>
      </div>
    )
  }

  return (
    <div style={S.wrap} data-welcome="page">
      <h1 style={S.title}>{page.heading}</h1>
      {page.paragraphs.map((p, i) => <p key={i} style={S.body}>{p}</p>)}
      <div>
        <button type="button" style={S.btn} disabled={busy}
          onClick={() => { if (busy) return; setBusy(true); onContinue() }}>{CONTINUE}</button>
      </div>
    </div>
  )
}

const FONT = '"DM Sans",system-ui,sans-serif'
const SERIF = '"DM Serif Display",Georgia,serif'
const S = {
  wrap:  { maxWidth: 560, width: '100%', margin: '0 auto', padding: '48px 24px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 },
  title: { fontFamily: SERIF, fontSize: 28, fontWeight: 400, lineHeight: 1.25, color: 'var(--tx)', margin: '0 0 8px' },
  body:  { fontFamily: FONT, fontSize: 16, lineHeight: 1.6, color: 'var(--tx)', margin: 0 },
  btn:   { marginTop: 8, padding: '8px 24px', borderRadius: 24, border: 'none', background: 'var(--pkd)', color: 'var(--bgc)', fontFamily: FONT, fontSize: 16, fontWeight: 600, lineHeight: 1.5, cursor: 'pointer' },
}
