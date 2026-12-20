// Physiology markers from the browser: one byte (1–255) per event, held briefly, then 0.
// Breath Attention and Emotional Recovery plan §9 (WP-G5); the lab's other marker path, Breath
// Belt's, lives in src/games/BreathBelt/hooks/useBeltConnection.js and speaks the same protocols.
//
// Devices (chosen by the RA at the sensor step, every session: never remembered or preselected,
// because a remembered device is how Breath Belt lost every marker in 12 fall 2026 sessions):
//   bbtk        Black Box ToolKit USB TTL Module over Web Serial: two upper-case hex characters set
//               the 8 output lines ("1F"), "00" clears. Decimal would land on the wrong lines.
//   raw_byte    a serial box that takes the byte itself (Brain Products TriggerBox, an Arduino
//               converter): write [code], then [0].
//   biopac_left / biopac_right
//               Biopac through the lab's local parallel-port helper (scripts/parallel_server.py,
//               http://localhost:8765, POST /send {address, value}). The only two the RA is offered;
//               addresses in biopacRigs.js, shared with Breath Belt.
//   none        out of lab (no physiology): every marker is still logged, with sent = false.
// The two serial boxes are kept, hidden, for a box the lab does not have yet.
//
// Every marker the task asks for is logged through onLog, whether or not it reached a device, with
// the performance.now() time it was asked for and the time the write finished, so the platform's
// log and the AcqKnowledge file can be cross-checked and a lost marker is visible. onsetAt is when the
// line went up (the first write returned), the time to compare with the pulse in AcqKnowledge. A marker never
// throws into the task: a failed write is logged as not sent and the session carries on.
//
// Markers are queued: each one is held for pulseMs and cleared before the next goes out, so two
// events a millisecond apart (a clip ending, its rating appearing) become two clean pulses instead
// of one merged code.

import { BIOPAC_RIGS, BIOPAC_HELPER_URL } from './biopacRigs.js'
export { BIOPAC_HELPER_URL }

export const MARKER_DEVICES = [
  { value: 'bbtk',        label: 'Black Box ToolKit USB TTL (Web Serial)', transport: 'serial', hidden: true },
  { value: 'raw_byte',    label: 'Serial trigger box, raw byte (TriggerBox, Arduino)', transport: 'serial', hidden: true },
  { value: 'biopac_left',  label: 'Left rig',  transport: 'lpt', ...BIOPAC_RIGS.left },
  { value: 'biopac_right', label: 'Right rig', transport: 'lpt', ...BIOPAC_RIGS.right },
  { value: 'none',        label: 'Out of lab (no physiology)', transport: 'none', hidden: true },
]

/** The rigs the RA chooses between at the sensor step. */
export const LAB_RIGS = MARKER_DEVICES.filter(d => !d.hidden)

/** The draft code table (plan §9). Task code refers to markers by name, never by number. */
export const MARKERS = Object.freeze({
  sync: 1,
  baseline_on: 2, baseline_off: 3,
  training_on: 10, training_off: 11, training_replay_on: 12, training_replay_off: 13,
  practice_on: 14, practice_off: 15,
  clip_off: 99,
  break_on: 70, break_off: 71,
  recovery_on: 80, recovery_off: 81,
  rating_shown: 90, rating_answered: 91,
  cue_on: 92,
  ra_pause: 250, ra_resume: 251, ra_skip: 252,
  test_pulse: 200,
  task_end: 255,
})

/** Clip onset codes, by REB clip id. */
export const CLIP_ONSET = Object.freeze({
  A1: 31, A3: 33, A4: 34, A7: 37,
  S3: 43, S4: 44, S5: 45, S6: 46, S8: 48,
  N1: 51, N2: 52, N3: 53, N5: 55, N8: 58,
  P1: 61, P2: 62,
})

// The lab's Biopac seats each reach only 4 STP inputs through their parallel port (right seat 0–3,
// left seat 4–7: Lab Guides, BreathBelt). A full byte would spill onto the other seat's lines, so on a
// Biopac device every code is sent as its 4-bit event type below. The exact code (which clip, which
// segment) is still in the event log beside the time, so the pulse only has to say what kind of event
// it was and when. The serial boxes carry the full byte.
export function compactCode(code) {
  const c = Number(code)
  if (c === 0) return 0
  if (c === 1) return 1                         // sync
  if (c === 2 || c === 3) return c              // baseline fixation on / off
  if (c === 10 || c === 12) return 4            // training audio on (or replay)
  if (c === 11 || c === 13) return 5            // training audio off
  if (c === 14) return 6                        // guided practice on
  if (c === 15) return 7                        // guided practice off
  if (c >= 31 && c <= 62) return 8              // clip onset (any clip)
  if (c === 99) return 9                        // clip offset
  if (c === 70 || c === 80) return 10           // break / recovery segment on
  if (c === 71 || c === 81) return 11           // break / recovery segment off
  if (c === 90) return 12                       // rating shown
  if (c === 91) return 13                       // rating answered
  if (c === 92) return 14                       // cue onset
  return 15                                     // RA pause / resume / skip, test pulse, task end
}

/** What goes on the wire to set the lines to `code` (0 clears), for one device. */
export function encodeMarker(device, code) {
  const c = Math.max(0, Math.min(255, Math.round(Number(code)))) | 0
  const dev = MARKER_DEVICES.find(d => d.value === device)
  if (!dev || dev.transport === 'none') return null
  if (device === 'bbtk') return { kind: 'text', data: c.toString(16).toUpperCase().padStart(2, '0') }
  if (device === 'raw_byte') return { kind: 'bytes', data: Uint8Array.of(c) }
  return { kind: 'lpt', address: dev.address, value: compactCode(c) * dev.shift }
}

/**
 * createMarkerBus({ device, transport, onLog, pulseMs, now, sleep })
 *   transport: { write(encoded) => Promise } or null (nothing connected)
 *   onLog(entry): { code, name, device, requestedAt, sentAt, sent, error, detail }
 * Returns { send(code, name, detail) => Promise<entry>, setTransport, setDevice, device, idle() }.
 */
export function createMarkerBus({
  device = 'none', transport = null, onLog = () => {}, pulseMs = 25,
  now = () => performance.now(), sleep = (ms) => new Promise(r => setTimeout(r, ms)),
} = {}) {
  let dev = device
  let tx = transport
  let chain = Promise.resolve()
  let failures = 0          // markers in a row that a connected device did not take
  let lastError = null

  async function pulse(code) {
    const on = encodeMarker(dev, code)
    if (!on || !tx) return { sent: false, onsetAt: null, error: tx ? null : 'no device connected' }
    let onsetAt = null
    try {
      await tx.write(on)
      onsetAt = now()
      await sleep(pulseMs)
      await tx.write(encodeMarker(dev, 0))
      return { sent: true, onsetAt, error: null }
    } catch (err) {
      return { sent: false, onsetAt, error: String(err?.message ?? err) }
    }
  }

  function send(code, name = null, detail = null) {
    const requestedAt = now()
    const p = chain.then(async () => {
      const deviceAtSend = dev
      const { sent, onsetAt, error } = await pulse(code)
      const wire = encodeMarker(deviceAtSend, code)
      if (wire) { failures = sent ? 0 : failures + 1; if (!sent) lastError = error }
      const entry = { code, name, device: deviceAtSend, requestedAt, onsetAt, sentAt: sent ? now() : null, sent, error,
        wire: wire?.kind === 'lpt' ? wire.value : (wire?.kind === 'text' ? wire.data : wire ? code : null),
        detail: wire?.kind === 'lpt' ? { ...(detail ?? {}), wire_value: wire.value } : detail }
      try { onLog(entry) } catch (e) { console.error('marker log failed:', e) }
      return entry
    })
    chain = p.catch(() => {})
    return p
  }

  return {
    send,
    setTransport(t) { tx = t; failures = 0; lastError = null },
    setDevice(d) { dev = d },
    get device() { return dev },
    get connected() { return !!tx && dev !== 'none' },
    /** Markers in a row a connected device did not take, and the last error. 0 once one goes through. */
    get failures() { return failures },
    get lastError() { return lastError },
    idle() { return chain },
  }
}

/** A Web Serial transport for an open port. */
export async function openSerialTransport(port, { baudRate = 115200 } = {}) {
  if (port.readable || port.writable) {
    try { await port.close() } catch { /* not open */ }
  }
  await port.open({ baudRate })
  const writer = port.writable.getWriter()
  const enc = new TextEncoder()
  return {
    async write(m) {
      await writer.write(m.kind === 'text' ? enc.encode(m.data) : m.data)
    },
    async close() {
      try { writer.releaseLock() } catch { /* already released */ }
      try { await port.close() } catch { /* already closed */ }
    },
  }
}

// A request the helper never answers must fail, not wait: the markers are queued, so one hung request would
// hold back every later marker and its log row, and the RA's Stop. Clicking inside the helper's console
// window (Windows QuickEdit) freezes it exactly like that. It answers in a few ms when it is working.
export const LPT_TIMEOUT_MS = 500

/** A transport for the Biopac parallel-port helper. Throws from write when the helper is down or hangs. */
export function lptTransport(baseUrl = BIOPAC_HELPER_URL, fetchImpl = (...a) => fetch(...a), timeoutMs = LPT_TIMEOUT_MS) {
  return {
    async write(m) {
      const res = await fetchImpl(`${baseUrl}/send`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: m.address, value: m.value }),
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!res.ok) throw new Error(`parallel helper answered ${res.status}`)
    },
    async close() {},
  }
}

// One bus for the whole session on this page. The sensor step connects it; the baseline and the
// main task (separate steps, so separate mounts) send through the same connection.
let sessionBus = null
export function sessionMarkerBus() {
  if (!sessionBus) sessionBus = createMarkerBus({ pulseMs: 25 })   // 25 ms, as Breath Belt holds its pulses
  return sessionBus
}

/** How many pulses the RA's count test sends: 3 to 6, never told to the RA. */
export function pulseCountChallenge(rand = Math.random) {
  return 3 + Math.min(3, Math.floor(rand() * 4))
}

/**
 * The RA's count test: `n` test pulses `gapMs` apart, far enough apart to count by eye in AcqKnowledge.
 * Resolves with every log entry; the test only counts if all of them went out.
 */
export async function sendPulseTrain(bus, n, { gapMs = 600, sleep = (ms) => new Promise(r => setTimeout(r, ms)) } = {}) {
  const entries = []
  for (let i = 0; i < n; i++) {
    if (i) await sleep(gapMs)
    entries.push(await bus.send(MARKERS.test_pulse, 'pulse_count_test', { pulse: i + 1, of: n }))
  }
  return entries
}

/** The wire value a rig shows for the test pulse (type 15), for the RA's instructions. */
export function testPulseValue(device) {
  return encodeMarker(device, MARKERS.test_pulse)?.value ?? null
}

// Out-of-lab mode is remembered for one session row only (a reload of that session keeps it), so it can
// never carry over to the next participant's link in the same tab.
const modeKey = (scheduleId) => `bre_physio_mode:${scheduleId}`
export function rememberOutOfLab(scheduleId, on) {
  if (!scheduleId) return
  try { if (on) sessionStorage.setItem(modeKey(scheduleId), 'out_of_lab'); else sessionStorage.removeItem(modeKey(scheduleId)) } catch { /* blocked */ }
}
export function isOutOfLab(scheduleId) {
  if (!scheduleId) return false
  try { return sessionStorage.getItem(modeKey(scheduleId)) === 'out_of_lab' } catch { return false }
}
