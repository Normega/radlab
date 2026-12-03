// ── BCAT threshold: the Part B plan (rating blocks) ────────────────────────
//
// Pure and node-testable (partB.test.mjs). Part B (Norm, 2026-11-29; config.js PART_B_DEFAULTS) follows the
// adaptive trials: blocks of rating trials, each with the detection question and one rating, the rating before
// the detection question in some blocks and after it in the others. This file decides, from the run's seed, the
// settings and the starting order, everything about Part B that does not depend on the answers: how many trials of
// each type each block holds, the order within each block, and each block's rating order. The engine decides only
// the size of each threshold-level trial, when that trial comes (session.js asks it then: 'part_b_trial').
//
// Rating order. 'counterbalanced': blocks follow A B B A, A B B A, ... (so A B B A for 4 blocks, A B B A A B for 6),
// A being the starting order: in a study the assignment slot bcat_rating_order (options.js), in a preview or a
// simulated run drawn from the seed (startOrderFromSeed). 'rating_first' / 'detection_first': every block.
//
// Spreading the trials over blocks. The brief asks that each block hold an equal share of each trial type and that
// each rating order receive the same number of speeding and slowing trials of each type. Neither default divides
// evenly: the 48-trial default (Norm, 2026-11-29) has 9 per direction over 6 blocks (1.5 a block) and 9 per direction
// cannot be split evenly over two orders; the 32-trial version has 6 over 4 blocks (1.5 a block). The rule:
//   1. each type and direction (threshold speeding, threshold slowing, large speeding, large slowing, no-change):
//      every block holds floor(n / n_blocks) of it, and the remaining n mod n_blocks go one per block to as many
//      blocks, so no two blocks differ by more than one trial of a type and direction;
//   2. each of those extra trials goes, in this order of preference, to (a) the rating order that has had fewer extras
//      of that type AND direction so far, so each order gets n / 2 of every type and direction, or floor and ceil of it
//      when n is odd; (b) the order with fewer trials of that TYPE so far (both directions), which mirrors the odd
//      split: the order that got 5 speeding threshold-level trials gets 4 slowing ones, so both orders get 9
//      threshold-level trials (and 9 large ones) in total; (c) the block with fewer trials of that type so far, so the
//      type shares come out the same in every block whenever the counts allow; (d) the order, then the block, with
//      fewer trials; (e) a seeded draw.
// Result for the 48-trial default: 6 blocks of 8, each with 3 threshold-level, 3 large and 2 no-change trials; each
// order 24 trials: 9 threshold-level (5 + 4 by direction, mirrored in the other order), 9 large (likewise), 6 no-change.
// For the 32-trial version: 4 blocks of 8 (3, 3, 2), each order exactly 3 + 3 of each type and 4 no-change.
// Within a block the directions of one type may then be 2 + 1 rather than equal; the order totals are what is balanced.
// Within a block the trials are shuffled with the plan's own seeded generator (partBSeed(seed), not the engine's,
// so Part A is the same session whatever Part B follows).
//
// Practice: two trials, ln practice_ratio, speeding then slowing; the first in block 1's order, the second in the
// other one (both in the one order when it is fixed). Never sent to the engine.

import { makeRng, clampMagnitude, signedLogRatio, changedPulseDuration, pulseSchedule, changeIndex, CELLS, NO_CHANGE } from './engine/adaptive.js'

export const RATING_ORDERS = Object.freeze(['rating_first', 'detection_first'])
export const PART_B_KINDS = Object.freeze(['threshold', 'large', 'no_change'])
const other = o => (o === 'rating_first' ? 'detection_first' : 'rating_first')

// 32-bit FNV-1a of a text: the Part B seeds are derived from the run's seed by name, so they never share a stream
// with the engine (whose generator is makeRng(seed)) or the simulated observer.
function fnv1a32(text) {
  let h = 0x811c9dc5
  for (const b of new TextEncoder().encode(text)) h = Math.imul(h ^ b, 0x01000193) >>> 0
  return h >>> 0
}
/** The Part B plan's seed for a run seed. */
export const partBSeed = seed => fnv1a32(`${seed}|bcat_threshold|part_b`)

/** Previews and simulated runs: the starting rating order drawn from the run's seed (a study uses the assignment). */
export function startOrderFromSeed(seed) {
  return fnv1a32(`${seed}|bcat_threshold|part_b_start`) % 2 === 0 ? 'rating_first' : 'detection_first'
}

/** Each block's rating order (1-based block i is out[i - 1]). */
export function blockOrders(nBlocks, ratingOrder, startOrder) {
  if (ratingOrder === 'rating_first' || ratingOrder === 'detection_first') return Array(nBlocks).fill(ratingOrder)
  if (ratingOrder !== 'counterbalanced') throw new Error(`blockOrders: unknown rating_order ${JSON.stringify(ratingOrder)}`)
  if (!RATING_ORDERS.includes(startOrder)) throw new Error(`blockOrders: a counterbalanced order needs a starting order (rating_first or detection_first), got ${JSON.stringify(startOrder)}`)
  if (nBlocks % 2 !== 0) throw new Error('blockOrders: a counterbalanced order needs an even number of blocks')
  return Array.from({ length: nBlocks }, (_, i) => (i % 4 === 0 || i % 4 === 3 ? startOrder : other(startOrder)))
}

/** The trial spec of a practice rating trial or a repeat rebuilt for show (what present() and the timeline need). */
function practiceSpec(cfg, i, cell, ratio) {
  const st = cfg.engine.stimulus
  const m = clampMagnitude(Math.log(ratio), st)[0]
  const lr = signedLogRatio(cell, m)
  return { trial_index: i, cell, placement: 'practice', is_change: true, cell_trial_index: i,
    requested_magnitude: m, magnitude: m, log_ratio: lr, clamped: false, reference_threshold: null, target_dprime: null,
    baseline_pulse_s: st.baseline_pulse_s, changed_pulse_s: changedPulseDuration(st.baseline_pulse_s, lr),
    pulse_durations_s: pulseSchedule(st, lr), n_lead_in_pulses: Number(st.n_lead_in_pulses),
    change_after_pulse: Number(st.change_after_pulse), change_index: changeIndex(st) }
}

/**
 * The whole Part B plan of a run.
 * @param {object} cfg        makeConfig({ partB: ... }) (cfg.part_b must be set)
 * @param {number} seed       the run's seed
 * @param {string|null} startOrder  'rating_first' | 'detection_first' (required for 'counterbalanced'; ignored otherwise)
 * @returns {{ seed: number, start_order: string|null, orders: string[], blocks: object[], items: object[], practice: object[], counts: object }}
 *   items[k] (k = 0 ..): { item: k + 1, block, pos (in its block, 1-based), kind, cell, order, magnitude (large: |ln ratio|) }
 *   blocks[b]: { block, order, first_item, n, counts: { threshold_speeding, threshold_slowing, large_speeding, large_slowing, no_change_no_change } }
 *   practice[i]: { spec, order }
 */
export function buildPartBPlan(cfg, seed, startOrder = null) {
  const pb = cfg.part_b
  if (!pb) throw new Error('buildPartBPlan: Part B is off in this config')
  const nb = pb.n_blocks
  const orders = blockOrders(nb, pb.rating_order, startOrder)
  const rng = makeRng(partBSeed(seed))
  // counts[`${kind}_${cell}`] per block; one "unit" is one trial of a type and direction
  const units = [['threshold', 'speeding', pb.n_threshold_per_direction], ['threshold', 'slowing', pb.n_threshold_per_direction],
    ['large', 'speeding', pb.n_large_per_direction], ['large', 'slowing', pb.n_large_per_direction], ['no_change', NO_CHANGE, pb.n_no_change]]
  const blocks = orders.map((order, i) => ({ block: i + 1, order, counts: Object.fromEntries(units.map(([k, c]) => [`${k}_${c}`, 0])), size: 0 }))
  const typeIn = (b, kind) => units.filter(([k]) => k === kind).reduce((a, [k, c]) => a + b.counts[`${k}_${c}`], 0)
  const ofOrder = o => blocks.filter(b => b.order === o)
  const cmp = (x, y) => { for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0 }
  for (const [kind, cell, n] of units) {
    const key = `${kind}_${cell}`, base = Math.floor(n / nb), r = n % nb
    for (const b of blocks) { b.counts[key] = base; b.size += base }
    const extras = { rating_first: 0, detection_first: 0 }, given = new Set()
    for (let e = 0; e < r; e++) {
      const cands = blocks.filter(b => !given.has(b.block))
      const k = b => [extras[b.order], ofOrder(b.order).reduce((a, x) => a + typeIn(x, kind), 0), typeIn(b, kind),
        ofOrder(b.order).reduce((a, x) => a + x.size, 0), b.size]
      const bestKey = cands.map(k).reduce((a, x) => (cmp(x, a) < 0 ? x : a))
      const best = cands.filter(b => cmp(k(b), bestKey) === 0)
      const pick = best[best.length === 1 ? 0 : rng.integer(best.length)]
      pick.counts[key] += 1
      pick.size += 1
      extras[pick.order] += 1
      given.add(pick.block)
    }
  }
  const largeMag = Math.log(pb.large_ratio)
  const items = []
  for (const b of blocks) {
    const list = []
    for (const cell of CELLS) {
      for (let i = 0; i < b.counts[`threshold_${cell}`]; i++) list.push({ kind: 'threshold', cell })
      for (let i = 0; i < b.counts[`large_${cell}`]; i++) list.push({ kind: 'large', cell, magnitude: largeMag })
    }
    for (let i = 0; i < b.counts[`no_change_${NO_CHANGE}`]; i++) list.push({ kind: 'no_change', cell: NO_CHANGE })
    rng.shuffle(list)
    b.first_item = items.length + 1
    b.n = list.length
    list.forEach((it, i) => items.push({ item: items.length + 1, block: b.block, pos: i + 1, order: b.order, ...it }))
    delete b.size
  }
  const practice = !(pb.practice && cfg.practice.enabled) ? [] : [
    { spec: practiceSpec(cfg, 1, 'speeding', pb.practice_ratio), order: orders[0] },
    { spec: practiceSpec(cfg, 2, 'slowing', pb.practice_ratio), order: pb.rating_order === 'counterbalanced' ? other(orders[0]) : orders[0] },
  ]
  const count = f => items.filter(f).length
  const counts = { total: items.length, by_order: {} }
  for (const o of RATING_ORDERS) {
    const mine = items.filter(t => t.order === o)
    counts.by_order[o] = { n: mine.length, blocks: blocks.filter(b => b.order === o).length }
    for (const k of PART_B_KINDS) for (const c of k === 'no_change' ? [NO_CHANGE] : CELLS) counts.by_order[o][`${k}_${c}`] = mine.filter(t => t.kind === k && t.cell === c).length
  }
  for (const k of PART_B_KINDS) counts[k] = count(t => t.kind === k)
  return { seed, start_order: pb.rating_order === 'counterbalanced' ? startOrder : null, orders, blocks, items, practice, counts }
}

/** What the engine is asked for, for a plan item ({type:'part_b_trial', item}). */
export const engineItem = it => (it.kind === 'large' ? { kind: 'large', cell: it.cell, magnitude: it.magnitude } : it.kind === 'threshold' ? { kind: 'threshold', cell: it.cell } : { kind: 'no_change' })

/** The Part B facts a trial spec carries through the session (records.js writes them; a repeat keeps them). */
export const partBTag = it => ({ item: it.item, block: it.block, pos: it.pos, kind: it.kind, order: it.order })
