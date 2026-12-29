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
// A breath whose in-breath fell where the camera could not tell (movement, or out
// of sight) is not judged: it is neither found nor missed. How many were left out,
// and how much of the time, is always given beside the score, because a score on
// very little signal says little. A breath found where the cue before it was not
// judged is not called extra either, but it is counted (extraOut).
//
// Tests: node src/games/shared/breath/pacerScore.test.mjs

import { EVENT_HZ, bestLag, median, toGrid } from './breathEvents.js'

export const TOL_MS = 1000          // a breath must start this close to its cue ...
export const TOL_SHARE = 0.25       // ... and within this share of the cue's length
const LAG_MS = [-500, 1500]         // one constant delay per step, for reaction and rise
const LAG_STEP = 50
const JUDGE_MS = [-500, 2000]        // around a cue: with any part of this left out, the breath is not judged
const AFTER_MS = 1500                // live, a breath counts once the next one starts, so it must be clear until then
export const USABLE_MIN = 0.8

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
// is not near its true place. Cues that land where the camera could not tell are
// left out there too. → { mean, high } as shares; high = 95th percentile
export function chanceLevel(cues, onsets, t0, t1, isOut = () => false) {
  const span = t1 - t0, got = []
  for (let by = 3900; by < span - 3900; by += 1300) {
    const moved = cues.map(c => ({ ...c, t: t0 + (c.t - t0 + by) % span })).sort((a, b) => a.t - b.t).filter(c => !isOut(c))
    if (moved.length < 3 || moved.length < cues.length / 4) continue
    got.push(matchCues(moved, onsets).pairs.length / moved.length)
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

// Seconds in a row with nothing left out → how well trace c follows line p there,
// averaged by length. A lean moves the trace for good, so each stretch stands alone,
// and slow drift is taken off both first: in a short stretch it can outweigh the
// breaths and make an upright trace look upside down.
const DRIFT_S = 14                   // longer than any breath asked for
function level(y) {
  const h = Math.round(DRIFT_S * EVENT_HZ / 2), out = new Float32Array(y.length)
  let sum = 0, a = 0, b = 0
  for (let i = 0; i < y.length; i++) {
    while (b < Math.min(y.length, i + h + 1)) sum += y[b++]
    while (a < i - h) sum -= y[a++]
    out[i] = y[i] - sum / (b - a)
  }
  return out
}
function followed(p, c, bad) {
  let sum = 0, len = 0, from = 0
  for (let i = 0; i <= c.length; i++) {
    if (i < c.length && !bad?.[i]) continue
    if (i - from >= 8 * EVENT_HZ) {
      sum += (i - from) * bestLag(level(p.subarray(from, i)), level(c.subarray(from, i)), EVENT_HZ, LAG_MS[1], { minMs: LAG_MS[0], signed: true }).r
      len += i - from
    }
    from = i + 1
  }
  return len ? sum / len : NaN
}

//   block    { t0, t1, cues, pacer }
//   onsets   detected in-breath starts (ms)
//   breaths  [{ on, size }] for the size check, optional
//   bad      1 where the camera could not tell, at EVENT_HZ from t0, optional
//   gaps     the same as [[from, to]] ms, for the live detector
//   → { asked, judged, found, extra, extraOut, missed: [{ t }], leftOut: [ms], extras: [ms], cues: [{ t, judged, found }],
//       lagMs, scatterMs, intervalPct, sizeR, chance }     found and missed are of those judged
export function scorePaced(block, onsets, { breaths = [], bad = null, gaps = null } = {}) {
  const cues = block.cues, mine = onsets.filter(t => t >= block.t0 - 500 && t <= block.t1)
  const isOut = (c) => {
    const from = c.t + JUDGE_MS[0], to = c.t + (gaps ? Math.max(JUDGE_MS[1], lengthOf(c) + AFTER_MS) : JUDGE_MS[1])
    if (gaps?.some(([a, b]) => b >= from && a <= to)) return true
    if (!bad) return false
    const a = Math.max(0, Math.round((from - block.t0) * EVENT_HZ / 1000)), b = Math.min(bad.length, Math.round((to - block.t0) * EVENT_HZ / 1000))
    for (let i = a; i < b; i++) if (bad[i]) return true
    return false
  }
  const judged = cues.map(c => !isOut(c))
  const { lagMs } = matchCues(judged.some(Boolean) ? cues.filter((_, i) => judged[i]) : cues, mine)
  const all = match(cues, mine, lagMs), pairs = all.filter(p => judged[p.i])
  const gotCue = new Set(pairs.map(p => p.i)), gotOn = new Set(all.map(p => p.j))
  // The first and last breath of a step can run over its edges, so a detection
  // there with no cue of its own is not called false.
  const last = cues[cues.length - 1], lastEnd = last ? last.t + lengthOf(last) : block.t1
  const unasked = mine.filter((t, j) => !gotOn.has(j) && t > block.t0 + 500 && t < Math.min(block.t1, lastEnd) - 1000)
  const near = (t) => { let i = 0; while (i + 1 < cues.length && cues[i + 1].t - 500 <= t) i++; return judged[i] }
  const extras = unasked.filter(near)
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
    asked: cues.length, judged: judged.filter(Boolean).length, found: pairs.length, extra: extras.length, extraOut: unasked.length - extras.length, extras,
    missed: cues.filter((_, i) => judged[i] && !gotCue.has(i)).map(c => ({ t: c.t })),
    leftOut: cues.filter((_, i) => !judged[i]).map(c => c.t),
    cues: cues.map((c, i) => ({ t: c.t, judged: judged[i], found: gotCue.has(i) })),
    lagMs, scatterMs: pairs.length > 2 ? Math.sqrt(pairs.reduce((s, p) => s + (p.d - m) ** 2, 0) / (pairs.length - 1)) : NaN,
    intervalPct: intervals.length >= 3 ? median(intervals) : NaN,
    sizeR: varied && sizes.length >= 8 ? rankCorrelation(sizes.map(x => x[0]), sizes.map(x => x[1])) : NaN,
    chance: chanceLevel(cues, mine, block.t0, block.t1, isOut),
  }
}

// What each asked-for movement did: how long until the camera could tell again for
// 5 s (0 = it never lost track, null = not before the next one), and the paced
// breaths from there to the next. → [{ text, backS, asked, judged, found }]
function afterMoves(block, cues, bad) {
  return (block.asks ?? []).map((a, k) => {
    const end = block.asks[k + 1]?.t ?? block.t1, at = (ms) => Math.round((ms - block.t0) * EVENT_HZ / 1000)
    let i = at(a.t), backS = null
    const last = Math.min(bad?.length ?? 0, at(end)), soon = at(a.t + 6000)
    while (i < Math.min(last, soon) && !bad[i]) i++
    if (i >= Math.min(last, soon)) backS = 0
    else for (let clear = 0; i < last; i++) {
      clear = bad[i] ? 0 : clear + 1
      if (clear >= 5 * EVENT_HZ) { backS = Math.round(10 * ((i - clear + 1) * 1000 / EVENT_HZ + block.t0 - a.t) / 1000) / 10; break }
    }
    const mine = cues.filter(c => c.t >= a.t && c.t < end)
    return { text: a.text, backS, asked: mine.length, judged: mine.filter(c => c.judged).length, found: mine.filter(c => c.found).length }
  })
}

// Every step of a session that has a pacer or should show no breaths.
//   score  from scoreSession; live: finished breaths from the live detector, and
//   current: the one still going at the end, counted once it has turned; gaps: when
//   the live detector could not tell
//   → { rows, checks: [{ id, label, value, target, pass }] }
const usableS = (bad, t0, a, z) => {
  const i = Math.round((a - t0) * EVENT_HZ / 1000), j = Math.round((z - t0) * EVENT_HZ / 1000)
  let out = 0
  if (bad) for (let q = i; q < Math.min(j, bad.length); q++) out += bad[q]
  return (j - i - out) / EVENT_HZ
}

export function scorePacerSession({ blocks, score, live = [], current = null, gaps = [] }) {
  const rows = score.blocks.map((r, k) => {
    const b = blocks[k], bad = r.camBad ?? null, row = { id: b.id, kind: b.kind }
    row.usable = bad?.length ? 1 - bad.reduce((s, v) => s + v, 0) / bad.length : 1
    const liveOn = [...live, ...(current?.peak != null ? [current] : [])].map(x => x.on)
    if (b.cues && b.kind !== 'empty') {
      Object.assign(row, scorePaced(b, score.camera.onsets, { breaths: score.camera.breaths, bad }))
      const l = scorePaced(b, liveOn, { gaps })
      row.live = { judged: l.judged, found: l.found, extra: l.extra }
      if (b.asks?.length) row.moves = afterMoves(b, row.cues, bad)
      const p = toGrid(b.pacer.t, b.pacer.v, b.t0, b.t1), c = toGrid(r.trace.t, r.trace.cam, b.t0, b.t1)
      row.followR = followed(p.y, c.y, bad)
    }
    if (b.kind === 'hold') { row.falseBreaths = r.holdBreathsCam; row.stillS = b.holds.reduce((s, [a, z]) => s + usableS(bad, b.t0, a, z), 0) }
    if (b.kind === 'empty') { row.falseBreaths = r.camCount; row.stillS = usableS(bad, b.t0, b.t0, b.t1) }
    return row
  })
  const paced = rows.filter(r => r.kind === 'paced' && r.asked), sham = rows.filter(r => r.kind === 'sham' && r.asked), quiet = rows.filter(r => r.falseBreaths != null)
  const sum = (list, f) => list.reduce((s, r) => s + f(r), 0), pct = (a, b) => (b ? a / b : NaN)
  const out = []
  if (paced.length) {
    const asked = sum(paced, r => r.asked), judged = sum(paced, r => r.judged), found = sum(paced, r => r.found), extra = sum(paced, r => r.extra)
    const secs = blocks.filter(b => b.kind === 'paced' && b.cues).map(b => b.t1 - b.t0), usable = paced.reduce((s, r, i) => s + r.usable * secs[i], 0) / secs.reduce((s, v) => s + v, 0)
    out.push({ id: 'found', label: 'Paced breaths found, where the camera could tell', value: `${found} of ${judged}${judged < asked ? `, ${asked - judged} more not judged` : ''}`, target: 'at least 95%', pass: pct(found, judged) >= 0.95 })
    out.push({ id: 'usable', label: 'Time the camera could tell', value: `${Math.round(100 * usable)}% of the paced steps`, target: `at least ${100 * USABLE_MIN}%`, pass: usable >= USABLE_MIN })
    out.push({ id: 'extra', label: 'Breaths found that were not paced', value: String(extra), target: 'at most 5%', pass: pct(extra, found + extra) <= 0.05 })
    const lf = sum(paced, r => r.live.found), le = sum(paced, r => r.live.extra), lj = sum(paced, r => r.live.judged)
    out.push({ id: 'live', label: 'The same, as it happened', value: `${lf} of ${lj}, ${le} extra`, target: 'at least 95%, at most 5% extra', pass: pct(lf, lj) >= 0.95 && pct(le, lf + le) <= 0.05 })
    out.push({ id: 'up', label: 'In-breath reads as up', value: paced.every(r => r.followR >= 0.7) ? 'every step' : 'not every step', target: 'every step', pass: paced.every(r => r.followR >= 0.7) })
    const ch = paced.find(r => r.id === 'changing')
    if (ch) {
      out.push({ id: 'interval', label: 'Breath length, off by', value: Number.isFinite(ch.intervalPct) ? `${ch.intervalPct.toFixed(0)}% (median)` : 'not enough breaths', target: 'at most 10%', pass: ch.intervalPct <= 10 })
      out.push({ id: 'chance', label: 'Score with the line moved in time', value: Number.isFinite(ch.chance.mean) ? `${Math.round(100 * ch.chance.mean)}%` : 'not enough breaths', target: 'well below the real score', pass: ch.found / ch.judged > ch.chance.high + 0.2 })
    }
  }
  for (const r of sham) out.push({ id: 'sham', label: 'Matches while you ignored the line', value: `${r.found} of ${r.judged}`, target: 'no better than chance', pass: r.found / r.judged <= Math.max(0.7, r.chance.high) })
  if (quiet.length) out.push({ id: 'still', label: 'Breaths during holds or an empty chair', value: `${sum(quiet, r => r.falseBreaths)} in ${Math.round(sum(quiet, r => r.stillS))} s`, target: 'none', pass: sum(quiet, r => r.falseBreaths) === 0 })
  return { rows, checks: out }
}
