// Whole simulated sessions with Part B (Stage R): Part B off is Stage C bit for bit; Part B on runs Part A, the page
// between the parts and the rating blocks; replay and resume rebuild the posterior through Part B exactly.
// Run: node --test src/games/BcatThreshold/partBSession.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { makeConfig, configHash, ENGINE_VERSION } from './config.js'
import { createEngineClient } from './engineClient.js'
import { makeTaskController } from './engine/taskController.js'
import { replay, savedTrial, ReplayMismatchError } from './engine/replay.js'
import { createSimulatedPresenter } from './simulate.js'
import { createTrialSequence } from './sequence.js'
import { createCompliance } from './compliance.js'
import { createMemoryStore } from './store.js'
import { makeRunRecord, makeResultRecord } from './records.js'
import { runSession } from './session.js'
import { buildTrialPlan } from './trialPlan.js'
import { buildPartBPlan } from './partB.js'
import { planResume, closingResult } from './resume.js'
import { toRow, TABLES } from './dbStore.js'
import { blockIntroPage } from './texts.js'

const B32 = { n_blocks: 4, n_no_change: 8, n_threshold_per_direction: 6, n_large_per_direction: 6 }

// ── Part B off: Stage C's rows, bit for bit ────────────────────────────────
// The digests were made by running exactly this procedure on the Stage C code (branch bcat-threshold-stage-c,
// 982a82eb) on 2026-11-29: a simulated session through runSession and the memory store, its snapshot (run, trials,
// result) as JSON with the wall-clock time stamps and the engine's measured procedure_ms (the only values that differ
// between two identical runs) blanked. Same seed, same ids.
const STAGE_C = {
  demo_vision: '0cc72be67674fd296f11cd4ff66ffaf089c04a9dee2bab203815d457d8451f50',
  demo_touch: 'a560808c59bde7b4a9cb43b020f0f6e72df430016719617262e7e5d6626791c9',
  demo_breath: '43695e8cdd5e228e6f1222db82862889ff11dad496c6baff5a42ff7a9eeb86f3',
  full_touch: 'c10dc1d18cff3bb45eb125b360584b46fdebf20ac02214ae01b033180c20caa4',
}
const blank = v => JSON.parse(JSON.stringify(v, (k, x) => (k === 'procedure_ms' ? undefined : typeof x === 'string' && /^\d{4}-\d\d-\d\dT/.test(x) ? 'T' : x)))
async function stageCDigest({ arm, seed, cfgOpts }) {
  const cfg = makeConfig(cfgOpts)
  const engine = createEngineClient({ worker: false })
  const store = createMemoryStore()
  const sequence = createTrialSequence()
  const present = createSimulatedPresenter({ cfg, arm, seed })
  const runId = `run-${arm}-${seed}`
  const plannedTrials = buildTrialPlan(cfg, seed).counts.total
  await store.saveRun(makeRunRecord({ id: runId, arm, cfg, seed, kind: 'simulated', plannedTrials, startedAt: 'T' }))
  const saveTrial = r => store.saveTrial(r)
  const compliance = createCompliance({ cfg, arm })
  const outcome = await runSession({ cfg, arm, seed, engine, present, sequence, saveTrial, runId, compliance, pages: { breakPage: async () => {} }, plannedTrials, clock: () => present.now() })
  const readout = (await engine.call({ type: 'readout' })).readout
  await store.saveResult(makeResultRecord({ runId, trials: store.snapshot(runId).trials, readout, status: outcome.status, session: outcome, completedAt: 'T' }))
  engine.terminate()
  return createHash('sha256').update(JSON.stringify(blank(store.snapshot(runId)))).digest('hex')
}

for (const arm of ['vision', 'touch', 'breath']) {
  test(`Part B off: a ${arm} demo session is Stage C's, bit for bit (rows, run and result)`, async () => {
    assert.equal(await stageCDigest({ arm, seed: 4242, cfgOpts: { demo: true } }), STAGE_C[`demo_${arm}`])
  })
}
test('Part B off: a full online touch session (30 per direction, reserved and catch trials) is Stage C\'s, bit for bit', async () => {
  assert.equal(await stageCDigest({ arm: 'touch', seed: 99, cfgOpts: {} }), STAGE_C.full_touch)
})

// ── Part B on ──────────────────────────────────────────────────────────────
async function run({ arm = 'touch', seed = 21, cfgOpts = {}, start = 'rating_first', present = null, presOpts = {}, restore = null, runId = 'run-a',
  cancelAfter = null, clockShift = null } = {}) {
  const cfg = makeConfig({ demo: true, partB: true, ...cfgOpts })
  const engine = createEngineClient({ worker: false })
  const calls = []
  const realCall = engine.call
  engine.call = msg => { calls.push(msg.type); return realCall(msg) }
  const store = createMemoryStore()
  const sequence = createTrialSequence(undefined, restore ? { pending: restore.pending, repeated: restore.repeated, withheld: restore.withheld } : null)
  const pres = present || createSimulatedPresenter({ cfg, arm, seed, ...presOpts })
  const plan = buildPartBPlan(cfg, seed, start)
  const plannedTrials = buildTrialPlan(cfg, seed).counts.total
  await store.saveRun(makeRunRecord({ id: runId, arm, cfg, seed, kind: 'simulated', plannedTrials, partB: { startOrder: plan.start_order, orderSource: 'seed', plannedTrials: plan.counts.total } }))
  const rows = []
  let cancelled = false
  const saveTrial = r => { rows.push(r); if (cancelAfter && cancelAfter(r)) cancelled = true; return store.saveTrial(r) }
  const pagesSeen = []
  const blockPages = []   // the block opener as the pool study's step shows it (texts.js blockIntroPage)
  let shift = 0
  const clock = () => pres.now() + shift
  const outcome = await runSession({ cfg, arm, seed, engine, present: pres, sequence, saveTrial, runId, compliance: createCompliance({ cfg, arm }), plannedTrials, clock,
    isCancelled: () => cancelled, restore,
    pages: {
      breakPage: async () => { pagesSeen.push('break') },
      partBIntro: async () => { pagesSeen.push('part_b'); if (clockShift) shift += clockShift.intro || 0 },
      blockIntro: async b => { pagesSeen.push(`block${b.block}:${b.order}`); blockPages.push(blockIntroPage(b, cfg.part_b, 'pool').paragraphs) },
    },
    partB: { plan } })
  const readout = outcome.cancelled ? null : outcome.status === 'completed' ? (await engine.call({ type: 'readout' })).readout : outcome.engineStarted ? (await engine.call({ type: 'abort' })).readout : null
  if (!outcome.cancelled) await store.saveResult(makeResultRecord({ runId, trials: rows, readout, status: outcome.status, session: outcome, partB: { startOrder: plan.start_order } }))
  engine.terminate()
  return { cfg, plan, outcome, rows, readout, calls, pagesSeen, blockPages, snap: store.snapshot(runId) }
}

const mainsB = rows => rows.filter(r => r.part === 'B' && r.phase === 'main')

for (const arm of ['vision', 'touch', 'breath', 'vision_hold']) {
  test(`${arm} demo: Part A, the midpoint break, the page between the parts, two practice rating trials, two blocks`, async () => {
    const { rows, outcome, readout, plan, pagesSeen, snap } = await run({ arm, seed: 30 })
    assert.equal(outcome.status, 'completed')
    assert.deepStrictEqual(pagesSeen, ['break', 'part_b', `block1:${plan.orders[0]}`, `block2:${plan.orders[1]}`])
    assert.ok(rows.every(r => r.part === 'A' || r.part === 'B'), 'every row of a Part B run says its part')
    const a = rows.filter(r => r.part === 'A'), b = rows.filter(r => r.part === 'B')
    assert.ok(a.every(r => r.rating_value === null && r.part_b_item === null), 'no Part B facts on Part A rows')
    assert.equal(rows.findIndex(r => r.part === 'B'), a.length, 'Part B after all of Part A')
    // Part A's readout: once, on the main row that ended Part A, and on the result
    const withA = rows.filter(r => r.part_a_readout)
    assert.equal(withA.length, 1)
    assert.equal(withA[0], a.filter(r => r.phase === 'main').at(-1))
    assert.equal(withA[0].part_a_readout.n_trials_total, a.filter(r => r.phase === 'main').length)
    assert.deepStrictEqual(snap.result.part_a_readout, withA[0].part_a_readout)
    // practice: two, one in each order, not sent to the engine, rated
    const pr = b.filter(r => r.phase === 'practice')
    assert.deepStrictEqual(pr.map(r => r.rating_order), [plan.orders[0], plan.orders[1]])
    assert.ok(pr.every(r => !r.sent_to_engine && r.rating_value !== null && r.part_b_item === null))
    assert.deepStrictEqual(pr[0].part_b_intro && Object.keys(pr[0].part_b_intro).sort(), ['duration_ms', 'ended_at', 'shown', 'started_at'])
    // the blocks: the plan's items in order, each in its block's order
    const m = mainsB(rows)
    assert.deepStrictEqual(m.map(r => [r.part_b_item, r.part_b_block, r.part_b_trial_type, r.rating_order]), plan.items.map(t => [t.item, t.block, t.kind, t.order]))
    assert.deepStrictEqual(m.filter(r => r.block_intro).map(r => r.block_intro.block), [1, 2], 'each block\'s line on its first row')
    for (const r of m) {
      assert.equal(typeof r.rating_value, 'number')
      assert.equal(r.detection_onset_ms, r.timing.question_onset_ms)
      assert.equal(r.detection_rt_ms, r.rt_ms)
      if (r.rating_order === 'rating_first') assert.ok(r.rating_onset_ms < r.detection_onset_ms)
      else assert.ok(r.detection_onset_ms < r.rating_onset_ms)
      assert.ok(r.sent_to_engine && r.engine_response === r.response, 'every detection answer goes to the engine')
      if (r.part_b_trial_type === 'threshold') assert.deepStrictEqual([r.placement, r.target_dprime], ['fixed_sub', 1.5])
      if (r.part_b_trial_type === 'large') assert.deepStrictEqual([r.placement, r.magnitude, r.target_dprime], ['fixed_supra', Math.log(1.5), null])
      if (r.part_b_trial_type === 'no_change') assert.equal(r.cell, 'no_change')
    }
    // the final readout counts Part B; trial numbers go on from Part A's
    assert.equal(readout.n_trials_total, rows.filter(r => r.phase === 'main').length)
    assert.deepStrictEqual(m.map(r => r.trial_index), m.map((_, i) => withA[0].trial_index + i + 1))
    const res = snap.result
    assert.deepStrictEqual([res.n_part_b_main, res.part_b_completed, res.part_b_start_order], [plan.items.length, true, 'rating_first'])
    assert.equal(res.part_b_intro.shown, true)
    // every record maps to the draft's columns with nothing left over in `extra`
    for (const [t, rec] of [[TABLES.runs, snap.run], [TABLES.results, res], ...rows.map(r => [TABLES.trials, r])]) {
      assert.deepStrictEqual(toRow(t, rec, { userId: 'u', studyId: 's', scheduleId: 'p' }).extraKeys, [], `${t}: no field outside the columns`)
    }
  })
}

test('the default design (A 16 per direction + B 48): counts, the posterior keeps learning through Part B', async () => {
  const { rows, readout, plan, snap, outcome } = await run({ arm: 'vision', seed: 5, cfgOpts: { demo: false } })
  assert.equal(outcome.status, 'completed')
  const a = snap.result.part_a_readout
  assert.equal(a.cells.speeding.n_change_trials, 16)
  assert.equal(a.cells.slowing.n_change_trials, 16)
  assert.equal(a.cells.speeding.n_fixed_sub + a.cells.speeding.n_fixed_supra, 0, 'no reserved trials in Part A')
  assert.equal(readout.cells.speeding.n_change_trials, 34, '16 + 9 threshold-level + 9 large')
  assert.equal(readout.cells.slowing.n_change_trials, 34)
  assert.deepStrictEqual([readout.cells.speeding.n_fixed_sub, readout.cells.speeding.n_fixed_supra], [9, 9])
  assert.equal(readout.false_alarms.n_no_change, a.false_alarms.n_no_change + 12)
  assert.notDeepStrictEqual(readout.cells.speeding.threshold, a.cells.speeding.threshold, 'Part B moved the estimate')
  const m = mainsB(rows)
  assert.equal(m.length, 48)
  assert.deepStrictEqual(m.map(r => r.part_b_item), plan.items.map(t => t.item))
  // each threshold-level size is the engine's fixed-d' rule on the posterior just before it (the row before's)
  for (const r of m.filter(x => x.part_b_trial_type === 'threshold')) assert.ok(r.requested_magnitude > 0 && r.reference_threshold > 0)
  const minutes = outcome.elapsedMs / 60000
  assert.ok(minutes > 20 && minutes < 45, `simulated task time ${minutes.toFixed(1)} min`)
})

test('the 32-trial version runs by changing the numbers only', async () => {
  const { rows, outcome, plan, pagesSeen } = await run({ arm: 'breath', seed: 8, cfgOpts: { partB: B32 } })
  assert.equal(outcome.status, 'completed')
  assert.equal(mainsB(rows).length, 32)
  assert.equal(pagesSeen.filter(p => p.startsWith('block')).length, 4)
  assert.deepStrictEqual(mainsB(rows).map(r => r.rating_order), plan.items.map(t => t.order))
})

test('an interrupted Part B trial: answer kept, engine told unanswered, not replaced, repeated with its rating at the end of its block', async () => {
  // the first Part B main trial is the (practice 3 + main A + practice B 2 + 1)-th shown; interrupt the 2nd Part B main trial
  const probe = await run({ seed: 12 })
  const target = probe.rows.indexOf(mainsB(probe.rows)[1]) + 1
  const { rows, plan, readout } = await run({ seed: 12, presOpts: { interruptOn: n => n === target } })
  const m = mainsB(rows)
  assert.equal(m.length, plan.items.length, 'the plan is fixed: an interrupted trial is not replaced')
  const hit = m[1]
  assert.deepStrictEqual([hit.interrupted, hit.engine_response, hit.repeat_queued], [true, null, true])
  assert.equal(typeof hit.response, 'string', 'the answer is kept')
  const rep = rows.filter(r => r.phase === 'repeat')
  assert.equal(rep.length, 1)
  assert.deepStrictEqual([rep[0].part, rep[0].repeat_of, rep[0].part_b_item, rep[0].rating_order, typeof rep[0].rating_value], ['B', hit.trial_index, hit.part_b_item, hit.rating_order, 'number'])
  const lastOfBlock = rows.indexOf(m.filter(r => r.part_b_block === hit.part_b_block).at(-1))
  assert.equal(rows.indexOf(rep[0]), lastOfBlock + 1, 'shown at the end of its block, before the next block')
  assert.equal(readout.n_missing_responses, 1)
})

test('the time limit stops Part B like Part A: no new trial, timed_out, Part A\'s readout kept', async () => {
  const { outcome, rows, snap } = await run({ seed: 14, cfgOpts: { maxTotalMs: 10 * 60 * 1000 }, clockShift: { intro: 60 * 60 * 1000 } })
  assert.equal(outcome.status, 'timed_out')
  assert.equal(mainsB(rows).length, 0, 'the page between the parts counts toward the limit')
  assert.ok(snap.result.part_a_readout)
  assert.equal(snap.result.part_b_completed, false)
  assert.equal(snap.result.readout.aborted, true)
})

// ── replay through Part B ──
test('replay through Part B: the saved rows rebuild the final posterior exactly; a wrong plan or order is refused', async () => {
  const { rows, readout, cfg, plan } = await run({ arm: 'touch', seed: 33, start: 'detection_first' })
  const trials = rows.filter(r => r.sent_to_engine).map(r => savedTrial(r, r.engine_response))
  assert.ok(trials.some(t => t.part_b) && trials.filter(t => t.part_b).every(t => t.part_b.order))
  const expect = { engine_version: ENGINE_VERSION, config_hash: configHash(cfg.engine) }
  const r = replay(trials, cfg.engine, 33, { expect, partB: { items: plan.items } })
  assert.equal(JSON.stringify(r.session.readout()), JSON.stringify(readout), 'the replayed readout is the live one, bit for bit')
  assert.equal(r.n_part_b_replayed, plan.items.length)
  // the worker's restore, the path a resume takes
  const h = makeTaskController(() => 0)
  const rr = h({ type: 'restore', cfg: cfg.engine, seed: 33, trials, expect, part_b: { items: plan.items } })
  assert.equal(rr.trial, null)
  assert.equal(rr.n_part_b_replayed, plan.items.length)
  assert.deepStrictEqual(rr.running, mainsB(rows).at(-1).posterior, 'the posterior after the last saved row')
  assert.equal(JSON.stringify(h({ type: 'readout' }).readout), JSON.stringify(readout))
  // refused: no plan, the other starting order's plan, a saved item out of order
  assert.throws(() => replay(trials, cfg.engine, 33, { expect }), ReplayMismatchError)
  assert.throws(() => replay(trials, cfg.engine, 33, { expect, partB: { items: buildPartBPlan(cfg, 33, 'rating_first').items } }), ReplayMismatchError)
  const swapped = trials.map(t => ({ ...t, part_b: t.part_b ? { ...t.part_b } : undefined }))
  const k = swapped.findIndex(t => t.part_b)
  swapped[k].part_b.item += 1
  assert.throws(() => h({ type: 'restore', cfg: cfg.engine, seed: 33, trials: swapped, expect, part_b: { items: plan.items } }), ReplayMismatchError)
  // a Part B trial before Part A has ended
  const early = trials.slice()
  early.splice(3, 0, trials[k])
  assert.throws(() => replay(early, cfg.engine, 33, { expect, partB: { items: plan.items } }), ReplayMismatchError)
})

// ── resume through Part B ──
// As resume.test.mjs: a participant whose answer depends only on the trial, so a run cut by a reload and its
// continuation answer every trial as an uninterrupted run does.
function participant(cfg, seed, { closeAtMainB = null, closeAtPracticeB = null, interruptMainB = null } = {}) {
  const sim = createSimulatedPresenter({ cfg, arm: 'touch', seed })
  let mainB = 0, practiceB = 0
  const present = async req => {
    const isB = !!req.rating
    if (isB && req.phase === 'main') { mainB += 1; if (closeAtMainB === mainB) return { cancelled: true } }
    if (isB && req.phase === 'practice') { practiceB += 1; if (closeAtPracticeB === practiceB) return { cancelled: true } }
    const out = await sim(req)
    if (out.no_trial) return out
    const s = out.pres.spec
    const response = !s.is_change ? 'same' : s.magnitude > 0.15 ? (s.cell === 'speeding' ? 'sped_up' : 'slowed') : 'same'
    const res = { ...out, answer: { ...out.answer, response } }
    if (isB && req.phase === 'main' && interruptMainB === mainB) return { ...res, interrupted: true, interruptionReasons: ['blur'], focusEvents: [{ type: 'blur', t: 3000 }] }
    return res
  }
  present.now = sim.now
  return present
}
function savedChain(cfg, seed, rows, start, { runId = 'run-a', partB = cfg.part_b } = {}) {
  const run = { ...makeRunRecord({ id: runId, arm: 'touch', cfg: { ...cfg, part_b: partB }, seed, kind: 'study', partB: { startOrder: start, orderSource: 'assignment' } }),
    resume_index: 0, resume_root_id: runId, received_at: '2026-11-29T10:00:00Z' }
  return { runs: [run], results: [], trialsByRun: { [runId]: rows } }
}
const engineSeq = rows => rows.filter(r => r.phase === 'main').map(r => [r.trial_index, r.cell, r.placement, +r.magnitude.toFixed(12), r.engine_response, r.part_b_item ?? null])

for (const k of [1, 4, 6]) {
  test(`a reload during Part B main trial ${k}: replay through Part B, the lost trial by the interruption rule, the same session as one where it was interrupted`, async () => {
    const seed = 70 + k, start = 'rating_first'
    const cfg = makeConfig({ demo: true, partB: true })
    // with no Part B main row saved, Part B starts again (page, practice) and nothing is lost: the reference is uninterrupted
    const ref = await run({ seed, start, present: participant(cfg, seed, { interruptMainB: k > 1 ? k : null }), runId: 'ref' })
    const a = await run({ seed, start, present: participant(cfg, seed, { closeAtMainB: k }) })
    assert.equal(a.outcome.cancelled, true)
    assert.equal(mainsB(a.rows).length, k - 1)
    const plan = planResume({ ...savedChain(cfg, seed, a.rows, start), cfg, arm: 'touch', nowMs: Date.now(), startOrder: start })
    assert.equal(plan.action, 'resume')
    assert.equal(plan.partB.started, k > 1)
    assert.equal(plan.partB.nItemsDone, k - 1)
    assert.ok(plan.partB.partAReadout, 'Part A\'s readout comes back from the saved rows')
    const b = await run({ seed, start, present: participant(cfg, seed), restore: plan, runId: 'run-b' })
    assert.equal(b.outcome.status, 'completed')
    const chain = [...a.rows, ...b.rows]
    if (k > 1) {
      assert.equal(b.rows.filter(r => r.part === 'B' && r.phase === 'practice').length, 0, 'practice is not redone once Part B has started')
      assert.equal(b.pagesSeen.includes('part_b'), false)
      const lost = b.rows.filter(r => r.lost_on_reload)
      assert.equal(lost.length, 1)
      assert.deepStrictEqual([lost[0].part, lost[0].part_b_item, lost[0].engine_response, lost[0].rating_value, lost[0].repeat_queued], ['B', k, null, null, true])
      assert.ok(lost[0].block_intro, 'the block\'s line is shown again first')
      assert.equal(b.rows.filter(r => r.phase === 'repeat' && r.part_b_item === k).length, 1)
    } else {
      assert.deepStrictEqual(b.pagesSeen.slice(0, 1), ['part_b'], 'no Part B trial saved yet: the page between the parts and the practice again')
      assert.equal(b.rows.filter(r => r.lost_on_reload).length, 0, 'no Part B main row was saved: item 1 is shown again, nothing is lost')
    }
    // the engine saw what it saw in the reference run, the lost trial being the interrupted one
    assert.deepStrictEqual(engineSeq(chain), engineSeq(ref.rows))
    assert.equal(JSON.stringify(b.readout), JSON.stringify(ref.readout), 'the final readout of the reference run, bit for bit')
    assert.deepStrictEqual(mainsB(chain).map(r => [r.part_b_item, r.part_b_block, r.rating_order]), ref.plan.items.map(t => [t.item, t.block, t.order]),
      'the block and order sequence comes back the same')
    const res = makeResultRecord({ runId: 'run-b', trials: chain, readout: b.readout, session: b.outcome, partB: { startOrder: start } })
    assert.deepStrictEqual(res.part_a_readout, ref.snap.result.part_a_readout)
    assert.equal(res.n_part_b_main, ref.plan.items.length)
  })
}

// Norm, 2026-12-03: the pool study's block opener numbers the block. After a reload mid-Part-B the opener of the block
// the participant was in comes back with that block's true number (the plan's), not "Block 1".
for (const k of [3, 5]) {
  test(`a reload during Part B main trial ${k}: the block opener shown again carries the true block number`, async () => {
    const seed = 80 + k, start = 'rating_first'
    const cfg = makeConfig({ demo: true, partB: true })
    const a = await run({ seed, start, present: participant(cfg, seed, { closeAtMainB: k }) })
    assert.equal(a.outcome.cancelled, true)
    const inBlock = a.plan.items[k - 1].block
    assert.equal(inBlock, k <= a.plan.blocks[0].n ? 1 : 2, 'the demo plan: the block of the lost item')
    const plan = planResume({ ...savedChain(cfg, seed, a.rows, start), cfg, arm: 'touch', nowMs: Date.now(), startOrder: start })
    const b = await run({ seed, start, present: participant(cfg, seed), restore: plan, runId: 'run-b' })
    assert.equal(b.outcome.status, 'completed')
    const n = cfg.part_b.n_blocks
    const expected = a.plan.blocks.filter(x => x.block >= inBlock)
    assert.deepStrictEqual(b.blockPages.map(p => p[0]), expected.map(x => `Block ${x.block} of ${n}`))
    assert.deepStrictEqual(b.pagesSeen, expected.map(x => `block${x.block}:${x.order}`))
    assert.equal(b.rows.find(r => r.block_intro).block_intro.block, inBlock, 'the recorded opener is the same block')
  })
}

test('a reload during Part B practice: nothing of Part B is kept but the intro facts; the page and the practice again; Part A untouched', async () => {
  const seed = 90, start = 'detection_first'
  const cfg = makeConfig({ demo: true, partB: true })
  const ref = await run({ seed, start, present: participant(cfg, seed), runId: 'ref' })
  const a = await run({ seed, start, present: participant(cfg, seed, { closeAtPracticeB: 2 }) })
  const plan = planResume({ ...savedChain(cfg, seed, a.rows, start), cfg, arm: 'touch', nowMs: Date.now(), startOrder: start })
  assert.equal(plan.partB.started, false)
  const b = await run({ seed, start, present: participant(cfg, seed), restore: plan, runId: 'run-b' })
  assert.equal(b.rows.filter(r => r.part === 'B' && r.phase === 'practice').length, 2)
  assert.equal(b.rows.filter(r => r.lost_on_reload).length, 0, 'Part A had ended: its next trial does not exist, nothing is lost')
  assert.deepStrictEqual(engineSeq([...a.rows, ...b.rows]), engineSeq(ref.rows))
  assert.equal(JSON.stringify(b.readout), JSON.stringify(ref.readout))
})

test('planResume refuses a run whose Part B settings or starting order differ', async () => {
  const seed = 95
  const cfg = makeConfig({ demo: true, partB: true })
  const a = await run({ seed, present: participant(cfg, seed, { closeAtMainB: 3 }) })
  const base = { cfg, arm: 'touch', nowMs: Date.now() }
  assert.equal(planResume({ ...savedChain(cfg, seed, a.rows, 'rating_first'), ...base, startOrder: 'rating_first' }).action, 'resume')
  const other = planResume({ ...savedChain(cfg, seed, a.rows, 'rating_first'), ...base, startOrder: 'detection_first' })
  assert.deepStrictEqual([other.action, other.reason], ['refuse', 'run_mismatch'])
  const changed = planResume({ ...savedChain(cfg, seed, a.rows, 'rating_first', { partB: { ...cfg.part_b, rating: { ...cfg.part_b.rating, question: 'How tired are you?' } } }), ...base, startOrder: 'rating_first' })
  assert.deepStrictEqual([changed.action, changed.reason], ['refuse', 'engine_changed'])
  const noB = planResume({ ...savedChain(cfg, seed, a.rows, 'rating_first'), ...base, cfg: makeConfig({ demo: true }), startOrder: null })
  assert.deepStrictEqual([noB.action, noB.reason], ['refuse', 'engine_changed'], 'Part B switched off since: the engine config differs too')
})

// Migration check 2026-11-29, point 1: a chain the step will not continue is closed with a result that carries
// Part A's saved readout once Part A has ended, whichever way it is closed (refused or timed out).
test('a refused resume after Part A ended puts the saved Part A readout on the result; before it ended, none', async () => {
  const seed = 96
  const cfg = makeConfig({ demo: true, partB: true })
  const a = await run({ seed, present: participant(cfg, seed, { closeAtMainB: 3 }) })
  const saved = a.rows.find(r => r.part_a_readout).part_a_readout
  const base = { cfg, arm: 'touch', nowMs: Date.now() }
  const mismatch = planResume({ ...savedChain(cfg, seed, a.rows, 'rating_first'), ...base, startOrder: 'detection_first' })
  const changed = planResume({ ...savedChain(cfg, seed, a.rows, 'rating_first', { partB: { ...cfg.part_b, n_no_change: 3 } }), ...base, startOrder: 'rating_first' })
  for (const [plan, reason] of [[mismatch, 'run_mismatch'], [changed, 'engine_changed']]) {
    assert.deepStrictEqual([plan.action, plan.reason], ['refuse', reason])
    const res = closingResult({ plan, cfg, status: 'engine_changed' })
    assert.equal(res.status, 'engine_changed')
    assert.equal(res.run_id, plan.tip.id)
    assert.deepStrictEqual(res.part_a_readout, saved, `${reason}: Part A's readout from the saved row`)
    assert.equal(res.part_b_start_order, 'rating_first')
    assert.equal(res.n_rows, a.rows.length)
    assert.equal(res.readout, null)
  }
  // the timed-out branch, through the same function, keeps doing what it did
  const stamped = a.rows.map(r => ({ ...r, wallclock_start: '2026-11-29T10:00:00Z' }))
  const late = planResume({ ...savedChain(cfg, seed, stamped, 'rating_first'), ...base, nowMs: Date.parse('2026-11-29T10:00:00Z') + 2 * cfg.session.max_total_ms, startOrder: 'rating_first' })
  assert.equal(late.action, 'timed_out')
  assert.deepStrictEqual(closingResult({ plan: late, cfg, status: 'timed_out', readout: null, engineMode: 'inline' }).part_a_readout, saved)
  // refused while still in Part A: there is no Part A readout yet
  let nA = 0
  const early = await run({ seed, present: participant(cfg, seed), cancelAfter: r => r.part === 'A' && r.phase === 'main' && ++nA >= 2 })
  assert.equal(early.rows.some(r => r.part_a_readout), false)
  const refusedEarly = planResume({ ...savedChain(cfg, seed, early.rows, 'rating_first'), ...base, startOrder: 'detection_first' })
  assert.equal(refusedEarly.reason, 'run_mismatch')
  assert.equal(closingResult({ plan: refusedEarly, cfg, status: 'engine_changed' }).part_a_readout, null)
  // Part B off: the result has no Part B fields at all, as before
  const cfgOff = makeConfig({ demo: true })
  const off = closingResult({ plan: { tip: { id: 'r' }, rows: [], chain: [{}] }, cfg: cfgOff, status: 'engine_changed' })
  assert.equal('part_a_readout' in off, false)
})
