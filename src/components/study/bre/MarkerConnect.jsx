import { useRef, useState } from 'react'
import { RA_STYLES as R } from './RaPanel'
import {
  LAB_RIGS, BIOPAC_HELPER_URL, lptTransport, pulseCountChallenge, sendPulseTrain, testPulseValue,
  rememberOutOfLab,
} from '../../../lib/physioMarkers'

/**
 * The RA's marker set-up, inside the RA panel: used at the sensor step and again if the page reloads
 * during a task (the connection does not survive a reload). Biopac markers plan, Dec 20, 2026.
 *
 * In the lab (the default): choose the rig (nothing is preselected or remembered), connect to the
 * parallel-port helper, then pass the count test: a random 3 to 6 test pulses, which the RA counts in
 * AcqKnowledge and types in. A wrong rig, a dead line or AcqKnowledge not recording fails it. Only then
 * does the action button work.
 *
 * Out of lab (a tick box, for testing the online version with no rig software): no rig, no helper,
 * every marker logged as not sent. Remembered for this session row only, so a reload of the same
 * session keeps it but the next participant's link starts in the lab again.
 *
 * Every step goes to `log(event, {detail, marker})`. `onReady({ mode, device, attempts })` runs when
 * the RA presses the action button.
 */

// How long Connect waits for the helper's /status, including any Chrome permission prompt.
const STATUS_TIMEOUT_MS = 60_000

export default function MarkerConnect({ bus, log, scheduleId, actionLabel, onReady, busy = false }) {
  const [outOfLab, setOutOfLab] = useState(false)
  const [device, setDevice] = useState('')
  const [status, setStatus] = useState('idle')     // idle | connecting | connected | error
  const [msg, setMsg] = useState('')
  const [test, setTest] = useState('none')         // none | sending | counting | passed | failed | not_sent
  const [typed, setTyped] = useState('')
  const [attempts, setAttempts] = useState(0)
  const sentN = useRef(0)
  const rig = LAB_RIGS.find(d => d.value === device)

  function resetTest() { setTest('none'); setTyped(''); sentN.current = 0 }

  function chooseOutOfLab(on) {
    setOutOfLab(on); resetTest(); setStatus('idle'); setMsg('')
    bus.setTransport(null); bus.setDevice('none')
    rememberOutOfLab(scheduleId, on)
    log(on ? 'physio_out_of_lab_on' : 'physio_out_of_lab_off')
  }

  async function connect() {
    if (!rig) return
    setStatus('connecting'); resetTest()
    setMsg('Connecting… If Chrome asks whether radlab.zone may access devices on your local network, click Allow.')
    bus.setTransport(null)
    try {
      // Chrome holds a request from a website to this computer until the RA answers its local-network
      // permission prompt, so this waits long enough for that (it was 2 s, which aborted the request
      // before anyone could click Allow; first lab session, 2026-12-21). Markers keep their 500 ms limit.
      const res = await fetch(`${BIOPAC_HELPER_URL}/status`, { signal: AbortSignal.timeout(STATUS_TIMEOUT_MS) })
      const body = await res.json().catch(() => ({}))
      if (!body?.ok || !body?.dll) throw new Error('the helper answered but is not ready (the port driver did not load)')
      bus.setDevice(device); bus.setTransport(lptTransport())
      setStatus('connected'); setMsg('Connected to the parallel-port helper.')
      log('device_connected', { detail: { device } })
    } catch (err) {
      const unreachable = err instanceof TypeError || err?.name === 'TimeoutError' || err?.name === 'AbortError'
      const why = unreachable
        ? "the parallel-port helper did not answer. Either Chrome is blocking local network access for this site (click the icon left of the address bar → Site settings → Local network access → Allow, then reload), the helper is not running on this computer, or its window is frozen (click in it and press Esc)"
        : String(err?.message ?? err)
      setStatus('error'); setMsg(`Could not connect: ${why}. Start it (see the RA guide) and press Connect again.`)
      log('device_error', { detail: { device, error: String(err?.message ?? err) } })
    }
  }

  async function sendTest() {
    const n = pulseCountChallenge()
    sentN.current = n
    setTest('sending'); setTyped('')
    const entries = await sendPulseTrain(bus, n)
    for (const e of entries) log('pulse_count_pulse', { tMs: e.requestedAt, marker: e, detail: { device } })
    if (entries.some(e => !e.sent)) {
      const err = entries.find(e => !e.sent)?.error
      setTest('not_sent'); setMsg(`The pulses did not go out (${err}). Press Connect again.`); setStatus('error')
      log('pulse_count_test', { detail: { device, sent_n: n, all_sent: false, error: err } })
      return
    }
    setTest('counting')
  }

  function checkCount() {
    const n = sentN.current
    const passed = Number(typed) === n
    const attempt = attempts + 1
    setAttempts(attempt)
    setTest(passed ? 'passed' : 'failed')
    log('pulse_count_test', { detail: { device, sent_n: n, typed: Number(typed), passed, attempt, all_sent: true } })
  }

  const ready = outOfLab || (status === 'connected' && test === 'passed')
  const value = rig ? testPulseValue(device) : null

  return (
    <div style={S.col}>
      <label style={{ ...R.note, display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="checkbox" checked={outOfLab} onChange={e => chooseOutOfLab(e.target.checked)} />
        Out of lab: no physiology (testing the online version only)
      </label>

      {outOfLab ? (
        <p style={R.bad}>No markers will be sent and nothing will reach AcqKnowledge. Never use this for a participant in the lab.</p>
      ) : (
        <>
          <div style={R.row}>
            <label style={R.note} htmlFor="bre-rig">This computer is the</label>
            <select id="bre-rig" value={device} style={S.select}
              onChange={e => { setDevice(e.target.value); setStatus('idle'); setMsg(''); resetTest(); bus.setTransport(null) }}>
              <option value="" disabled>Choose the rig…</option>
              {LAB_RIGS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
            <button style={R.button} onClick={connect} disabled={!rig || status === 'connecting'}>
              {status === 'connecting' ? 'Connecting…' : status === 'connected' ? 'Reconnect' : 'Connect'}
            </button>
          </div>
          {msg && <p style={status === 'error' ? R.bad : R.ok}>{msg}</p>}

          {status === 'connected' && (
            <div style={S.col}>
              <p style={R.note}>
                Count test: in AcqKnowledge (on the right rig's computer), watch digital lines <b>{rig.lines}</b>. The test
                pulses show as <b>{value}</b> on the trigger channel. Press Send, count the pulses, and type the number.
              </p>
              <div style={R.row}>
                <button style={R.button} onClick={sendTest} disabled={test === 'sending'}>
                  {test === 'sending' ? 'Sending…' : test === 'none' ? 'Send test pulses' : 'Send a new set'}
                </button>
                {(test === 'counting' || test === 'failed') && (
                  <>
                    <input type="number" min="0" max="20" value={typed} onChange={e => setTyped(e.target.value)}
                      aria-label="Pulses seen in AcqKnowledge" style={S.num} />
                    <button style={R.button} onClick={checkCount} disabled={typed === '' || test === 'failed'}>Check</button>
                  </>
                )}
              </div>
              {test === 'passed' && <p style={R.ok}>Count matches: markers from this rig reach AcqKnowledge.</p>}
              {test === 'failed' && <p style={R.bad}>That is not the number sent. Check the rig chosen above, the lines shown in AcqKnowledge, and that it is recording, then send a new set.</p>}
            </div>
          )}
        </>
      )}

      <button style={{ ...R.primary, opacity: ready && !busy ? 1 : 0.5 }} disabled={!ready || busy}
        onClick={() => onReady({ mode: outOfLab ? 'out_of_lab' : 'lab', device: outOfLab ? 'none' : device, attempts })}>
        {actionLabel}
      </button>
    </div>
  )
}

const S = {
  col:    { display: 'flex', flexDirection: 'column', gap: 8 },
  select: { padding: '8px 16px', borderRadius: 12, border: '1px solid var(--bd)', fontSize: 14, fontFamily: '"DM Sans",system-ui,sans-serif' },
  num:    { width: 64, padding: '8px 8px', borderRadius: 12, border: '1px solid var(--bd)', fontSize: 14, fontFamily: '"DM Sans",system-ui,sans-serif' },
}
