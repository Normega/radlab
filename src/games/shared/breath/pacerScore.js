// ── pacerScore.js ───────────────────────────────────────────────────────────
//
// Detected breaths against a pacer that a person followed. Pure, React-free.
//
// The pacer is what was asked for, not what the lungs did: a miss here is either
// the person's or the algorithm's. So every score comes with a chance level, the
// score the same detections get against the same pacer moved in time. A steady
// pacer is easy to match by luck and mostly tests the count; a changing one is
// what tests single breaths.
//
// Tests: node src/games/shared/breath/pacerScore.test.mjs

import { EVENT_HZ, bestLag, median, toGrid } from './breathEvents.js'

export const TOL_MS = 1000          // a breath must start this close to its cue ...
export const TOL_SHARE = 0.25       // ... and within this share of the cue's length
const LAG_MS = [-500, 1500]         // one constant delay per step, for reaction and rise
const LAG_STEP = 50

const lengthOf = (c) => c.inMs + c.topMs + c.outMs + c.restMs
const tolOf = (c) => Math.min(TOL_MS, TOL_SHARE * (c.inMs + c.outMs))

// One-to-one, closest first, after one delay. → [{ i (cue), j (onset), d (ms) }]
function match(cues, onsets, lag) {
  const near = []
  for (let i = 0; i < cues.length; i++) for (let j = 0; j < onsets.length; j++) {
    const d = onsets[j] - cues[i].t - lag
    if (Math.abs(d) <= tolOf(cues[i])) near.push({ i, j, d })
  }
  near.sort((a, b) => Math.abs(a.d) - Math.abs(b.d))
  const I = new Set(), J = new Set(), out = []
  for (const p of near) if (!I.has(p.i) && !J.has(p.j)) { I.add(p.i); J.add(p.j); out.push(p) }
  return out.sort((a, b) => a.i - b.i)
}
// The delay that matches most breaths, then the one with the least scatter.
export function matchCues(cues, onsets) {
  let best = { pairs: [], lagMs: 0, off: Infinity }
  for (let lag = LAG_MS[0]; lag <= LAG_MS[1]; lag += LAG_STEP) {
    const pairs = match(cues, onsets, lag), off = pairs.reduce((s, p) => s + Math.abs(p.d), 0)
    if (pairs.length > best.pairs.length || (pairs.length === best.pairs.length && off < best.off)) best = { pairs, lagMs: lag, off }
  }
  return best
}

// The same detections against the pacer moved round in time by every 1.3 s that
// is not near its true place. → { mean, high } as shares; high = 95th percentile
export function chanceLevel(cues, onsets, t0, t1) {
  const span = t1 - t0, got = []
  for (let by = 3900; by < span - 3900; by += 1300) {
    const moved = cues.map(c => ({ ...c, t: t0 + (c.t - t0 + by) % span })).sort((a, b) => a.t - b.t)
    got.push(matchCues(moved, onsets).pairs.length / cues.length)
  }
  if (got.length < 5) return { mean: NaN, high: NaN }
  got.sort((a, b) => a - b)
  return { mean: got.reduce((s, v) => s + v, 0) / got.length, high: got[Math.floor(0.95 * (got.length - 1))] }
}

function rankCorrelation(a, b) {
  const rank = (v) => v.map(x => (v.filter(y => y < x).length + v.filter(y => y <= x).length - 1) / 2)
  const p = rank(a), q = rank(b), m = (a.length - 1) / 2
  let pq = 0, pp = 0, qq = 0
  for (let i = 0; i < p.length; i++) { pq += (p[i] - m) * (q[i] - m); pp += (p[i] - m) ** 2; qq += (q[i] - m) ** 2 }
  return pq / Math.sqrt(pp * qq || 1)
}

//   block    { t0, t1, cues, pacer }
//   onsets   detected in-breath starts (ms)
//   breaths  [{ on, size }] for the size check, optional
//   bad      1 where the camera could not tell, at EVENT_HZ from t0, optional
//   → { asked, found, extra, missed: [{ t, notSure }], extras: [ms], lagMs, scatterMs, intervalPct, sizeR, chance }
export function scorePaced(block, onsets, { breaths = [], bad = null } = {}) {
  const cues = block.cues, mine = onsets.filter(t => t >= block.t0 - 500 && t <= block.t1)
  const { pairs, lagMs } = matchCues(cues, mine)
  const gotCue = new Set(pairs.map(p => p.i)), gotOn = new Set(pairs.map(p => p.j))
  const notSure = (c) => {
    if (!bad) return false
    const a = Math.max(0, Math.round((c.t - block.t0) * EVENT_HZ / 1000)), b = Math.min(bad.length, a + Math.round((c.inMs + lagMs) * EVENT_HZ / 1000))
    for (let i = a; i < b; i++) if (bad[i]) return true
    return false
  }
  // The first and last breath of a step can run over its edges, so a detection
  // there with no cue of its own is not called false.
  const last = cues[cues.length - 1], lastEnd = last ? last.t + lengthOf(last) : block.t1
  const extras = mine.filter((t, j) => !gotOn.has(j) && t > block.t0 + 500 && t < Math.min(block.t1, lastEnd) - 1000)
  const intervals = []
  for (let q = 1; q < pairs.length; q++) {
    const a = pairs[q - 1], b = pairs[q]
    if (b.i !== a.i + 1 || b.j !== a.j + 1) continue
    const want = cues[b.i].t - cues[a.i].t
    intervals.push(100 * Math.abs(mine[b.j] - mine[a.j] - want) / want)
  }
  const sizes = pairs.map(p => [cues[p.i].size, breaths.find(b => Math.abs(b.on - mine[p.j]) < 60)?.size]).filter(x => x[1] != null)
  const varied = new Set(sizes.map(x => x[0])).size > 1
  const m = pairs.length ? pairs.reduce((s, p) => s + p.d, 0) / pairs.length : 0
  return {
    asked: cues.length, found: pairs.length, extra: extras.length, extras,
    missed: cues.filter((_, i) => !gotCue.has(i)).map(c => ({ t: c.t, notSure: notSure(c) })),
    lagMs, scatterMs: pairs.length > 2 ? Math.sqrt(pairs.reduce((s, p) => s + (p.d - m) ** 2, 0) / (pairs.length - 1)) : NaN,
    intervalPct: intervals.length >= 3 ? median(intervals) : NaN,
    sizeR: varied && sizes.length >= 8 ? rankCorrelation(sizes.map(x => x[0]), sizes.map(x => x[1])) : NaN,
    chance: chanceLevel(cues, mine, block.t0, block.t1),
  }
}

// Every step of a session that has a pacer or should show no breaths.
//   score  from scoreSession; live: finished breaths from the live detector, and
//   current: the one still going at the end, counted once it has turned
//   → { rows, checks: [{ id, label, value, target, pass }] }
export function scorePacerSession({ blocks, score, live = [], current = null }) {
  const rows = score.blocks.map((r, k) => {
    const b = blocks[k], row = { id: b.id, kind: b.kind }
    const liveOn = [...live, ...(current?.peak != null ? [current] : [])].map(x => x.on)
    if (b.cues && b.kind !== 'empty') {
      Object.assign(row, scorePaced(b, score.camera.onsets, { breaths: score.camera.breaths, bad: r.camBad }))
      const l = scorePaced(b, liveOn)
      row.live = { found: l.found, extra: l.extra }
      const p = toGrid(b.pacer.t, b.pacer.v, b.t0, b.t1), c = toGrid(r.trace.t, r.trace.cam, b.t0, b.t1)
      row.followR = bestLag(p.y, c.y, EVENT_HZ, LAG_MS[1], { minMs: LAG_MS[0], signed: true }).r
    }
    if (b.kind === 'hold') { row.falseBreaths = r.holdBreathsCam; row.stillS = b.holds.reduce((s, [a, z]) => s + (z - a) / 1000, 0) }
    if (b.kind === 'empty') { row.falseBreaths = r.camCount; row.stillS = r.seconds }
    return row
  })
  const paced = rows.filter(r => r.kind === 'paced' && r.asked), sham = rows.filter(r => r.kind === 'sham' && r.asked), quiet = rows.filter(r => r.falseBreaths != null)
  const sum = (list, f) => list.reduce((s, r) => s + f(r), 0), pct = (a, b) => (b ? a / b : NaN)
  const out = []
  if (paced.length) {
    const asked = sum(paced, r => r.asked), found = sum(paced, r => r.found), extra = sum(paced, r => r.extra)
    out.push({ id: 'found', label: 'Paced breaths found', value: `${found} of ${asked}`, target: 'at least 95%', pass: pct(found, asked) >= 0.95 })
    out.push({ id: 'extra', label: 'Breaths found that were not paced', value: String(extra), target: 'at most 5%', pass: pct(extra, found + extra) <= 0.05 })
    const lf = sum(paced, r => r.live.found), le = sum(paced, r => r.live.extra)
    out.push({ id: 'live', label: 'The same, as it happened', value: `${lf} of ${asked}, ${le} extra`, target: 'at least 95%, at most 5% extra', pass: pct(lf, asked) >= 0.95 && pct(le, lf + le) <= 0.05 })
    out.push({ id: 'up', label: 'In-breath reads as up', value: paced.every(r => r.followR >= 0.7) ? 'every step' : 'not every step', target: 'every step', pass: paced.every(r => r.followR >= 0.7) })
    const ch = paced.find(r => r.id === 'changing')
    if (ch) {
      out.push({ id: 'interval', label: 'Breath length, off by', value: Number.isFinite(ch.intervalPct) ? `${ch.intervalPct.toFixed(0)}% (median)` : 'not enough breaths', target: 'at most 10%', pass: ch.intervalPct <= 10 })
      out.push({ id: 'chance', label: 'Score with the line moved in time', value: Number.isFinite(ch.chance.mean) ? `${Math.round(100 * ch.chance.mean)}%` : 'not enough breaths', target: 'well below the real score', pass: ch.found / ch.asked > ch.chance.high + 0.2 })
    }
  }
  for (const r of sham) out.push({ id: 'sham', label: 'Matches while you ignored the line', value: `${r.found} of ${r.asked}`, target: 'no better than chance', pass: r.found / r.asked <= Math.max(0.7, r.chance.high) })
  if (quiet.length) out.push({ id: 'still', label: 'Breaths during holds or an empty chair', value: `${sum(quiet, r => r.falseBreaths)} in ${Math.round(sum(quiet, r => r.stillS))} s`, target: 'none', pass: sum(quiet, r => r.falseBreaths) === 0 })
  return { rows, checks: out }
}
