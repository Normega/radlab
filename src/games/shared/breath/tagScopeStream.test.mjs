// Headless checks for Tag Scope's stream mode (chunking, upload queue, paced cues).
//   node src/games/shared/breath/tagScopeStream.test.mjs
// (also picked up by `npm test`, which runs every src/**/*.test.mjs)

import {
  createStreamSession, createChunkQueue, pacedSchedule, pacedPhaseAt, STREAM_BACKOFF_MS,
} from './tagScopeStream.js'
import { decodeE8sFrame, encodeAccFrame } from './e8sSignal.js'

let pass = 0, fail = 0
const ok = (cond, msg) => { if (cond) { pass++; console.log('  ok', msg) } else { fail++; console.log('  ✗ FAIL', msg) } }

function memStorage() {
  const m = new Map()
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m }
}

console.log('\n1. Raw counts from the decoder')
{
  const d = decodeE8sFrame(new DataView(Uint8Array.from([0xA1, 0x03, 0x64, 0x00, 0x40, 0xFF, 0x00, 0x01, 0x00]).buffer))
  ok(JSON.stringify(d.counts) === JSON.stringify([64, -256, 256]), `counts are the frame's int16 (${d.counts})`)
  const rt = decodeE8sFrame(encodeAccFrame({ xMg: 123.4, yMg: -987.6, zMg: 31.25 }))
  ok(rt.counts.every((c, i) => c / 256 * 1000 === [rt.x, rt.y, rt.z][i]), 'g = count / 256 matches the mg readout exactly')
}

console.log('\n2. Chunk packaging')
{
  const startPerf = 5000
  const s = createStreamSession({ sessionId: 'sess-1', startPerf, appVersion: '1.1', algoVersion: 'e8s-1.0', meta: { placement: 'navel' } })
  const wall0 = 1_766_000_000_000
  // 30 s of ACC at ~9.5/s, one Info frame, a label and a marker
  let n = 0
  for (let t = startPerf; t < startPerf + 30000; t += 105.3) {
    s.pushPacket({ t, wallMs: wall0 + (t - startPerf), type: 'acc', rssi: -60, battery: 88, counts: [n, -n, 256] })
    n++
  }
  s.pushPacket({ t: startPerf + 1234.56, wallMs: wall0 + 1234.56, type: 'info', battery: 87 })
  s.pushPacket({ t: startPerf + 2000, wallMs: wall0 + 2000, type: 'ibeacon' })    // ignored
  s.pushEvent({ t: startPerf + 100, kind: 'label', label: 'sitting' })
  s.pushEvent({ t: startPerf + 15000.04, kind: 'marker', label: 'inhale' })
  const c0 = s.takeChunk(wall0 + 30000)
  ok(c0.chunk_index === 0 && c0.session_id === 'sess-1', 'first chunk is index 0')
  ok(c0.n_packets === n && c0.data.t.length === n && c0.data.x.length === n, `all ${n} ACC packets, nothing else (${c0.n_packets})`)
  ok(c0.data.t[0] === 0 && c0.data.t[1] === 105.3 && c0.t0_ms === 0, 'session-relative t, 1 decimal, t0 = first packet')
  ok(c0.data.x[5] === 5 && c0.data.y[5] === -5 && c0.data.z[5] === 256, 'raw int16 counts kept as given')
  ok(c0.data.rssi.every(r => r === -60), 'rssi per packet')
  ok(c0.data.bat === 87 && JSON.stringify(c0.data.info_t) === '[1234.6]', 'last battery and Info frame times')
  ok(c0.started_at === new Date(wall0).toISOString(), 'started_at = wall clock of the first packet')
  ok(c0.events.length === 2 && c0.events[0].t === 100 && c0.events[1].t === 15000 && c0.events[1].kind === 'marker', 'events on the same clock')
  ok(c0.meta?.placement === 'navel' && c0.app_version === '1.1' && c0.algo_version === 'e8s-1.0', 'meta and versions on chunk 0')

  // second chunk: only what came after the first
  s.pushPacket({ t: startPerf + 30050, wallMs: wall0 + 30050, type: 'acc', rssi: -70, counts: [1, 2, 3] })
  s.pushEvent({ t: startPerf + 30100, kind: 'note', text: 'coffee' })
  const c1 = s.takeChunk(wall0 + 60000)
  ok(c1.chunk_index === 1 && c1.n_packets === 1 && c1.data.t[0] === 30050 && c1.t0_ms === 30050, 'chunk 1 holds only the new packet')
  ok(c1.events.length === 1 && c1.events[0].text === 'coffee', 'chunk 1 holds only the new event')
  ok(c1.meta === null, 'meta only on chunk 0')
  ok(c1.data.bat === 87, 'battery carries over')

  ok(s.takeChunk(wall0 + 90000) === null, 'a silent 30 s makes no row and does not use up an index')
  s.pushEvent({ t: startPerf + 95000, kind: 'label', label: 'walking' })
  const c2 = s.takeChunk(wall0 + 120000)
  ok(c2.chunk_index === 2 && c2.n_packets === 0 && c2.events.length === 1 && c2.t0_ms === 95000, 'events alone still make a row (index 2)')

  const e = createStreamSession({ sessionId: 's-empty', startPerf: 0, meta: { placement: 'sternum' } })
  const e0 = e.takeChunk(Date.now())
  ok(e0 && e0.chunk_index === 0 && e0.meta.placement === 'sternum', 'chunk 0 always goes, so the meta lands')
}

console.log('\n3. Queue: retry, backoff, no duplicates, nothing dropped')
{
  let clock = 0
  const now = () => clock
  const stored = new Map()            // the "table": session:chunk → row (insert-or-ignore)
  let calls = 0
  let failNext = 2
  const insert = async (row) => {
    calls++
    if (failNext > 0) { failNext--; return { error: { message: 'Failed to fetch' } } }
    const k = `${row.session_id}:${row.chunk_index}`
    if (!stored.has(k)) stored.set(k, row)
    return { error: null }
  }
  const storage = memStorage()
  const q = createChunkQueue({ storage, insert, now })
  const row = (i) => ({ session_id: 'S', chunk_index: i, data: { v: i } })
  q.enqueue(row(0)); q.enqueue(row(1))
  q.enqueue(row(0))
  ok(q.status().queued === 2, 'the same chunk enqueued twice is kept once')
  ok(JSON.parse(storage.getItem('tagScope.streamQueue.v1')).length === 2, 'queue persisted to storage')

  await q.flush()
  ok(q.status().queued === 2 && q.status().sent === 0 && q.status().lastError === 'Failed to fetch', 'a failure keeps both rows and reports the error')
  ok(q.status().nextAttemptAt === STREAM_BACKOFF_MS[0], 'first backoff')
  await q.flush()
  ok(calls === 1, 'no attempt during the backoff')
  clock = STREAM_BACKOFF_MS[0]
  await q.flush()
  ok(calls === 2 && q.status().nextAttemptAt === clock + STREAM_BACKOFF_MS[1], 'second failure waits longer')
  clock += STREAM_BACKOFF_MS[1]
  await q.flush()
  ok(q.status().queued === 0 && q.status().sent === 2 && q.status().lastError === null, 'then both rows go, oldest first')
  ok(stored.size === 2 && stored.get('S:0').data.v === 0, 'each chunk stored once')
  ok(storage.getItem('tagScope.streamQueue.v1') === null, 'storage emptied once all sent')

  // an insert that landed but whose reply was lost: the retry is a no-op
  let landedButLost = true
  const insert2 = async (r) => {
    const k = `${r.session_id}:${r.chunk_index}`
    if (!stored.has(k)) stored.set(k, r)
    if (landedButLost) { landedButLost = false; return { error: { message: 'network lost' } } }
    return { error: null }
  }
  const q2 = createChunkQueue({ storage: memStorage(), insert: insert2, now })
  q2.enqueue({ session_id: 'S', chunk_index: 2, data: { v: 'first' } })
  await q2.flush()
  clock += 60000
  q2.enqueue({ session_id: 'S', chunk_index: 2, data: { v: 'first' } })
  await q2.flush()
  ok(stored.size === 3 && stored.get('S:2').data.v === 'first' && q2.status().queued === 0, 'a retried chunk that had landed stays one row')

  // a reload picks up what was left
  const st = memStorage()
  const q3 = createChunkQueue({ storage: st, insert: async () => ({ error: { message: 'offline' } }), now })
  q3.enqueue(row(7))
  await q3.flush()
  const q4 = createChunkQueue({ storage: st, insert, now })
  ok(q4.status().queued === 1 && q4.rows[0].chunk_index === 7, 'unsent chunks survive a reload')
  await q4.flush()
  ok(q4.status().queued === 0 && stored.has('S:7'), 'and are sent by the next page')

  // a thrown error counts as a failure, not a success
  const q5 = createChunkQueue({ storage: null, insert: async () => { throw new Error('boom') }, now })
  q5.enqueue(row(9))
  await q5.flush()
  ok(q5.status().queued === 1 && q5.status().lastError === 'boom', 'a throwing insert keeps the row')

  // concurrent flushes share one pass
  let concurrent = 0, maxConcurrent = 0
  const slow = async () => { concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent); await new Promise(r => setTimeout(r, 5)); concurrent--; return { error: null } }
  const q6 = createChunkQueue({ storage: null, insert: slow, now })
  q6.enqueue(row(1)); q6.enqueue(row(2))
  await Promise.all([q6.flush(), q6.flush(), q6.flush()])
  ok(maxConcurrent === 1 && q6.status().sent === 2, 'one upload at a time, each row once')

  // storage full: kept in memory, error shown
  const full = { getItem: () => null, setItem: () => { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e }, removeItem: () => {} }
  const q7 = createChunkQueue({ storage: full, insert: async () => ({ error: { message: 'offline' } }), now })
  q7.enqueue(row(3))
  ok(q7.status().queued === 1 && /memory/.test(q7.status().lastError), 'storage full: row kept in memory and the error says so')
}

console.log('\n4. Paced breathing schedule')
{
  const sch = pacedSchedule({ startT: 1000, bpm: 6, inhaleFrac: 0.4, durationS: 60 })
  ok(sch.cues.length === 12, `6/min for 60 s = 6 in + 6 out cues (${sch.cues.length})`)
  ok(sch.cues[0].t === 1000 && sch.cues[0].phase === 'in' && sch.cues[1].t === 5000 && sch.cues[1].phase === 'out', 'inhale 4 s of a 10 s breath')
  ok(sch.cues[2].t === 11000 && sch.endT === 61000, 'next breath at 10 s; ends at 60 s')
  const s15 = pacedSchedule({ startT: 0, bpm: 15, inhaleFrac: 0.4, durationS: 60 })
  ok(s15.cues.filter(c => c.phase === 'in').length === 15 && Math.abs(s15.cues[1].t - 1600) < 1e-9, '15/min: 15 breaths, inhale 1.6 s')
  const s10 = pacedSchedule({ startT: 0, bpm: 10, durationS: 60 })
  ok(s10.cues.every((c, i) => i === 0 || c.t > s10.cues[i - 1].t), 'cue times strictly increase')
  ok(pacedPhaseAt(sch, 1000, 1000).phase === 'in' && Math.abs(pacedPhaseAt(sch, 1000, 3000).size - 0.5) < 1e-9, 'circle half full halfway through the inhale')
  ok(pacedPhaseAt(sch, 1000, 5000).phase === 'out' && Math.abs(pacedPhaseAt(sch, 1000, 5000).size - 1) < 1e-9, 'full at the start of the exhale')
  ok(pacedPhaseAt(sch, 1000, 61000).done, 'done at the end')
}

console.log(`\n# tag scope stream: ${pass}/${pass + fail} checks passed`)
if (fail) process.exit(1)
