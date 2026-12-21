// Tag Scope stream mode: pure helpers (no React, no Supabase), tested headless
// in tagScopeStream.test.mjs.
//
// While "Stream to lab" is on, Tag Scope packages every 30 s of a Minew E8S
// tag's raw ACC packets, plus the labels, markers, notes and paced-breathing
// cues logged in that time, into one row of public.tag_scope_chunks
// (supabase/migrations/20261221_tag_scope_stream.sql). A Claude session pulls
// the rows with tag_scope_pull() to work on the breathing algorithm.
//
// One clock: every `t` is performance.now() ms minus the session's start
// (startPerf), 1 decimal. Packets, events and paced cues all use it.
//
// Rows go into a persistent queue first and leave it only when the insert
// succeeded, so a failed upload is retried (with backoff) and never dropped.
// The insert is ON CONFLICT DO NOTHING on (session_id, chunk_index): a retry of
// a chunk that did land is harmless and never overwrites the first copy.

export const STREAM_CHUNK_MS = 30000
export const STREAM_QUEUE_KEY = 'tagScope.streamQueue.v1'
export const STREAM_BACKOFF_MS = [2000, 5000, 10000, 30000, 60000]

export const PLACEMENTS = ['navel', 'upper abdomen', 'left flank', 'right flank', 'lower ribs', 'sternum', 'other']
export const POSTURE_LABELS = ['sitting', 'standing', 'lying back', 'lying left', 'lying right', 'walking', 'talking', 'moving', 'eating', 'other']
export const PACED_BPM = [6, 10, 15]
export const PACED_INHALE_FRAC = 0.4
export const PACED_DURATION_S = 60

const r1 = (v) => Math.round(v * 10) / 10

// ── One listening session's chunker ─────────────────────────────────────────
//
//   const s = createStreamSession({ sessionId, startPerf, appVersion, algoVersion, meta })
//   s.pushPacket({ t, wallMs, type, rssi, battery, counts })   // counts = [x, y, z] int16
//   s.pushEvent({ t, kind, ...fields })                         // t on performance.now()
//   s.takeChunk(nowWallMs) → a tag_scope_chunks row, or null if nothing happened
//
// Events land in the chunk that is open when they are pushed, whatever their t
// (a paced cue is logged at its intended time, which can be a frame earlier).
export function createStreamSession({ sessionId, startPerf, appVersion = null, algoVersion = null, meta = null }) {
  let chunkIndex = 0
  let buf = emptyBuf()
  let lastBattery = null

  function emptyBuf() {
    return { t: [], x: [], y: [], z: [], rssi: [], info_t: [], events: [], firstWallMs: null, firstT: null }
  }
  const rel = (t) => r1(t - startPerf)

  return {
    sessionId,
    startPerf,
    get chunkIndex() { return chunkIndex },
    get pendingPackets() { return buf.t.length },

    pushPacket({ t, wallMs, type, rssi = null, battery = null, counts = null }) {
      if (battery != null && Number.isFinite(battery)) lastBattery = battery
      if (type === 'info') { buf.info_t.push(rel(t)); return }
      if (type !== 'acc' || !counts) return
      if (buf.firstT == null) { buf.firstT = rel(t); buf.firstWallMs = wallMs }
      buf.t.push(rel(t))
      buf.x.push(counts[0]); buf.y.push(counts[1]); buf.z.push(counts[2])
      buf.rssi.push(Number.isFinite(rssi) ? rssi : null)
    },

    pushEvent({ t, kind, ...fields }) {
      const ev = { t: rel(t), kind, ...fields }
      buf.events.push(ev)
      return ev
    },

    takeChunk(nowWallMs) {
      if (!buf.t.length && !buf.events.length && !buf.info_t.length && chunkIndex > 0) return null
      const b = buf
      buf = emptyBuf()
      const firstEventT = b.events.length ? Math.min(...b.events.map(e => e.t)) : null
      const t0 = b.firstT ?? firstEventT ?? r1(nowWallMs - (performance.timeOrigin + startPerf))
      const startedMs = b.firstWallMs ?? (performance.timeOrigin + startPerf + t0)
      const row = {
        session_id: sessionId,
        chunk_index: chunkIndex,
        started_at: new Date(startedMs).toISOString(),
        t0_ms: t0,
        app_version: appVersion,
        algo_version: algoVersion,
        n_packets: b.t.length,
        data: { t: b.t, x: b.x, y: b.y, z: b.z, rssi: b.rssi, bat: lastBattery, info_t: b.info_t },
        events: b.events,
        meta: chunkIndex === 0 ? meta : null,
      }
      chunkIndex++
      return row
    },
  }
}

// ── Upload queue ────────────────────────────────────────────────────────────
//
//   const q = createChunkQueue({ storage: localStorage, insert, now })
//   insert(row) → Promise<{ error }>   (supabase-js shape)
//   q.enqueue(row); await q.flush(); q.status()
//
// Oldest first; a failure stops the pass and waits STREAM_BACKOFF_MS[attempt]
// before the next try. Only a successful insert removes a row. Rows are keyed
// by session_id + chunk_index, so enqueueing the same chunk twice keeps one.
export function createChunkQueue({ storage = null, key = STREAM_QUEUE_KEY, insert, now = () => Date.now(), backoffMs = STREAM_BACKOFF_MS }) {
  let rows = load()
  let sent = 0
  let lastOkAt = null
  let lastError = null
  let failures = 0
  let nextAttemptAt = 0
  let inFlight = null
  let storageOk = true

  function load() {
    if (!storage) return []
    try {
      const raw = storage.getItem(key)
      const v = raw ? JSON.parse(raw) : []
      return Array.isArray(v) ? v : []
    } catch { return [] }
  }
  function save() {
    if (!storage) return
    try {
      if (rows.length) storage.setItem(key, JSON.stringify(rows))
      else storage.removeItem(key)
      storageOk = true
    } catch (err) {
      // Phone storage full: the rows stay in memory and keep being retried.
      storageOk = false
      lastError = `Could not save the queue on the phone (${err?.name || 'error'}); unsent chunks are kept in memory only`
    }
  }
  const idOf = (r) => `${r.session_id}:${r.chunk_index}`

  async function runFlush() {
    while (rows.length) {
      if (now() < nextAttemptAt) return
      const row = rows[0]
      let error = null
      try {
        const res = await insert(row)
        error = res?.error || null
      } catch (err) { error = err }
      if (error) {
        failures++
        lastError = error.message || String(error)
        nextAttemptAt = now() + backoffMs[Math.min(failures - 1, backoffMs.length - 1)]
        return
      }
      // the row may have been re-queued meanwhile; drop every copy of it
      const id = idOf(row)
      rows = rows.filter(r => idOf(r) !== id)
      save()
      sent++
      lastOkAt = now()
      failures = 0
      nextAttemptAt = 0
      if (storageOk) lastError = null
    }
  }

  return {
    enqueue(row) {
      const id = idOf(row)
      if (!rows.some(r => idOf(r) === id)) rows.push(row)
      save()
    },
    flush() {
      if (!inFlight) inFlight = runFlush().finally(() => { inFlight = null })
      return inFlight
    },
    // Try again now (the page calls this when the network comes back).
    retryNow() { nextAttemptAt = 0; return this.flush() },
    status() {
      return { sent, queued: rows.length, lastOkAt, lastError, failures, nextAttemptAt }
    },
    get rows() { return rows.slice() },
  }
}

// ── Paced breathing check ───────────────────────────────────────────────────
//
// Cue onsets for a guided breath at `bpm` breaths/min, inhaling for
// `inhaleFrac` of each breath, for `durationS` seconds from startT. Times are
// fixed from startT up front, so the logged time of a cue is its intended
// time, not whenever a frame happened to notice it.
export function pacedSchedule({ startT, bpm, inhaleFrac = PACED_INHALE_FRAC, durationS = PACED_DURATION_S }) {
  const periodMs = 60000 / bpm
  const inMs = periodMs * inhaleFrac
  const endT = startT + durationS * 1000
  const cues = []
  for (let k = 0; ; k++) {
    const tIn = startT + k * periodMs
    if (tIn >= endT - 1e-6) break
    cues.push({ t: tIn, phase: 'in' })
    const tOut = tIn + inMs
    if (tOut < endT - 1e-6) cues.push({ t: tOut, phase: 'out' })
  }
  return { cues, endT, periodMs, inMs }
}

// Where the guide is at time t: phase, 0-1 progress through that phase, and
// the circle's size (0 = empty lungs, 1 = full), eased so it breathes smoothly.
export function pacedPhaseAt(sched, startT, t) {
  if (t < startT) return { phase: 'wait', progress: 0, size: 0, done: false }
  if (t >= sched.endT) return { phase: 'end', progress: 1, size: 0, done: true }
  const into = (t - startT) % sched.periodMs
  const ease = (p) => 0.5 - 0.5 * Math.cos(Math.PI * p)
  if (into < sched.inMs) {
    const p = into / sched.inMs
    return { phase: 'in', progress: p, size: ease(p), done: false }
  }
  const p = (into - sched.inMs) / (sched.periodMs - sched.inMs)
  return { phase: 'out', progress: p, size: 1 - ease(p), done: false }
}
