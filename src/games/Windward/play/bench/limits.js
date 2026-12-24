// The table a drawn kite stays inside (CREATIVITY_DESIGN.md). A proposal: Norm has not
// ruled on it. Every number is inside the engine's own limits, and bench.test.mjs walks
// every kite the editor can make to show it. Times are whole milliseconds. Pure.

export const BENCH = Object.freeze({
  step: 500,
  breath: Object.freeze({ min: 2000, max: 6000 }),     // in, out
  still: Object.freeze({ min: 500, max: 3000 }),       // pause, rest
  stillSum: 5000,                                      // pause and rest together
  whole: Object.freeze({ min: 6500, max: 12000 }),      // 12 s is the longest built-in plan
  ratio: 2,                                            // neither breath more than twice the other
  nameMax: 24,
})
export const PARTS = ['rest', 'in', 'pause', 'out']
const kind = (part) => (part === 'in' || part === 'out' ? BENCH.breath : BENCH.still)
export const rangeOf = (part) => kind(part)
export const wholeOf = (k) => k.rest + k.in + k.pause + k.out

// Why a kite is outside the table: a list of names, empty when it is inside.
export function outside(k) {
  const out = []
  for (const p of PARTS) {
    const r = kind(p)
    if (!Number.isInteger(k[p]) || k[p] % BENCH.step) out.push(`${p}Step`)
    if (k[p] < r.min) out.push(`${p}Short`)
    if (k[p] > r.max) out.push(`${p}Long`)
  }
  if (k.pause + k.rest > BENCH.stillSum) out.push('stillSum')
  if (wholeOf(k) < BENCH.whole.min) out.push('wholeShort')
  if (wholeOf(k) > BENCH.whole.max) out.push('wholeLong')
  if (k.in > BENCH.ratio * k.out || k.out > BENCH.ratio * k.in) out.push('ratio')
  return out
}
export const allowed = (k) => outside(k).length === 0

// Move one spar toward `want`. It stops at the last place the table allows, so a handle
// cannot be dragged past its end and nothing is refused afterwards.
export function move(kite, part, want) {
  const r = kind(part)
  const goal = Math.max(r.min, Math.min(r.max, Math.round(want / BENCH.step) * BENCH.step))
  const dir = Math.sign(goal - kite[part])
  let at = kite
  for (let v = kite[part] + dir * BENCH.step; dir && (goal - v) * dir >= 0; v += dir * BENCH.step) {
    const next = { ...kite, [part]: v }
    if (!allowed(next)) break
    at = next
  }
  return at
}
// How far a spar can go from here with the others as they are: [least, most].
export function roomFor(kite, part) {
  return [move(kite, part, kind(part).min)[part], move(kite, part, kind(part).max)[part]]
}

// Every kite the editor can make.
export function* everyKite() {
  const { step, breath, still } = BENCH
  for (let i = breath.min; i <= breath.max; i += step) for (let o = breath.min; o <= breath.max; o += step) {
    for (let p = still.min; p <= still.max; p += step) for (let r = still.min; r <= still.max; r += step) {
      const k = { rest: r, in: i, pause: p, out: o }
      if (allowed(k)) yield k
    }
  }
}

// Any breath brought inside the table: snapped to steps, then the nearest allowed kite.
// Used to start the sheet from the player's own kite.
export function nearest(kite) {
  const snap = (p) => { const r = kind(p); return Math.max(r.min, Math.min(r.max, Math.round((kite[p] ?? 0) / BENCH.step) * BENCH.step)) }
  const want = Object.fromEntries(PARTS.map((p) => [p, snap(p)]))
  if (allowed(want)) return want
  let best = null, far = Infinity
  for (const k of everyKite()) {
    const d = PARTS.reduce((s, p) => s + Math.abs(k[p] - want[p]), 0)
    if (d < far) { far = d; best = k }
  }
  return best
}

// A name as it is kept: lower case, one line, no more than 24 characters.
export const tidyName = (text) => String(text ?? '').toLowerCase().replace(/\s+/g, ' ').trimStart().slice(0, BENCH.nameMax)

export const START = Object.freeze({ rest: 500, in: 4000, pause: 500, out: 4000 })
