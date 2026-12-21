import { useEffect, useMemo, useState } from 'react'
import RaPanel, { useRaShortcut, RA_STYLES as R } from './RaPanel'
import { createBreWriter } from './breLog'
import MarkerConnect from './MarkerConnect'
import { MARKERS, sessionMarkerBus, rememberOutOfLab } from '../../../lib/physioMarkers'

/**
 * Sensor set-up hold (activity physio/bre_physio_setup; plan §4 step 11, §9, §10). Step 1, straight after
 * consent, since 2026-12-21 (20261221_bre_sensors_first_and_draw_reset.sql), so the sensors settle during the
 * questionnaires before the resting baseline.
 *
 * The participant sees one line and waits. The RA opens the panel (Ctrl+Alt+R, then the study's RA
 * PIN) and sets up the markers (MarkerConnect): chooses this computer's rig, connects to the
 * parallel-port helper and passes the pulse count test in AcqKnowledge. Or, for testing the online
 * version with no rig software, ticks "Out of lab". Start then sends sync marker 1, asks for
 * fullscreen and moves on. Every step of this is written to bre_events (step 'physio_setup').
 *
 * Nothing is remembered between participants: the rig is chosen and tested every session (Biopac
 * markers plan, Dec 20, 2026). The connection lives in sessionMarkerBus(), so the baseline and the
 * main task (later steps, new mounts) send through it; a reload loses it and the task holds.
 */
export default function BrePhysioSetupStep({ enrollment, scheduleId, supabaseClient, onComplete, demoMode = false, isSimMode = false }) {
  const db = supabaseClient
  const bypass = demoMode || isSimMode
  const studyId = enrollment?.study_id
  const bus = sessionMarkerBus()
  const writer = useMemo(() => bypass ? null : createBreWriter({
    db, userId: enrollment?.profile_id, studyId, scheduleId, step: 'physio_setup', isTest: isSimMode,
  }), []) // eslint-disable-line react-hooks/exhaustive-deps
  const log = (event, opts) => writer?.event(event, opts)

  const [open, setOpen] = useState(false)
  const [starting, setStarting] = useState(false)

  useEffect(() => { log('setup_shown') }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useRaShortcut(() => setOpen(true))

  async function start({ mode, device, attempts }) {
    if (starting) return
    setStarting(true)
    // the choice made now is the one a reload of this session goes by (clears an old out-of-lab run of the same link)
    rememberOutOfLab(scheduleId, mode === 'out_of_lab')
    try { await document.documentElement.requestFullscreen?.() } catch { /* kiosk mode, or refused: carry on */ }
    if (bypass) { onComplete({}); return }
    const entry = await bus.send(MARKERS.sync, 'sync')
    log('sync', { tMs: entry.requestedAt, marker: entry, detail: { physio_mode: mode, device, count_test_attempts: attempts } })
    log('setup_done', { detail: { physio_mode: mode, device, count_test_attempts: attempts } })
    await writer.drain()
    onComplete({})
  }

  return (
    <div style={S.wrap}>
      <p style={S.text}>Please let the research assistant know you are ready.</p>
      {bypass && <button style={R.button} onClick={() => setOpen(true)}>Open RA panel (demo)</button>}

      <RaPanel open={open} onClose={() => setOpen(false)} studyId={studyId} db={db} bypass={bypass}
        title="Sensor set-up" onUnlock={() => log('ra_unlock')} onPinFailed={() => log('ra_pin_failed')}>
        <div style={S.panel}>
          <MarkerConnect bus={bus} log={log} scheduleId={scheduleId} busy={starting}
            actionLabel="Start (sends marker 1)" onReady={start} />
          <p style={R.note}>Study code: <b>{enrollment?.study_code ?? '—'}</b> (name the AcqKnowledge file with it).</p>
        </div>
      </RaPanel>
    </div>
  )
}

const S = {
  wrap:   { minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: '0 24px' },
  text:   { maxWidth: 560, fontSize: 20, color: 'var(--tx)', textAlign: 'center', lineHeight: 1.6, fontFamily: '"DM Sans",system-ui,sans-serif', margin: 0 },
  panel:  { display: 'flex', flexDirection: 'column', gap: 16 },
}
