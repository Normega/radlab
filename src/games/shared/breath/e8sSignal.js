// ── e8sSignal.js ────────────────────────────────────────────────────────────
//
// Pure, React-free signal code for Tag Scope (/tag-scope): can a Minew E8S
// accelerometer tag, heard only through its BLE advertisements, show
// breathing? The tag is never connected to; it broadcasts its latest X/Y/Z
// reading roughly every 105 ms and the phone listens.
// Imports use explicit .js extensions so node can run the tests directly:
//   node src/games/shared/breath/e8sSignal.test.mjs
//
// Units and clocks:
//   accel   mg from decode on (frame int16 big-endian / 256 = g, times 1000).
//           Effective resolution on the bench was 8-12 mg; breathing swings
//           were 30-80 mg.
//   time    performance.now() ms (the advertisement event's timeStamp). Wall
//           time is that plus performance.timeOrigin, captured per packet.
//   rate    the tag sends ~9.5 frames/s, but arrival is irregular (and on some
//           radios duty-cycled), so packets are resampled onto a fixed 10 Hz
//           grid before any filtering.

import {
  createBandpass, createRunningMean, covariance3, topEigen3, dot3, breathSizeMg,
  resampleLinear, rhythmAcf, rateZeroCrossBpm,
} from './beltScopeSignal.js'

export const FFE1 = '0000ffe1-0000-1000-8000-00805f9b34fb'   // Minew BeaconPlus service data
export const FEAA = '0000feaa-0000-1000-8000-00805f9b34fb'   // Eddystone
export const E8S_GRID_HZ = 10
export const E8S_NOMINAL_HZ = 9.5          // ACC frames/s the tag sends (~105 ms interval)
export const E8S_BREATH_BAND_HZ = [0.05, 0.7]
// Bump when the breath maths below changes; streamed chunks carry it.
export const E8S_ALGO_VERSION = 'e8s-1.0'
export const E8S_RHYTHM_HZ = 5
export const GAP_OK_MS = 300               // a packet interval up to this is not a gap
export const LONG_GAP_MS = 1000            // "gaps > 1 s" on the reception card

// ── Decoding ────────────────────────────────────────────────────────────────

export function toHex(bytes) {
  return Array.from(bytes, v => v.toString(16).padStart(2, '0')).join(' ')
}

// Minew BeaconPlus service data on 0xFFE1:
//   byte 0 = 0xA1 (frame type), byte 1 = version (0x03 ACC, 0x08 Info)
//   ACC:  byte 2 battery %, bytes 3-4 X, 5-6 Y, 7-8 Z, signed 8.8 fixed point
//         big-endian (g)
//   Info: byte 2 battery %
// DataView offsets are relative to the view, so a view into the middle of a
// larger buffer (which is what Chrome hands over) decodes correctly.
export function decodeE8sFrame(dv) {
  const out = { type: 'ffe1_other', hex: '', battery: null, x: null, y: null, z: null, key: null, counts: null }
  if (!dv || !dv.byteLength) return out
  const b = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength)
  out.hex = toHex(b)
  if (b.length >= 9 && b[0] === 0xA1 && b[1] === 0x03) {
    out.type = 'acc'
    out.battery = b[2]
    out.x = dv.getInt16(3, false) / 256 * 1000
    out.y = dv.getInt16(5, false) / 256 * 1000
    out.z = dv.getInt16(7, false) / 256 * 1000
    out.key = toHex(b.subarray(3, 9))
    // the frame's raw int16 readings (g = count / 256), for lossless streaming
    out.counts = [dv.getInt16(3, false), dv.getInt16(5, false), dv.getInt16(7, false)]
  } else if (b.length >= 3 && b[0] === 0xA1 && b[1] === 0x08) {
    out.type = 'info'
    out.battery = b[2]
  }
  return out
}

// Inverse of the ACC decode (for the simulator and the tests).
export function encodeAccFrame({ battery = 100, xMg = 0, yMg = 0, zMg = 0 } = {}) {
  const dv = new DataView(new ArrayBuffer(9))
  dv.setUint8(0, 0xA1); dv.setUint8(1, 0x03); dv.setUint8(2, Math.max(0, Math.min(255, Math.round(battery))))
  const q = (mg) => Math.max(-32768, Math.min(32767, Math.round(mg / 1000 * 256)))
  dv.setInt16(3, q(xMg), false); dv.setInt16(5, q(yMg), false); dv.setInt16(7, q(zMg), false)
  return dv
}

export function encodeInfoFrame({ battery = 100 } = {}) {
  const dv = new DataView(new ArrayBuffer(3))
  dv.setUint8(0, 0xA1); dv.setUint8(1, 0x08); dv.setUint8(2, battery)
  return dv
}

// Name an advertisement that carries no Minew 0xFFE1 data, so we can see what
// the tag is sending. `e` is a BluetoothAdvertisingEvent (or anything with
// serviceData / manufacturerData Maps).
export function describeOther(e) {
  const sd = e?.serviceData, md = e?.manufacturerData
  if (sd?.has?.(FEAA)) {
    const dv = sd.get(FEAA)
    const b0 = dv && dv.byteLength ? dv.getUint8(0) : -1
    return { 0x00: 'eddystone_uid', 0x10: 'eddystone_url', 0x20: 'eddystone_tlm' }[b0] || 'eddystone_other'
  }
  if (md?.has?.(0x004C)) return 'ibeacon'
  if (md?.size) return 'manufacturer_other'
  return sd?.size ? 'service_other' : 'empty'
}

export function summarize(e) {
  const parts = []
  const bytes = (dv) => toHex(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength))
  e?.serviceData?.forEach((dv, uuid) => parts.push(`svc ${String(uuid).slice(4, 8)}: ${bytes(dv)}`))
  e?.manufacturerData?.forEach((dv, id) => parts.push(`mfr 0x${id.toString(16).padStart(4, '0')}: ${bytes(dv)}`))
  if (e?.uuids?.length) parts.push(`uuids ${e.uuids.map(u => String(u).slice(4, 8)).join(' ')}`)
  return parts.join(' | ')
}

// ── Small statistics ────────────────────────────────────────────────────────

export function quantile(a, q) {
  if (!a.length) return NaN
  const s = Float64Array.from(a).sort()
  const p = (s.length - 1) * q
  const i = Math.floor(p), f = p - i
  return i + 1 < s.length ? s[i] * (1 - f) + s[i + 1] * f : s[i]
}
export const median = (a) => quantile(a, 0.5)

// ── Reception statistics ────────────────────────────────────────────────────
//
// push(t, type, isNew) for every advertisement heard (type 'acc', 'info',
// 'ffe1_other', 'ibeacon' ...; isNew = the ACC reading differs from the last
// one, so a repeated reading counts as a packet but not as a new sample).
// snapshot(now) → the reception card.
//   verdict  'waiting'     under 5 s since the first packet
//            'full'        ACC >= 8/s and median ACC gap <= 130 ms
//            'partial'     ACC 3-8/s (or >= 8/s with a slow median gap)
//            'duty_cycled' ACC < 3/s (what the Windows PC did)
export function createReceptionStats({ windowMs = 10000, waitMs = 5000 } = {}) {
  let recent = []           // { t, type, isNew } within the window
  let firstT = null, lastAccT = null
  const totals = { all: 0, acc: 0, fresh: 0, longGaps: 0 }
  const typeCounts = {}

  return {
    push(t, type, isNew = null) {
      if (firstT == null) firstT = t
      totals.all++
      typeCounts[type] = (typeCounts[type] || 0) + 1
      if (type === 'acc') {
        totals.acc++
        if (isNew) totals.fresh++
        if (lastAccT != null && t - lastAccT > LONG_GAP_MS) totals.longGaps++
        lastAccT = t
      }
      recent.push({ t, type, isNew })
      if (recent.length > 4096 || (recent.length && t - recent[0].t > windowMs * 2)) {
        recent = recent.filter(p => t - p.t <= windowMs)
      }
    },
    reset() {
      recent = []; firstT = null; lastAccT = null
      totals.all = 0; totals.acc = 0; totals.fresh = 0; totals.longGaps = 0
      for (const k of Object.keys(typeCounts)) delete typeCounts[k]
    },
    snapshot(now) {
      const since = firstT == null ? 0 : Math.max(0, now - firstT)
      const win = recent.filter(p => now - p.t <= windowMs && p.t <= now)
      const span = Math.max(1, Math.min(windowMs, since)) / 1000
      const acc = win.filter(p => p.type === 'acc')
      const gaps = []
      for (let i = 1; i < acc.length; i++) gaps.push(acc[i].t - acc[i - 1].t)
      // the silence since the last ACC counts as a gap in progress
      if (acc.length && now - acc[acc.length - 1].t > LONG_GAP_MS) gaps.push(now - acc[acc.length - 1].t)
      const accPerS = acc.length / span
      const medGap = median(gaps)
      let verdict
      if (firstT == null || since < waitMs) verdict = 'waiting'
      else if (accPerS >= 8 && medGap <= 130) verdict = 'full'
      else if (accPerS >= 3) verdict = 'partial'
      else verdict = 'duty_cycled'
      const sessionS = since / 1000
      return {
        verdict,
        windowS: span,
        allPerS: win.length / span,
        accPerS,
        newPerS: acc.filter(p => p.isNew).length / span,
        pctNominal: 100 * accPerS / E8S_NOMINAL_HZ,
        medianGapMs: medGap,
        p90GapMs: quantile(gaps, 0.9),
        maxGapMs: gaps.length ? Math.max(...gaps) : NaN,
        longGapsWindow: gaps.filter(g => g > LONG_GAP_MS).length,
        longGapsTotal: totals.longGaps,
        sessionS,
        sessionAccPerS: sessionS > 0 ? totals.acc / sessionS : NaN,
        totals: { ...totals },
        typeCounts: { ...typeCounts },
      }
    },
  }
}

// ── Grid resampler ──────────────────────────────────────────────────────────
//
// Irregular packets → samples on a fixed grid (multiples of 1000/fs ms), by
// linear interpolation between consecutive packets. Each grid sample says
// whether it was bridged across a hole:
//   interval <= 300 ms          gap false
//   300 ms < interval <= 5 s    gap true (drawn dashed); long true when the
//                               hole is over bridgeMs (2 s), which the
//                               breathing readouts count as missing data
//   interval > 5 s              nothing is emitted and push() reports reset:
//                               the filters start again from this packet
// Out-of-order or same-time packets are ignored.
export function createGridResampler({ fs = E8S_GRID_HZ, bridgeMs = 2000, resetMs = 5000, okMs = GAP_OK_MS } = {}) {
  const step = 1000 / fs
  let prev = null
  return {
    push(t, x, y, z) {
      if (!Number.isFinite(t) || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return { samples: [], reset: false }
      if (prev == null) { prev = { t, x, y, z }; return { samples: [], reset: false } }
      const dt = t - prev.t
      if (!(dt > 0)) return { samples: [], reset: false }
      if (dt > resetMs) { prev = { t, x, y, z }; return { samples: [], reset: true } }
      const gap = dt > okMs, long = dt > bridgeMs
      const samples = []
      for (let k = Math.floor(prev.t / step) + 1; k * step <= t; k++) {
        const tg = k * step
        const f = (tg - prev.t) / dt
        samples.push({
          t: tg,
          x: prev.x + (x - prev.x) * f, y: prev.y + (y - prev.y) * f, z: prev.z + (z - prev.z) * f,
          gap, long,
        })
      }
      prev = { t, x, y, z }
      return { samples, reset: false }
    },
    clear() { prev = null },
  }
}

// ── The live processor ──────────────────────────────────────────────────────
//
//   pushPacket(t, x, y, z)   one ACC reading (mg); resampled to the 10 Hz grid
//   flip() / polarity        invert the breath trace (display only)
//   history(windowMs)        → { t, dx, dy, dz, c, gap, raw: {t, dx, dy, dz} }
//                              NaN entries mark breaks (resets); newest last
//   stats()                  → breathing readouts over the last 40 s
//
// Per grid sample: the x/y/z view is the sample minus its 10 s running mean;
// the breath trace is each axis band-passed (E8S_BREATH_BAND_HZ) and projected
// on the top principal direction of the last 20 s, re-estimated every 0.5 s
// once 5 s are held, sign-continuous between updates.
export function createE8sProcessor({ fs = E8S_GRID_HZ, meanS = 10, pcaS = 20, statsS = 40, historyS = 65, bridgeMs = 2000, resetMs = 5000 } = {}) {
  const grid = createGridResampler({ fs, bridgeMs, resetMs })
  const means = [0, 1, 2].map(() => createRunningMean(Math.round(meanS * fs)))
  let bps = [0, 1, 2].map(() => createBandpass(fs, E8S_BREATH_BAND_HZ))
  const nPca = Math.round(pcaS * fs)
  const pca = [new Float64Array(nPca), new Float64Array(nPca), new Float64Array(nPca)]
  let pcaLen = 0, pcaHead = 0
  const nStats = Math.round(statsS * fs)
  const comb = new Float64Array(nStats)
  const combLong = new Uint8Array(nStats)
  let combLen = 0, combHead = 0
  const nHist = Math.round(historyS * fs)
  const H = {
    t: new Float64Array(nHist), dx: new Float64Array(nHist), dy: new Float64Array(nHist),
    dz: new Float64Array(nHist), c: new Float64Array(nHist), gap: new Uint8Array(nHist),
  }
  let histLen = 0, histHead = 0
  const nRaw = Math.round(historyS * 12)
  const R = { t: new Float64Array(nRaw), dx: new Float64Array(nRaw), dy: new Float64Array(nRaw), dz: new Float64Array(nRaw) }
  let rawLen = 0, rawHead = 0
  const pcaMin = Math.round(5 * fs)
  const dirEvery = Math.max(1, Math.round(fs / 2))
  let dir = null, share = NaN, sinceDir = 0, count = 0, resets = 0, polarity = 1, dirUpdates = 0

  function pushHist(t, dx, dy, dz, c, gap) {
    H.t[histHead] = t; H.dx[histHead] = dx; H.dy[histHead] = dy; H.dz[histHead] = dz; H.c[histHead] = c; H.gap[histHead] = gap ? 1 : 0
    histHead = (histHead + 1) % nHist
    if (histLen < nHist) histLen++
  }

  function pushGrid(s) {
    count++
    const v = [s.x, s.y, s.z]
    const m = v.map((val, i) => means[i].push(val))
    const b = v.map((val, i) => bps[i].step(val))
    for (let i = 0; i < 3; i++) pca[i][pcaHead] = b[i]
    pcaHead = (pcaHead + 1) % nPca
    if (pcaLen < nPca) pcaLen++
    if (++sinceDir >= dirEvery && pcaLen >= pcaMin) {
      sinceDir = 0
      const e = topEigen3(covariance3(pca[0], pca[1], pca[2], pcaLen), dir)
      if (e.dir && e.dir.every(Number.isFinite)) { dir = e.dir; share = e.share; dirUpdates++ }
    }
    const c = dir ? dot3(dir, b) : 0
    comb[combHead] = c; combLong[combHead] = s.long ? 1 : 0
    combHead = (combHead + 1) % nStats
    if (combLen < nStats) combLen++
    pushHist(s.t, s.x - m[0], s.y - m[1], s.z - m[2], c, s.gap)
  }

  function doReset(t) {
    resets++
    bps = [0, 1, 2].map(() => createBandpass(fs, E8S_BREATH_BAND_HZ))
    pcaLen = 0; pcaHead = 0; sinceDir = 0
    combLen = 0; combHead = 0
    // dir is kept as the seed, so the trace keeps its sign after the hole
    pushHist(t, NaN, NaN, NaN, NaN, true)   // a break in the drawn traces
  }

  function ringOrder(len, head, cap) {
    const start = (head - len + cap) % cap
    return (i) => (start + i) % cap
  }

  return {
    pushPacket(t, x, y, z) {
      const r = grid.push(t, x, y, z)
      if (r.reset) doReset(t)
      for (const s of r.samples) pushGrid(s)
      const mx = means[0].mean, my = means[1].mean, mz = means[2].mean
      if (Number.isFinite(mx)) {
        R.t[rawHead] = t; R.dx[rawHead] = x - mx; R.dy[rawHead] = y - my; R.dz[rawHead] = z - mz
        rawHead = (rawHead + 1) % nRaw
        if (rawLen < nRaw) rawLen++
      }
      return r
    },
    pushGrid,
    flip() { polarity = -polarity },
    set polarity(p) { polarity = p < 0 ? -1 : 1 },
    get polarity() { return polarity },
    get sampleCount() { return count },
    get resetCount() { return resets },
    get direction() { return dir ? dir.slice() : null },
    get directionUpdates() { return dirUpdates },
    get staticMg() { return means.map(mm => mm.mean) },
    history(windowMs = 60000) {
      const out = { t: [], dx: [], dy: [], dz: [], c: [], gap: [], raw: { t: [], dx: [], dy: [], dz: [] } }
      if (histLen) {
        const at = ringOrder(histLen, histHead, nHist)
        const newest = H.t[at(histLen - 1)]
        for (let i = 0; i < histLen; i++) {
          const k = at(i)
          if (newest - H.t[k] > windowMs) continue
          out.t.push(H.t[k]); out.dx.push(H.dx[k]); out.dy.push(H.dy[k]); out.dz.push(H.dz[k])
          out.c.push(polarity * H.c[k]); out.gap.push(H.gap[k] === 1)
        }
      }
      if (rawLen) {
        const at = ringOrder(rawLen, rawHead, nRaw)
        const newest = R.t[at(rawLen - 1)]
        for (let i = 0; i < rawLen; i++) {
          const k = at(i)
          if (newest - R.t[k] > windowMs) continue
          out.raw.t.push(R.t[k]); out.raw.dx.push(R.dx[k]); out.raw.dy.push(R.dy[k]); out.raw.dz.push(R.dz[k])
        }
      }
      return out
    },
    stats() {
      const windowS = combLen / fs
      const base = {
        windowS, share, direction: dir, polarity,
        sizeMg: NaN, rateZc: NaN, rateAcf: NaN, rhythm: NaN, gapFrac: NaN,
        adequate: false, reason: 'collecting', approx: false,
      }
      if (combLen < Math.round(5 * fs) || !dir) return base
      const at = ringOrder(combLen, combHead, nStats)
      const c = new Array(combLen)
      let longN = 0
      for (let i = 0; i < combLen; i++) { const k = at(i); c[i] = polarity * comb[k]; longN += combLong[k] }
      const sizeMg = breathSizeMg(c)
      const rateZc = rateZeroCrossBpm(c, fs)
      const r = rhythmAcf(resampleLinear(c, fs, E8S_RHYTHM_HZ), E8S_RHYTHM_HZ)
      const rateAcf = Number.isFinite(r.periodS) && r.periodS > 0 ? 60 / r.periodS : NaN
      const gapFrac = longN / combLen
      let reason = null
      if (windowS < 20) reason = 'collecting'
      else if (!(sizeMg >= 8)) reason = 'signal too small'
      else if (!(r.rhythm >= 0.3)) reason = 'not rhythmic yet'
      else if (gapFrac > 0.25) reason = 'too many gaps'
      else if (!Number.isFinite(rateZc)) reason = 'not rhythmic yet'
      const approx = Number.isFinite(rateZc) && Number.isFinite(rateAcf) && Math.abs(rateZc - rateAcf) / rateZc > 0.2
      return { ...base, sizeMg, rateZc, rateAcf, rhythm: r.rhythm, gapFrac, adequate: reason == null, reason: reason ?? '', approx }
    },
  }
}

// The breaths/min chip: one decimal when adequate ("~" when the zero-crossing
// and autocorrelation rates disagree by over 20%), otherwise a dash and why.
export function formatRate(st) {
  if (!st) return { value: '—', note: 'collecting' }
  if (!st.adequate) return { value: '—', note: st.reason || 'collecting' }
  return { value: `${st.approx ? '~' : ''}${st.rateZc.toFixed(1)}`, note: st.approx ? 'two estimates disagree' : 'breaths per minute' }
}

// ── CSV ─────────────────────────────────────────────────────────────────────
//
// One row per advertisement heard while recording, plus one per marker, in
// arrival order. The prototype's layout (e8s_test.html), so the two read alike.
//   row: { wallMs, tMs, type, rssi, battery, x, y, z (mg), isNew, hex, marker }
//   tMs is ms since the recording started; x_g..z_g are g to 5 decimals.

export const E8S_CSV_HEADER = 'wall_time_iso,t_ms,type,rssi_dbm,battery_pct,x_g,y_g,z_g,is_new_sample,raw_hex,marker'

const cell = (v) => String(v ?? '').replace(/[,\r\n]+/g, ' ')
const gCell = (mg) => (mg == null || !Number.isFinite(mg) ? '' : (mg / 1000).toFixed(5))

export function markerRow({ wallMs, tMs, label = 'inhale' }) {
  const clean = String(label ?? '').replace(/,/g, ' ').trim() || 'inhale'
  return { wallMs, tMs, type: 'marker', marker: clean }
}

export function buildE8sCsv(rows) {
  const body = rows.map(r => [
    Number.isFinite(r.wallMs) ? new Date(r.wallMs).toISOString() : '',
    Number.isFinite(r.tMs) ? r.tMs.toFixed(1) : '',
    cell(r.type),
    Number.isFinite(r.rssi) ? r.rssi : '',
    Number.isFinite(r.battery) ? r.battery : '',
    gCell(r.x), gCell(r.y), gCell(r.z),
    r.isNew == null ? '' : (r.isNew ? 1 : 0),
    cell(r.hex),
    cell(r.type === 'marker' ? String(r.marker ?? '').replace(/,/g, ' ') : r.marker),
  ].join(','))
  return [E8S_CSV_HEADER, ...body].join('\n')
}

// e8s_YYYYMMDD_HHMMSS.csv, local time.
export function e8sFileName(ms) {
  const d = new Date(ms)
  const p = (n) => String(n).padStart(2, '0')
  return `e8s_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.csv`
}

// ── Simulator ───────────────────────────────────────────────────────────────
//
// A fake E8S for ?sim=1 and the tests: gravity ~1 g tilted 10°, breathing
// along an axis at right angles to it, sensor noise, readings quantised to
// quantMg (the tag's effective resolution) and then to the frame's 1/256 g,
// one ACC frame every intervalMs ± jitterMs, an Info frame every ~5 s, and a
// chance dropProb that any frame is not heard. size, rate, dropProb and hold
// (breath held: no breathing movement) can be changed while it runs.
//   packetsUntil(now) → [{ t, dv, rssi }]   t on the performance.now() clock

export function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function createE8sSim({
  seed = 7, rateBpm = 10, sizeMg = 50, noiseMg = 4, quantMg = 10, intervalMs = 105, jitterMs = 8,
  dropProb = 0, battery = 87, axisDeg = 0, infoEveryMs = 5000,
} = {}) {
  const rand = mulberry32(seed)
  const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand())
  const tilt = 10 * Math.PI / 180
  const g = [0, 1000 * Math.sin(tilt), 1000 * Math.cos(tilt)]          // mostly +z
  const u0 = [1, 0, 0]                                                   // ⟂ gravity
  const w0 = [0, Math.cos(tilt), -Math.sin(tilt)]                        // ⟂ both
  const a = axisDeg * Math.PI / 180
  const u = [0, 1, 2].map(i => Math.cos(a) * u0[i] + Math.sin(a) * w0[i])
  let size = sizeMg, rate = rateBpm, drop = dropProb, hold = false
  let phase = 0, lastT = null, nextT = null, nextInfo = null
  const q = (v) => (quantMg > 0 ? Math.round(v / quantMg) * quantMg : v)

  const sim = {
    set size(v) { size = Math.max(0, v) }, get size() { return size },
    set rate(v) { rate = Math.max(2, Math.min(40, v)) }, get rate() { return rate },
    set dropProb(v) { drop = Math.max(0, Math.min(1, v)) }, get dropProb() { return drop },
    set hold(v) { hold = !!v }, get hold() { return hold },
    get axis() { return u.slice() },
    packetsUntil(now) {
      if (nextT == null) { nextT = now; lastT = now; nextInfo = now + infoEveryMs / 2 }
      if (now - nextT > 3000) { nextT = now - 3000; lastT = nextT }       // background-tab catch-up cap
      const out = []
      while (nextT <= now) {
        const t = nextT
        phase += 2 * Math.PI * (rate / 60) * (t - lastT) / 1000
        lastT = t
        const b = hold ? 0 : size * Math.sin(phase)
        const v = [0, 1, 2].map(k => q(g[k] + b * u[k] + noiseMg * gauss()))
        const rssi = Math.round(-62 + 3 * gauss())
        if (rand() >= drop) out.push({ t, rssi, dv: encodeAccFrame({ battery, xMg: v[0], yMg: v[1], zMg: v[2] }) })
        if (t >= nextInfo) {
          nextInfo = t + infoEveryMs
          if (rand() >= drop) out.push({ t: t + 1, rssi, dv: encodeInfoFrame({ battery }) })
        }
        nextT = t + intervalMs + jitterMs * (2 * rand() - 1)
      }
      return out
    },
  }
  return sim
}
