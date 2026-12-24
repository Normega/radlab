// ── BCAT scanner pilot: the order of session 2 ──────────────────────────────
//
// Pure and node-testable. The same seed always gives the same plan, so a reloaded session is rebuilt from its seed.
// Sizes are not here: recalibration sizes come from the answers so far, and the runs' one size per direction is
// fixed when recalibration ends (pilotSession.js).

import { makeRng } from '../BcatThreshold/engine/adaptive.js'

const MAX_SAME = 3   // no more than this many trials of one kind of change in a row

const longestRun = items => {
  let best = 0, n = 0, prev = null
  for (const it of items) { n = it.cell === prev ? n + 1 : 1; prev = it.cell; if (n > best) best = n }
  return best
}

/** Shuffled until no long streak and no unmistakable change first (that would set the scale for the run). */
function order(rng, items) {
  for (let i = 0; i < 1000; i++) {
    const a = rng.shuffle(items.slice())
    if (longestRun(a) <= MAX_SAME && a[0].kind !== 'obvious') return a
  }
  return items
}

const times = (n, item) => Array.from({ length: n }, () => ({ ...item }))

/**
 * @param {object} pilot  cfg.pilot
 * @param {number} seed
 * @param {1|2|3} circlePosition  which of the three runs is watched rather than breathed along with
 * @returns {{ recal: object[], runs: Array<{ run: number, arm: string, items: object[] }>, n_main: number }}
 */
export function buildSession2Plan(pilot, seed, circlePosition) {
  const s2 = pilot.session2
  if (!Number.isInteger(circlePosition) || circlePosition < 1 || circlePosition > s2.n_runs) throw new Error(`buildSession2Plan: circlePosition ${circlePosition}`)
  const rng = makeRng(seed)
  const recal = order(rng, [
    ...times(s2.recal.change_per_direction, { kind: 'recal', cell: 'speeding' }),
    ...times(s2.recal.change_per_direction, { kind: 'recal', cell: 'slowing' }),
    ...times(s2.recal.no_change, { kind: 'no_change', cell: 'no_change' }),
  ]).map((it, i) => ({ ...it, item: i + 1 }))
  // the unmistakable changes alternate direction over the runs, from a random start
  let dir = rng.random() < 0.5 ? 'speeding' : 'slowing'
  let item = 0
  const runs = []
  for (let r = 1; r <= s2.n_runs; r++) {
    const obvious = []
    for (let i = 0; i < s2.per_run.obvious; i++) { obvious.push({ kind: 'obvious', cell: dir }); dir = dir === 'speeding' ? 'slowing' : 'speeding' }
    const items = order(rng, [
      ...times(s2.per_run.threshold_per_direction, { kind: 'threshold', cell: 'speeding' }),
      ...times(s2.per_run.threshold_per_direction, { kind: 'threshold', cell: 'slowing' }),
      ...times(s2.per_run.no_change, { kind: 'no_change', cell: 'no_change' }),
      ...obvious,
    ]).map(it => ({ ...it, run: r, item: ++item }))
    runs.push({ run: r, arm: r === circlePosition ? 'vision_hold' : 'breath', items })
  }
  return { recal, runs, n_main: item }
}
