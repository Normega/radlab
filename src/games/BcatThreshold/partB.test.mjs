// Part B's settings and plan (Stage R): the config block, block and order balance, the starting order, the 48-trial
// version by numbers only.
// Run: node --test src/games/BcatThreshold/partB.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeConfig, configHash, PART_B_DEFAULTS } from './config.js'
import { buildPartBPlan, blockOrders, startOrderFromSeed, partBSeed, engineItem, RATING_ORDERS } from './partB.js'
import { partBStartOrder, ratingOrderFromAssignments, previewOptions, RATING_ORDER_SLOT } from './options.js'
import { buildTrialPlan } from './trialPlan.js'

const B32 = { n_blocks: 4, n_no_change: 8, n_threshold_per_direction: 6, n_large_per_direction: 6 }
const SEEDS = Array.from({ length: 200 }, (_, i) => 1000 + i * 7919)

// ── settings ──
test('Part B is off by default: no part_b key, Stage C config hashes', () => {
  for (const o of [{}, { mode: 'lab' }, { demo: true }, { partB: false }, { partB: null }]) assert.equal('part_b' in makeConfig(o), false)
  assert.equal(configHash(makeConfig().engine), 'fnv1a64:64c7ed04da72a6ae')
  assert.equal(configHash(makeConfig({ mode: 'lab' }).engine), 'fnv1a64:a1d7baf4861119a6')
  assert.equal(configHash(makeConfig({ demo: true }).engine), 'fnv1a64:41ad86136cf681ad')
  assert.deepStrictEqual(makeConfig({ partB: false }), makeConfig())
})

test('Part B on: the defaults (Norm, 2026-11-29: A 16 per direction, B the 48-trial version), and the three engine settings it changes', () => {
  const cfg = makeConfig({ partB: true })
  const pb = cfg.part_b
  assert.deepStrictEqual([pb.n_blocks, pb.n_no_change, pb.n_threshold_per_direction, pb.n_large_per_direction, pb.target_dprime, pb.large_ratio, pb.rating_order],
    [6, 12, 9, 9, 1.5, 1.5, 'counterbalanced'])
  assert.deepStrictEqual([pb.rating.question, pb.rating.label_low, pb.rating.label_high, pb.rating.scale, pb.rating.line_max, pb.rating.n_points],
    ['How awake do you feel right now?', 'Not at all awake', 'Extremely awake', 'line', 100, 6])
  assert.equal(cfg.engine.placement.reserved_every, null, 'reserved d\' 0.5 / 3 trials off in Part A')
  assert.equal(cfg.engine.placement.sub_target_dprime, 1.5, 'the fixed-d\' rule targets part_b.target_dprime')
  assert.equal(cfg.engine.stopping.change_trials_per_cell, 16)
  assert.equal(pb.part_a_change_trials_per_direction, 16)
  assert.equal(configHash(cfg.engine), 'fnv1a64:a1f487d3f7a90dc9', 'the simulated A(16) engine config (12_two_part_sim)')
  // the other engine settings are Stage C's
  const off = makeConfig().engine
  assert.deepStrictEqual({ ...cfg.engine, placement: off.placement, stopping: off.stopping }, off)
  assert.equal(configHash(makeConfig({ partB: true, changeTrialsPerDirection: 20 }).engine), 'fnv1a64:e6d0709afd44037e')
  assert.equal(configHash(makeConfig({ partB: true, changeTrialsPerDirection: 24 }).engine), 'fnv1a64:6675cf9b9a1b4c02')
  assert.equal(makeConfig({ partB: true, changeTrialsPerDirection: 24 }).part_b.part_a_change_trials_per_direction, 24, 'the snapshot says what ran')
  assert.equal(makeConfig({ partB: true, demo: true }).engine.stopping.change_trials_per_cell, 3, 'the demo keeps its 3')
  // Part B's own settings (counts, rating) are outside the engine: the 32-trial version has the same engine hash
  assert.equal(configHash(makeConfig({ partB: B32 }).engine), configHash(cfg.engine))
  assert.equal(configHash(makeConfig({ partB: { rating: { scale: 'points' } } }).engine), configHash(cfg.engine))
})

test('Part B settings are validated', () => {
  assert.throws(() => makeConfig({ partB: { n_blokcs: 4 } }), /unknown setting/)
  assert.throws(() => makeConfig({ partB: { rating: { colour: 'pink' } } }), /unknown setting/)
  assert.throws(() => makeConfig({ partB: { n_blocks: 3 } }), /even number of blocks/)
  assert.doesNotThrow(() => makeConfig({ partB: B32 }))
  assert.doesNotThrow(() => makeConfig({ partB: { n_blocks: 3, rating_order: 'rating_first' } }))
  assert.throws(() => makeConfig({ partB: { rating_order: 'sometimes' } }), /rating_order/)
  assert.throws(() => makeConfig({ partB: { large_ratio: 2.5 } }), /large_ratio/)
  assert.throws(() => makeConfig({ partB: { target_dprime: 3 } }), /target_dprime/)
  assert.throws(() => makeConfig({ partB: { n_no_change: -1 } }), /n_no_change/)
  assert.throws(() => makeConfig({ partB: { rating: { scale: 'stars' } } }), /scale/)
  assert.throws(() => makeConfig({ partB: { rating: { n_points: 1 } } }), /n_points/)
  assert.throws(() => makeConfig({ partB: { rating: { question: ' ' } } }), /question/)
  assert.throws(() => makeConfig({ partB: 'yes' }), /partB must be/)
})

// ── orders ──
test('block orders: ABBA or BAAB from the starting order; 6 blocks ABBAAB; a fixed order in every block', () => {
  assert.deepStrictEqual(blockOrders(4, 'counterbalanced', 'rating_first'), ['rating_first', 'detection_first', 'detection_first', 'rating_first'])
  assert.deepStrictEqual(blockOrders(4, 'counterbalanced', 'detection_first'), ['detection_first', 'rating_first', 'rating_first', 'detection_first'])
  assert.deepStrictEqual(blockOrders(6, 'counterbalanced', 'rating_first'),
    ['rating_first', 'detection_first', 'detection_first', 'rating_first', 'rating_first', 'detection_first'])
  assert.deepStrictEqual(blockOrders(3, 'detection_first', null), ['detection_first', 'detection_first', 'detection_first'])
  assert.throws(() => blockOrders(4, 'counterbalanced', null), /starting order/)
  assert.throws(() => blockOrders(5, 'counterbalanced', 'rating_first'), /even/)
})

test('the starting order drawn from the seed (previews, simulated runs) takes both values about equally', () => {
  const n = SEEDS.filter(s => startOrderFromSeed(s) === 'rating_first').length
  assert.ok(n > 70 && n < 130, `rating_first for ${n} of 200 seeds`)
  assert.equal(startOrderFromSeed(5), startOrderFromSeed(5))
  assert.notEqual(partBSeed(5), 5)
})

// ── balance ──
function checkBalance(cfg, plan) {
  const pb = cfg.part_b, nb = pb.n_blocks
  assert.equal(plan.blocks.length, nb)
  assert.equal(plan.items.length, pb.n_no_change + 2 * (pb.n_threshold_per_direction + pb.n_large_per_direction))
  assert.deepStrictEqual(plan.items.map(t => t.item), plan.items.map((_, i) => i + 1))
  for (const b of plan.blocks) {
    const mine = plan.items.filter(t => t.block === b.block)
    assert.equal(mine.length, b.n)
    assert.ok(mine.every(t => t.order === b.order), 'every trial of a block has the block\'s order')
    assert.deepStrictEqual(mine.map(t => t.pos), mine.map((_, i) => i + 1))
  }
  // each type and direction: blocks differ by at most one ("an equal share", as near as the counts allow)
  for (const [kind, cells, n] of [['threshold', ['speeding', 'slowing'], pb.n_threshold_per_direction], ['large', ['speeding', 'slowing'], pb.n_large_per_direction], ['no_change', ['no_change'], pb.n_no_change]]) {
    for (const cell of cells) {
      const per = plan.blocks.map(b => plan.items.filter(t => t.block === b.block && t.kind === kind && t.cell === cell).length)
      assert.equal(per.reduce((a, x) => a + x, 0), n)
      assert.ok(Math.max(...per) - Math.min(...per) <= 1, `${kind}/${cell} per block ${per}`)
    }
  }
  // each rating order: the same number of trials of each type as the other order; each type and direction split as
  // evenly as it can be (n / 2, or floor and ceil when n is odd), the odd splits mirrored between the orders
  const by = plan.counts.by_order
  const [o1, o2] = RATING_ORDERS
  for (const kind of ['threshold', 'large']) {
    assert.equal(by[o1][`${kind}_speeding`] + by[o1][`${kind}_slowing`], by[o2][`${kind}_speeding`] + by[o2][`${kind}_slowing`], `${kind}: the same total in both orders`)
    for (const cell of ['speeding', 'slowing']) {
      assert.ok(Math.abs(by[o1][`${kind}_${cell}`] - by[o2][`${kind}_${cell}`]) <= 1, `${kind}/${cell} split over the orders`)
      assert.equal(by[o1][`${kind}_${cell}`] + by[o2][`${kind}_${cell}`], kind === 'threshold' ? pb.n_threshold_per_direction : pb.n_large_per_direction)
    }
    assert.equal(by[o1][`${kind}_speeding`], by[o2][`${kind}_slowing`], `${kind}: the odd split mirrored`)
  }
  assert.ok(Math.abs(by[o1].no_change_no_change - by[o2].no_change_no_change) <= 1)
  // each block: the same count of each type whenever the counts allow
  const typeCounts = plan.blocks.map(b => ['threshold', 'large', 'no_change'].map(k => plan.items.filter(t => t.block === b.block && t.kind === k).length).join('/'))
  const sizes = plan.blocks.map(b => b.n)
  return { by, sizes, typeCounts }
}

test('the 32-trial version by changing the numbers only (4 blocks): every block 3/3/2, each order exactly 3 + 3 per type and 4 no-change', () => {
  const cfg = makeConfig({ partB: B32 })
  for (const seed of SEEDS) {
    for (const start of RATING_ORDERS) {
      const plan = buildPartBPlan(cfg, seed, start)
      const { by, sizes, typeCounts } = checkBalance(cfg, plan)
      assert.deepStrictEqual(sizes, [8, 8, 8, 8])
      assert.deepStrictEqual(typeCounts, Array(4).fill('3/3/2'))
      for (const o of RATING_ORDERS) {
        assert.deepStrictEqual([by[o].n, by[o].blocks, by[o].threshold_speeding, by[o].large_speeding, by[o].no_change_no_change], [16, 2, 3, 3, 4])
      }
      assert.equal(plan.orders[0], start)
    }
  }
})

test('the default (48 trials, 6 blocks): every block 3/3/2; each order 9 threshold-level and 9 large trials, 5 + 4 by direction, mirrored', () => {
  const cfg = makeConfig({ partB: true })
  for (const seed of SEEDS) {
    for (const start of RATING_ORDERS) {
      const plan = buildPartBPlan(cfg, seed, start)
      const { by, sizes, typeCounts } = checkBalance(cfg, plan)
      assert.deepStrictEqual(sizes, [8, 8, 8, 8, 8, 8])
      assert.deepStrictEqual(typeCounts, Array(6).fill('3/3/2'))
      for (const o of RATING_ORDERS) {
        assert.deepStrictEqual([by[o].n, by[o].blocks, by[o].no_change_no_change], [24, 3, 6])
        assert.equal(by[o].threshold_speeding + by[o].threshold_slowing, 9)
        assert.equal(by[o].large_speeding + by[o].large_slowing, 9)
        assert.deepStrictEqual([by[o].threshold_speeding, by[o].threshold_slowing].sort(), [4, 5])
        assert.deepStrictEqual([by[o].large_speeding, by[o].large_slowing].sort(), [4, 5])
      }
      assert.equal(plan.orders[0], start)
    }
  }
})

test('the plan is fixed by the seed and the starting order: the same plan twice, another seed another order within blocks', () => {
  const cfg = makeConfig({ partB: true })
  assert.deepStrictEqual(buildPartBPlan(cfg, 42, 'rating_first'), buildPartBPlan(cfg, 42, 'rating_first'))
  const sig = p => p.items.map(t => `${t.kind}${t.cell[1]}`).join('')
  const sigs = new Set(SEEDS.slice(0, 30).map(s => sig(buildPartBPlan(cfg, s, 'rating_first'))))
  assert.ok(sigs.size > 25, 'the order within blocks is shuffled by the seed')
  // and it does not touch the engine's stream: Part A is the same session with or without the plan
  const a = buildTrialPlan(makeConfig({ partB: true }), 42)
  buildPartBPlan(cfg, 42, 'rating_first')
  assert.deepStrictEqual(buildTrialPlan(makeConfig({ partB: true }), 42), a)
})

test('items and practice: large trials at ln large_ratio; two practice trials, one in each order', () => {
  const cfg = makeConfig({ partB: true })
  const plan = buildPartBPlan(cfg, 9, 'detection_first')
  for (const t of plan.items.filter(x => x.kind === 'large')) assert.equal(t.magnitude, Math.log(1.5))
  assert.deepStrictEqual(engineItem(plan.items.find(x => x.kind === 'large')), { kind: 'large', cell: plan.items.find(x => x.kind === 'large').cell, magnitude: Math.log(1.5) })
  assert.deepStrictEqual(engineItem({ kind: 'no_change', cell: 'no_change' }), { kind: 'no_change' })
  assert.deepStrictEqual(plan.practice.map(p => [p.spec.cell, p.order, +p.spec.magnitude.toFixed(6)]),
    [['speeding', 'detection_first', +Math.log(1.5).toFixed(6)], ['slowing', 'rating_first', +Math.log(1.5).toFixed(6)]])
  assert.equal(buildPartBPlan(makeConfig({ partB: true, practice: false }), 9, 'rating_first').practice.length, 0, 'no practice when practice is off')
  const fixed = buildPartBPlan(makeConfig({ partB: { rating_order: 'rating_first' } }), 9, null)
  assert.deepStrictEqual(fixed.orders, Array(6).fill('rating_first'))
  assert.deepStrictEqual(fixed.practice.map(p => p.order), ['rating_first', 'rating_first'], 'a fixed order: both practice trials in it')
  assert.equal(fixed.start_order, null)
  assert.throws(() => buildPartBPlan(makeConfig(), 9, 'rating_first'), /off/)
})

// ── the starting order's source ──
test('the starting order: from the assignment in a study, fail closed without one; seed or URL in a preview', () => {
  const cfg = makeConfig({ partB: true })
  assert.equal(RATING_ORDER_SLOT, 'bcat_rating_order')
  assert.equal(ratingOrderFromAssignments({ bcat_rating_order: 'rating_first' }), 'rating_first')
  assert.equal(ratingOrderFromAssignments({ bcat_rating_order: 'ABBA' }), null)
  assert.deepStrictEqual(partBStartOrder({ cfg, studyMode: true, assignments: { bcat_arm: 'touch', bcat_rating_order: 'detection_first' }, seed: 1 }), { order: 'detection_first', source: 'assignment' })
  assert.deepStrictEqual(partBStartOrder({ cfg, studyMode: true, assignments: { bcat_arm: 'touch' }, seed: 1 }), { error: 'no_rating_order' })
  assert.deepStrictEqual(partBStartOrder({ cfg, studyMode: true, assignments: { bcat_rating_order: 'sideways' }, seed: 1 }), { error: 'no_rating_order' })
  assert.deepStrictEqual(partBStartOrder({ cfg, studyMode: true, simulated: true, assignments: {}, seed: 7 }), { order: startOrderFromSeed(7), source: 'seed' })
  assert.deepStrictEqual(partBStartOrder({ cfg, studyMode: false, seed: 7 }), { order: startOrderFromSeed(7), source: 'seed' })
  assert.deepStrictEqual(partBStartOrder({ cfg, studyMode: false, seed: 7, previewStart: 'rating_first' }), { order: 'rating_first', source: 'url' })
  assert.deepStrictEqual(partBStartOrder({ cfg: makeConfig({ partB: { rating_order: 'rating_first' } }), studyMode: true, seed: 7 }), { order: null, source: 'fixed' },
    'a fixed order needs no assignment')
  assert.deepStrictEqual(partBStartOrder({ cfg: makeConfig(), studyMode: true, seed: 7 }), { order: null, source: null }, 'Part B off: nothing asked')
})

test('preview URL: part_b=1 and its options; without them the preview options are Stage C\'s', () => {
  assert.equal('partB' in previewOptions('?arm=touch&demo=1'), false)
  assert.equal(previewOptions('?arm=touch&part_b=1').partB, true)
  assert.deepStrictEqual(previewOptions('?part_b=1&rating_scale=points&rating_order=detection_first').partB, { rating: { scale: 'points' }, rating_order: 'detection_first' })
  assert.equal(previewOptions('?part_b=1&start_order=rating_first').startOrder, 'rating_first')
  assert.equal('startOrder' in previewOptions('?part_b=1&start_order=BAAB'), false)
  assert.equal(PART_B_DEFAULTS.n_blocks, 6)
})
