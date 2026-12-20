import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMarkerBus, encodeMarker, MARKERS, CLIP_ONSET, lptTransport } from './physioMarkers.js'

function fakeClock() {
  let t = 0
  return { now: () => t, sleep: async (ms) => { t += ms } }
}
function recorder() {
  const writes = []
  return { writes, transport: { write: async (m) => { writes.push(m) } } }
}

test('BBTK gets two upper-case hex characters, never decimal', () => {
  assert.deepEqual(encodeMarker('bbtk', 31), { kind: 'text', data: '1F' })
  assert.deepEqual(encodeMarker('bbtk', 0), { kind: 'text', data: '00' })
  assert.deepEqual(encodeMarker('bbtk', 255), { kind: 'text', data: 'FF' })
  assert.deepEqual([...encodeMarker('raw_byte', 99).data], [99])
  // Biopac seats get the 4-bit event type, on their own nibble
  assert.deepEqual(encodeMarker('biopac_left', 15), { kind: 'lpt', address: 0xDFF8, value: 7 * 16 })
  assert.deepEqual(encodeMarker('biopac_right', 52), { kind: 'lpt', address: 0xD030, value: 8 })
  assert.equal(encodeMarker('none', 5), null)
})

test('each marker is a pulse: on, hold, clear, and logged with its request and send times', async () => {
  const c = fakeClock(); const r = recorder(); const log = []
  const bus = createMarkerBus({ device: 'bbtk', transport: r.transport, onLog: e => log.push(e), pulseMs: 10, ...c })
  const e = await bus.send(MARKERS.sync, 'sync')
  assert.deepEqual(r.writes.map(w => w.data), ['01', '00'])
  assert.equal(e.sent, true)
  assert.equal(e.requestedAt, 0)
  assert.equal(e.sentAt, 10)
  assert.equal(log.length, 1)
})

test('back-to-back markers are queued as two clean pulses, in order', async () => {
  const c = fakeClock(); const r = recorder(); const log = []
  const bus = createMarkerBus({ device: 'bbtk', transport: r.transport, onLog: e => log.push(e), ...c })
  bus.send(MARKERS.clip_off, 'clip_off')
  await bus.send(MARKERS.rating_shown, 'rating_shown')
  assert.deepEqual(r.writes.map(w => w.data), ['63', '00', '5A', '00'])
  assert.deepEqual(log.map(e => e.code), [99, 90])
})

test('no device: nothing is written, but the marker is still logged as not sent', async () => {
  const log = []
  const bus = createMarkerBus({ device: 'bbtk', transport: null, onLog: e => log.push(e), ...fakeClock() })
  const e = await bus.send(CLIP_ONSET.A1, 'clip_on')
  assert.equal(e.sent, false)
  assert.equal(e.code, 31)
  assert.match(e.error, /no device/)
  assert.equal(log.length, 1)
})

test('a failed write never throws into the task and does not block later markers', async () => {
  const log = []; let n = 0
  const flaky = { write: async () => { if (n++ === 0) throw new Error('port lost') } }
  const bus = createMarkerBus({ device: 'raw_byte', transport: flaky, onLog: e => log.push(e), ...fakeClock() })
  const a = await bus.send(1)
  const b = await bus.send(2)
  assert.equal(a.sent, false)
  assert.equal(a.error, 'port lost')
  assert.equal(b.sent, true)
  assert.equal(log.length, 2)
})

test('the parallel-port helper transport posts address and value, and fails loudly when down', async () => {
  const calls = []
  const t = lptTransport('http://h', async (url, init) => { calls.push([url, JSON.parse(init.body)]); return { ok: true } })
  await t.write(encodeMarker('biopac_right', 52))
  assert.deepEqual(calls, [['http://h/send', { address: 0xD030, value: 8 }]])
  const down = lptTransport('http://h', async () => ({ ok: false, status: 503 }))
  await assert.rejects(down.write(encodeMarker('biopac_right', 1)), /503/)
})

test('every clip has a distinct onset code that collides with no event code', () => {
  const clipCodes = Object.values(CLIP_ONSET)
  assert.equal(new Set(clipCodes).size, clipCodes.length)
  const eventCodes = new Set(Object.values(MARKERS))
  for (const c of clipCodes) assert.ok(!eventCodes.has(c), `clip code ${c} collides`)
})

test('on a Biopac seat every code fits its own four lines, and the event types stay distinct', async () => {
  const { compactCode, MARKERS, CLIP_ONSET } = await import('./physioMarkers.js')
  const all = [...Object.values(MARKERS), ...Object.values(CLIP_ONSET)]
  for (const c of all) {
    assert.ok(compactCode(c) >= 1 && compactCode(c) <= 15, `code ${c}`)
    assert.ok(encodeMarker('biopac_right', c).value <= 15, `right seat, code ${c}`)
    assert.equal(encodeMarker('biopac_left', c).value % 16, 0, `left seat, code ${c}`)
  }
  assert.notEqual(compactCode(MARKERS.clip_off), compactCode(CLIP_ONSET.A1))
  assert.notEqual(compactCode(MARKERS.rating_shown), compactCode(MARKERS.rating_answered))
  assert.equal(compactCode(MARKERS.sync), 1)
})

// ── Biopac markers plan, Dec 20, 2026 ──────────────────────────────────────

test('the RA is offered only the two Biopac rigs, with the same addresses Breath Belt uses', async () => {
  const { LAB_RIGS } = await import('./physioMarkers.js')
  const { TRIGGER_DEVICES } = await import('../games/BreathBelt/constants.js')
  assert.deepEqual(LAB_RIGS.map(d => d.value), ['biopac_left', 'biopac_right'])
  const bb = Object.fromEntries(TRIGGER_DEVICES.filter(d => d.address != null).map(d => [d.value, [d.address, d.shift]]))
  assert.deepEqual(bb.Biopac_Left, [LAB_RIGS[0].address, LAB_RIGS[0].shift])
  assert.deepEqual(bb.Biopac_Right, [LAB_RIGS[1].address, LAB_RIGS[1].shift])
  assert.deepEqual([bb.Biopac_Left, bb.Biopac_Right], [[0xDFF8, 16], [0xD030, 1]])
})

test('nothing preselects or remembers a rig between participants', async () => {
  const fs = await import('node:fs')
  for (const f of ['../components/study/bre/BrePhysioSetupStep.jsx', '../components/study/bre/MarkerConnect.jsx']) {
    const src = fs.readFileSync(new URL(f, import.meta.url), 'utf8')
    assert.doesNotMatch(src, /localStorage/, `${f} must not remember the rig`)
  }
  const mc = fs.readFileSync(new URL('../components/study/bre/MarkerConnect.jsx', import.meta.url), 'utf8')
  assert.match(mc, /useState\(''\)/, 'the rig starts unchosen')
})

test('pulses are held 25 ms and log when the line went up', async () => {
  const c = fakeClock(); const r = recorder()
  const bus = createMarkerBus({ device: 'biopac_right', transport: r.transport, ...c })
  c.sleep(7)
  const e = await bus.send(MARKERS.sync, 'sync')
  assert.equal(e.requestedAt, 7)
  assert.equal(e.onsetAt, 7)
  assert.equal(e.sentAt, 32)
  assert.equal(e.wire, 1)
  assert.deepEqual(r.writes.map(w => w.value), [1, 0])
})

test('a run of failed markers is counted, and clears once one gets through', async () => {
  let fail = true
  const tx = { write: async () => { if (fail) throw new Error('parallel helper answered 500') } }
  const bus = createMarkerBus({ device: 'biopac_left', transport: tx, ...fakeClock() })
  await bus.send(1); await bus.send(2)
  assert.equal(bus.failures, 2)
  assert.match(bus.lastError, /500/)
  fail = false
  await bus.send(3)
  assert.equal(bus.failures, 0)
  // out of lab: not sent, but not a failure
  const none = createMarkerBus({ device: 'none', ...fakeClock() })
  await none.send(1)
  assert.equal(none.failures, 0)
})

test('the count test sends 3 to 6 test pulses, spaced out, each logged', async () => {
  const { pulseCountChallenge, sendPulseTrain, testPulseValue } = await import('./physioMarkers.js')
  assert.equal(pulseCountChallenge(() => 0), 3)
  assert.equal(pulseCountChallenge(() => 0.999), 6)
  for (let i = 0; i < 50; i++) { const n = pulseCountChallenge(); assert.ok(n >= 3 && n <= 6) }
  const c = fakeClock(); const r = recorder(); const log = []
  const bus = createMarkerBus({ device: 'biopac_left', transport: r.transport, onLog: e => log.push(e), ...c })
  const entries = await sendPulseTrain(bus, 4, { gapMs: 600, sleep: c.sleep })
  assert.equal(entries.length, 4)
  assert.ok(entries.every(e => e.sent && e.code === MARKERS.test_pulse))
  assert.deepEqual(r.writes.map(w => w.value), [240, 0, 240, 0, 240, 0, 240, 0])
  assert.ok(entries[1].onsetAt - entries[0].onsetAt >= 600)
  assert.equal(testPulseValue('biopac_left'), 240)
  assert.equal(testPulseValue('biopac_right'), 15)
})

test('a helper request that never answers fails after the timeout instead of holding the queue', async () => {
  const hang = (url, opts) => new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(opts.signal.reason)))
  const tx = lptTransport('http://x', hang, 50)
  const bus = createMarkerBus({ device: 'biopac_right', transport: tx, pulseMs: 1 })
  const keepAlive = setInterval(() => {}, 10)   // AbortSignal.timeout's timer does not hold node's event loop open
  const t = Date.now()
  const a = await bus.send(1)
  const b = await bus.send(2)
  assert.equal(a.sent, false); assert.equal(b.sent, false)
  assert.ok(Date.now() - t < 1000, 'two hung markers resolve in about 2 x timeout')
  assert.equal(bus.failures, 2)
  clearInterval(keepAlive)
})
