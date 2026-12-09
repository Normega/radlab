// Step settings (Stage D): a study step switches Part B on through its session-builder entry, and the plain step is
// Stage C's exactly. Run: node --test src/games/BcatThreshold/stepSettings.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STEP_SETTINGS, STEP_SLUGS, stepSettingFor, describeStepSetting } from './stepSettings.js'
import { makeConfig, configHash, PART_B_DEFAULTS } from './config.js'
import { initialChoice, runConfigOptions, partBStartOrder } from './options.js'
import { endPage, PRACTICE_FAILED, TIME_LIMIT, INTERRUPTION_CAP, ENGINE_CHANGED, CHAIN_BROKEN, BREAK, breakPageFor, partBIntroPage, blockLine, blockIntroPage, ratingHint, practiceRetryPage, armReminderPage } from './texts.js'
import { createEngineClient } from './engineClient.js'
import { createSimulatedPresenter } from './simulate.js'
import { createTrialSequence } from './sequence.js'
import { createCompliance } from './compliance.js'
import { createMemoryStore } from './store.js'
import { makeRunRecord, makeResultRecord } from './records.js'
import { runSession } from './session.js'
import { buildTrialPlan } from './trialPlan.js'
import { buildPartBPlan } from './partB.js'
import { toRow, TABLES } from './dbStore.js'

const POOL = STEP_SETTINGS.bcat_threshold_ab_pool
// STAGE_R_REPORT.md: Part B off (Stage C) and Part B on, A16 (the default)
const HASH_STAGE_C = 'fnv1a64:64c7ed04da72a6ae'
const HASH_PART_B_A16 = 'fnv1a64:a1f487d3f7a90dc9'

// What BcatThreshold.jsx did before step settings existed, for the no-setting comparison
const stageROptions = ({ mode, preview, choice, partB }) => ({ mode, demo: preview && choice.demo, practice: choice.practice !== false,
  ...(preview && choice.limitS ? { maxTotalMs: choice.limitS * 1000 } : {}),
  ...((preview ? choice.partB ?? partB : partB) ? { partB: preview ? choice.partB ?? partB : partB } : {}) })

test('the slugs: the plain step has no setting; an unknown slug is refused', () => {
  assert.deepStrictEqual(STEP_SLUGS, ['bcat_threshold', 'bcat_threshold_ab_pool'])
  assert.equal(stepSettingFor('bcat_threshold'), null)
  assert.equal(stepSettingFor('bcat_threshold_ab_pool'), POOL)
  assert.throws(() => stepSettingFor('bcat_threshold_ab'))
  assert.ok(Object.isFrozen(POOL) && Object.isFrozen(POOL.partB) && Object.isFrozen(POOL.arms))
})

test('no setting: the options and the config are what they were (Stage C, and Stage R with the partB prop)', () => {
  const study = initialChoice({ studyMode: true, assignments: { bcat_arm: 'touch', bcat_rating_order: 'rating_first' } })
  for (const [preview, choice, partB] of [[false, study, null], [false, study, true], [true, { arm: 'touch', demo: true, practice: false, limitS: 30 }, null],
    [true, { arm: 'vision', demo: false, partB: { rating: { scale: 'points' } } }, null]]) {
    const now = runConfigOptions({ mode: 'online', preview, choice, partB })
    assert.deepStrictEqual(now, stageROptions({ mode: 'online', preview, choice, partB }))
    assert.equal('stepSetting' in now, false)
  }
  const cfg = makeConfig(runConfigOptions({ mode: 'online', preview: false, choice: study, partB: null }))
  assert.deepStrictEqual(cfg, makeConfig())
  assert.equal('step_setting' in cfg, false)
  assert.equal('part_b' in cfg, false)
  assert.equal(configHash(cfg.engine), HASH_STAGE_C)
  // and the arm comes from the slot as before, any arm
  for (const arm of ['vision', 'touch', 'breath']) assert.equal(initialChoice({ studyMode: true, assignments: { bcat_arm: arm } }).arm, arm)
})

test('the pool setting: Part B on with its counts and the line, the Stage R A16 hash, recorded on the run', () => {
  const choice = initialChoice({ studyMode: true, assignments: { bcat_arm: 'breath', bcat_rating_order: 'detection_first' }, stepSetting: POOL })
  const opts = runConfigOptions({ mode: 'online', preview: false, choice, partB: null, stepSetting: POOL })
  const cfg = makeConfig(opts)
  assert.equal(configHash(cfg.engine), HASH_PART_B_A16)
  // written out in full, the values are the Stage R defaults, except the rating's words (Stage E: the alert-drowsy line)
  const defaults = makeConfig({ partB: true }).part_b
  assert.deepStrictEqual({ ...cfg.part_b, rating: null }, { ...defaults, rating: null })
  assert.deepStrictEqual(cfg.part_b.rating, { ...defaults.rating, question: 'How do you feel right now?', label_low: 'Drowsy', label_high: 'Alert',
    about: 'how you feel', higher_is: 'alert' })
  assert.deepStrictEqual([cfg.part_b.part_a_change_trials_per_direction, cfg.engine.stopping.change_trials_per_cell], [16, 16])
  assert.deepStrictEqual([cfg.part_b.n_blocks, cfg.part_b.n_no_change, cfg.part_b.n_threshold_per_direction, cfg.part_b.n_large_per_direction], [6, 12, 9, 9])
  assert.deepStrictEqual([cfg.part_b.rating.scale, cfg.part_b.rating_order], ['line', 'counterbalanced'])
  assert.deepStrictEqual(cfg.step_setting, { slug: 'bcat_threshold_ab_pool', name: 'two_part_pool_v1', platform: 'pool', arms: ['breath', 'vision_hold'] })
  assert.deepStrictEqual(cfg.step_setting, describeStepSetting(POOL))
  // the run row: config (with step_setting) and part_b, nothing left over for `extra`
  const run = makeRunRecord({ id: 'r1', arm: 'breath', cfg, seed: 5, kind: 'study', partB: { startOrder: 'detection_first', orderSource: 'assignment', plannedTrials: 48 } })
  assert.deepStrictEqual(run.config.step_setting, cfg.step_setting)
  assert.deepStrictEqual(run.part_b, cfg.part_b)
  const { row, extraKeys } = toRow(TABLES.runs, run, { userId: 'u', studyId: 's', scheduleId: 'p' })
  assert.deepStrictEqual(extraKeys, [], 'every field of the run has its column')
  assert.deepStrictEqual(row.config.step_setting, cfg.step_setting)
  // the setting's own values are pinned, not taken from PART_B_DEFAULTS: changing a default would not change them
  for (const k of ['part_a_change_trials_per_direction', 'n_blocks', 'n_no_change', 'n_threshold_per_direction', 'n_large_per_direction', 'rating_order']) {
    assert.equal(POOL.partB[k], PART_B_DEFAULTS[k], k)
  }
  // a preview's &part_b=... and the partB prop do not change it
  const viaPreview = makeConfig(runConfigOptions({ mode: 'online', preview: true, choice: { arm: 'vision_hold', demo: false, partB: { rating: { scale: 'points' } } }, partB: true, stepSetting: POOL }))
  assert.deepStrictEqual(viaPreview.part_b, cfg.part_b)
  assert.equal(configHash(viaPreview.engine), HASH_PART_B_A16)
})

test('the pool setting fails closed: an arm outside breath and vision_hold, no arm, or no starting order', () => {
  for (const arm of ['breath', 'vision_hold']) assert.equal(initialChoice({ studyMode: true, assignments: { bcat_arm: arm }, stepSetting: POOL }).arm, arm)
  // Stage E: the watch-only arm of this study holds keys, so the keyless `vision` arm is outside it, as touch is
  for (const a of [{ bcat_arm: 'touch' }, { bcat_arm: 'vision' }, {}, null, { bcat_arm: 'Breath' }]) {
    assert.deepStrictEqual(initialChoice({ studyMode: true, assignments: a, stepSetting: POOL }), { error: 'no_arm' }, JSON.stringify(a))
  }
  const cfg = makeConfig(runConfigOptions({ mode: 'online', preview: false, choice: { arm: 'breath' }, stepSetting: POOL }))
  assert.deepStrictEqual(partBStartOrder({ cfg, studyMode: true, assignments: { bcat_arm: 'breath' }, seed: 1 }), { error: 'no_rating_order' })
  assert.deepStrictEqual(partBStartOrder({ cfg, studyMode: true, assignments: { bcat_arm: 'breath', bcat_rating_order: 'later' }, seed: 1 }), { error: 'no_rating_order' })
  // the crossed slot (website.md §28): its parts arrive as their own assignments (useAssignments' expandAssignments)
  assert.deepStrictEqual(partBStartOrder({ cfg, studyMode: true, assignments: { bcat_condition: { bcat_arm: 'vision_hold', bcat_rating_order: 'rating_first' }, bcat_arm: 'vision_hold', bcat_rating_order: 'rating_first' }, seed: 1 }),
    { order: 'rating_first', source: 'assignment' })
  // without the setting the plain step ignores bcat_rating_order (no Part B)
  assert.deepStrictEqual(partBStartOrder({ cfg: makeConfig(), studyMode: true, assignments: { bcat_rating_order: 'rating_first' }, seed: 1 }), { order: null, source: null })
})

test('a preview of the pool setting: its arms only, the URL\'s Part B keys ignored, the demo shortens Part B', () => {
  assert.equal(initialChoice({ preview: true, search: '?arm=touch', stepSetting: POOL }).chooser, true, 'touch is not this study\'s arm: the chooser')
  assert.equal(initialChoice({ preview: true, search: '?arm=vision', stepSetting: POOL }).chooser, true, 'nor is the keyless vision arm')
  const c = initialChoice({ preview: true, search: '?arm=vision_hold&part_b=1&rating_scale=points&start_order=rating_first', stepSetting: POOL })
  assert.deepStrictEqual([c.arm, 'partB' in c, c.startOrder], ['vision_hold', false, 'rating_first'])
  const demo = makeConfig(runConfigOptions({ mode: 'online', preview: true, choice: { arm: 'vision_hold', demo: true }, stepSetting: POOL }))
  assert.deepStrictEqual([demo.part_b.n_blocks, demo.part_b.n_no_change, demo.part_b.rating.scale, demo.part_b.rating_order], [2, 2, 'line', 'counterbalanced'])
  assert.deepStrictEqual(demo.step_setting, describeStepSetting(POOL))
})

test('the pages that end a session early: the pool closes without "return your submission on Prolific"', () => {
  assert.equal(endPage('completed', 'pool'), null)
  assert.equal(endPage('practice_failed'), PRACTICE_FAILED)
  assert.equal(endPage('timed_out', 'prolific'), TIME_LIMIT)
  for (const [status, page] of [['practice_failed', PRACTICE_FAILED], ['timed_out', TIME_LIMIT], ['interruption_cap', INTERRUPTION_CAP], ['engine_changed', ENGINE_CHANGED], ['chain_broken', CHAIN_BROKEN]]) {
    const pool = endPage(status, 'pool')
    assert.equal(pool.paragraphs[0], page.paragraphs[0])
    assert.ok(pool.paragraphs.every(p => !/Prolific/.test(p)), status)
  }
})

// Norm, 2026-12-03 (live testing): every pool page that ends the session early says the credit is still given, in its
// own paragraph before the closing line. The Prolific pages promise nothing and stay word for word; so does the done page.
test('the pages that end a session early: the pool adds "You will still receive your credit." before the closing line', () => {
  const credit = 'You will still receive your credit.'
  assert.deepStrictEqual(endPage('practice_failed', 'pool').paragraphs, ['Sorry, but you cannot continue with the study.', credit, 'Please just close the browser window to exit.'])
  assert.deepStrictEqual(endPage('timed_out', 'pool').paragraphs, ['The time limit for this task has been reached, so the task has ended.', credit, 'Please press Continue to answer a few short questions and finish the study.'])
  assert.deepStrictEqual(endPage('interruption_cap', 'pool').paragraphs, ['Sorry, this part of the session has stopped, because it was interrupted too many times.', credit, 'Please just close the browser window to exit.'])
  assert.deepStrictEqual(endPage('engine_changed', 'pool').paragraphs, ['Sorry, this part of the session cannot be continued, because the task was updated after you started it.', credit, 'Please contact the research team.'])
  assert.deepStrictEqual(endPage('chain_broken', 'pool').paragraphs, ['Sorry, this part of the session cannot be continued, because some of your earlier answers were not saved correctly.', credit, 'Please contact the research team.'])
  const prolific = 'Please just close the browser window to exit and return your submission on Prolific.'
  for (const [status, page, words] of [
    ['practice_failed', PRACTICE_FAILED, ['Sorry, but you cannot continue with the study.', prolific]],
    ['timed_out', TIME_LIMIT, ['The time limit for this task has been reached, so the task has ended.', prolific]],
    ['interruption_cap', INTERRUPTION_CAP, ['Sorry, this part of the session has stopped, because it was interrupted too many times.', prolific]],
    ['engine_changed', ENGINE_CHANGED, ['Sorry, this part of the session cannot be continued, because the task was updated after you started it.', 'Please contact the research team.']],
    ['chain_broken', CHAIN_BROKEN, ['Sorry, this part of the session cannot be continued, because some of your earlier answers were not saved correctly.', 'Please contact the research team.']],
  ]) {
    for (const platform of [undefined, 'prolific']) {
      assert.equal(endPage(status, platform), page, `${status} ${platform}`)
      assert.deepStrictEqual(endPage(status, platform).paragraphs, words, `${status} ${platform}: word for word`)
      assert.ok(!endPage(status, platform).paragraphs.some(p => /credit/i.test(p)), `${status} ${platform}: no credit promised`)
    }
  }
  assert.equal(endPage('completed'), null)
  assert.equal(endPage('completed', 'pool'), null)
})

// Pre-launch review, 2026-12-03: a resume refused for a gap or an overlap in the saved trials (resume.js) has its own page
test('the broken-chain page, in both steps', () => {
  const words = ['Sorry, this part of the session cannot be continued, because some of your earlier answers were not saved correctly.', 'Please contact the research team.']
  assert.deepStrictEqual(endPage('chain_broken').paragraphs, words)
  assert.deepStrictEqual(endPage('chain_broken', 'pool').paragraphs, [words[0], 'You will still receive your credit.', words[1]])
})

// Norm, 2026-12-03: the pool step has a second part, so its break says "the first part"; the plain step keeps BREAK
test('the break page: the pool says "the first part"; the plain step is unchanged word for word', () => {
  const plain = ['You are halfway through. Take a break if you like, and continue when you are ready.']
  assert.deepStrictEqual(BREAK.paragraphs, plain)
  assert.equal(breakPageFor(), BREAK)
  assert.equal(breakPageFor('prolific'), BREAK)
  assert.deepStrictEqual(breakPageFor(POOL.platform).paragraphs, ['You are halfway through the first part. Take a break if you like, and continue when you are ready.'])
  assert.throws(() => breakPageFor('sona'), /unknown platform/)
})

// Norm, 2026-12-03: the pool study says why the practice repeats; every other step keeps the page word for word
test('the practice retry page: the pool first says why; the plain step is unchanged', () => {
  const keys = makeConfig().keys
  const WHY = 'You did not hold the keys in time with the circle closely enough.'
  const AGAIN = 'Let’s do the practice rounds once more.'
  for (const arm of ['vision', 'touch', 'breath', 'vision_hold']) {
    const own = armReminderPage(arm, keys).paragraphs
    assert.deepStrictEqual(practiceRetryPage(arm, keys).paragraphs, [AGAIN, ...own], `${arm}, plain`)
    assert.deepStrictEqual(practiceRetryPage(arm, keys, 'prolific').paragraphs, [AGAIN, ...own], `${arm}, prolific`)
    assert.deepStrictEqual(practiceRetryPage(arm, keys, 'pool').paragraphs, [WHY, AGAIN, ...own], `${arm}, pool`)
  }
  assert.deepStrictEqual(practiceRetryPage('breath', keys).paragraphs, [AGAIN,
    'As the circle pulses, please breathe along with the circle. Please breathe in when the circle expands, and breathe out when the circle shrinks.',
    'As you breathe in, hold down the [[W]] key. As you breathe out, hold down the [[S]] key. Use your left hand.'])
  assert.throws(() => practiceRetryPage('breath', keys, 'sona'), /unknown platform/)
  assert.equal(POOL.platform, 'pool')
})

// Norm, 2026-12-03: the pool study's block opener says which block it is, the total from the config; every other step
// keeps its one line word for word
test('the block opener: the pool first says "Block k of n" (n = part_b.n_blocks); the plain step is unchanged', () => {
  const pool = makeConfig(runConfigOptions({ mode: 'online', preview: false, choice: { arm: 'breath' }, stepSetting: POOL }))
  const pb = pool.part_b
  assert.equal(pb.n_blocks, 6)
  const plan = buildPartBPlan(pool, 11, 'rating_first')
  const pages = plan.blocks.map(b => blockIntroPage(b, pb, POOL.platform).paragraphs)
  assert.deepStrictEqual(pages.map(p => p[0]), ['Block 1 of 6', 'Block 2 of 6', 'Block 3 of 6', 'Block 4 of 6', 'Block 5 of 6', 'Block 6 of 6'])
  assert.deepStrictEqual(pages.map(p => p.slice(1)), plan.blocks.map(b => [blockLine(b.order, pb.rating)]))
  assert.deepStrictEqual(pages[1], ['Block 2 of 6', 'In this block, the question “Did you sense a change?” comes first.'])
  // the total follows the config, not a fixed 6
  const four = { ...pb, n_blocks: 4 }
  assert.equal(blockIntroPage({ block: 3, order: 'rating_first' }, four, 'pool').paragraphs[0], 'Block 3 of 4')
  assert.throws(() => blockIntroPage({ block: 5, order: 'rating_first' }, four, 'pool'), /not one of 1 to 4/)
  // the plain step and Prolific: the one line, word for word
  const plain = makeConfig({ partB: true }).part_b
  for (const order of ['rating_first', 'detection_first']) {
    assert.deepStrictEqual(blockIntroPage({ block: 2, order }, plain).paragraphs, [blockLine(order, plain.rating)])
    assert.deepStrictEqual(blockIntroPage({ block: 2, order }, plain, 'prolific').paragraphs, [blockLine(order, plain.rating)])
  }
  assert.deepStrictEqual(blockIntroPage({ block: 1, order: 'rating_first' }, plain).paragraphs, ['In this block, the question about how awake you feel comes first.'])
  assert.throws(() => blockIntroPage({ block: 1, order: 'rating_first' }, plain, 'sona'), /unknown platform/)
})

// What the step does with each: a simulated session through runSession, as BcatThreshold.jsx sets it up
async function simulatedStep({ stepSetting, assignments, seed }) {
  const choice = initialChoice({ studyMode: true, assignments, stepSetting })
  const cfg = makeConfig(runConfigOptions({ mode: 'online', preview: false, choice, partB: null, stepSetting }))
  const start = partBStartOrder({ cfg, studyMode: true, assignments, seed })
  const engine = createEngineClient({ worker: false })
  const store = createMemoryStore()
  const present = createSimulatedPresenter({ cfg, arm: choice.arm, seed })
  const plan = cfg.part_b ? buildPartBPlan(cfg, seed, start.order) : null
  const plannedTrials = buildTrialPlan(cfg, seed).counts.total
  await store.saveRun(makeRunRecord({ id: 'run', arm: choice.arm, cfg, seed, kind: 'study', plannedTrials,
    ...(cfg.part_b ? { partB: { startOrder: start.order, orderSource: start.source, plannedTrials: plan.counts.total } } : {}) }))
  const outcome = await runSession({ cfg, arm: choice.arm, seed, engine, present, sequence: createTrialSequence(), saveTrial: r => store.saveTrial(r), runId: 'run',
    compliance: createCompliance({ cfg, arm: choice.arm }), plannedTrials, clock: () => present.now(),
    pages: { breakPage: async () => {}, partBIntro: async () => {}, blockIntro: async () => {} }, ...(plan ? { partB: { plan } } : {}) })
  const readout = (await engine.call({ type: 'readout' })).readout
  engine.terminate()
  const snap = store.snapshot('run')
  await store.saveResult(makeResultRecord({ runId: 'run', trials: snap.trials, readout, status: outcome.status, session: outcome, ...(cfg.part_b ? { partB: { startOrder: start.order } } : {}) }))
  return { cfg, outcome, snap: store.snapshot('run'), plan }
}

for (const [arm, order] of [['breath', 'rating_first'], ['vision_hold', 'detection_first']]) {
  test(`a pool step (${arm}, ${order}) runs Part A then Part B in the assigned arm and order; the plain step with the same slots runs no Part B`, async () => {
    const assignments = { bcat_arm: arm, bcat_rating_order: order }
    const { cfg, outcome, snap, plan } = await simulatedStep({ stepSetting: POOL, assignments, seed: 2026 })
    assert.equal(outcome.status, 'completed')
    assert.deepStrictEqual([snap.run.arm, snap.run.part_b_start_order, snap.run.part_b_order_source], [arm, order, 'assignment'])
    assert.deepStrictEqual(snap.run.config.step_setting, describeStepSetting(POOL))
    assert.equal(snap.run.config_hash, HASH_PART_B_A16)
    const a = snap.trials.filter(r => r.part === 'A' && r.phase === 'main'), bMain = snap.trials.filter(r => r.part === 'B' && r.phase === 'main')
    assert.equal(a.filter(r => r.is_change).length >= 32, true, 'Part A: 16 change trials per direction')
    assert.equal(bMain.length, 48)
    assert.equal(bMain[0].rating_order, order, 'block 1 in the assigned starting order')
    assert.deepStrictEqual([...new Set(bMain.map(r => `${r.part_b_block}:${r.rating_order}`))],
      plan.orders.map((o, i) => `${i + 1}:${o}`), 'ABBAAB from the assigned start')
    assert.deepStrictEqual(bMain.map(r => r.part_b_trial_type).reduce((m, t) => ({ ...m, [t]: (m[t] || 0) + 1 }), {}), { threshold: 18, large: 18, no_change: 12 })
    assert.ok(snap.trials.filter(r => r.part === 'B').every(r => typeof r.rating_value === 'number'))
    assert.equal(snap.result.n_part_b_main, 48)
    assert.equal(snap.result.part_b_start_order, order)
    assert.equal(cfg.part_b.rating.scale, 'line')

    const plain = await simulatedStep({ stepSetting: null, assignments, seed: 2026 })
    assert.equal(plain.outcome.status, 'completed')
    assert.equal(plain.snap.trials.some(r => 'part' in r), false, 'no Part B fields at all')
    assert.equal('part_b' in plain.snap.run, false)
    assert.equal('step_setting' in plain.snap.run.config, false)
    assert.equal(plain.snap.run.config_hash, HASH_STAGE_C)
  })
}

// Stage E (Norm, 2026-12-01): both arms of the pool study hold W and S, and the key-hold record is the same in both
test('the pool study\'s two arms keep the same key-hold record: the same columns, every one filled the same way', async () => {
  const runs = {}
  for (const arm of ['breath', 'vision_hold']) runs[arm] = await simulatedStep({ stepSetting: POOL, assignments: { bcat_arm: arm, bcat_rating_order: 'rating_first' }, seed: 7 })
  const filled = (rows, k) => rows.map(r => (r[k] === null || r[k] === undefined ? 'null' : typeof r[k]))
  const KEYS = ['key_events', 'key_summary', 'compliant', 'compliance_coverage', 'compliance_ws_presses', 'compliance_ws_press_ms', 'noncompliant_streak', 'coverage_moving_avg', 'ws_press_moving_share']
  const [b, v] = [runs.breath.snap, runs.vision_hold.snap]
  assert.deepStrictEqual(Object.keys(v.trials[0]).sort(), Object.keys(b.trials[0]).sort(), 'trial rows: the same fields')
  assert.deepStrictEqual(Object.keys(v.result).sort(), Object.keys(b.result).sort(), 'result: the same fields')
  for (const k of KEYS) assert.deepStrictEqual(new Set(filled(v.trials, k)), new Set(filled(b.trials, k)), k)
  for (const snap of [b, v]) {
    assert.ok(snap.trials.every(r => r.compliance_coverage > 0.5 && r.compliance_ws_presses === null), 'coverage scored, as for breath')
    assert.ok(snap.trials.every(r => r.key_summary.n_matched > 0), 'W and S held along with the circle')
    assert.equal(snap.result.practice_passed, true, 'the practice gate applies to both')
    assert.equal(typeof snap.result.coverage_moving_avg_min, 'number')
    assert.equal(snap.result.ws_press_moving_share_max ?? null, null)
  }
})

// Stage E (Norm, 2026-12-01): Bond and Lader's alert-drowsy line, its direction recorded with the run
test('the pool rating: "How do you feel right now?", Drowsy (0) to Alert (100), the direction on the run, the Part 2 page', () => {
  const cfg = makeConfig(runConfigOptions({ mode: 'online', preview: false, choice: { arm: 'breath' }, stepSetting: POOL }))
  const r = cfg.part_b.rating
  assert.deepStrictEqual([r.question, r.label_low, r.label_high, r.higher_is, r.scale, r.line_max], ['How do you feel right now?', 'Drowsy', 'Alert', 'alert', 'line', 100])
  const run = makeRunRecord({ id: 'r1', arm: 'breath', cfg, seed: 5, kind: 'study', partB: { startOrder: 'rating_first', orderSource: 'assignment', plannedTrials: 48 } })
  assert.equal(run.part_b.rating.higher_is, 'alert', 'the run row says which end a high value means')
  assert.deepStrictEqual(toRow(TABLES.runs, run, { userId: 'u', studyId: 's', scheduleId: 'p' }).row.part_b.rating.higher_is, 'alert')
  // the recorded direction cannot disagree with the ends shown
  assert.throws(() => makeConfig({ partB: { rating: { label_low: 'Alert', label_high: 'Drowsy', higher_is: 'alert' } } }), /higher_is/)
  assert.equal(makeConfig({ partB: { rating: { label_low: 'Alert', label_high: 'Drowsy', higher_is: 'drowsy' } } }).part_b.rating.higher_is, 'drowsy')
  // a Part B without it records what it did before (no higher_is key)
  assert.equal('higher_is' in makeConfig({ partB: true }).part_b.rating, false)
  // the screens (Norm's draft of the Part 2 page, paragraph 2; the approved hint)
  const page = partBIntroPage(r, { counterbalanced: true, practice: true })
  assert.equal(page.paragraphs[1], 'The second part has the same rounds, with one more question each time: “How do you feel right now?” You answer it on a line from “Drowsy” to “Alert”. Click on the line, then press Confirm. There are no right or wrong answers.')
  assert.equal(page.paragraphs[2], 'In some blocks of rounds the question about how you feel comes first, and in others the question “Did you sense a change?” comes first. Each block starts with a line that says which.')
  assert.equal(blockLine('rating_first', r), 'In this block, the question about how you feel comes first.')
  assert.equal(ratingHint(r.scale), 'Click on the line, then press Confirm.')
  // the points scale keeps its word
  assert.match(partBIntroPage({ ...r, scale: 'points' }).paragraphs[1], /on a scale from .* Click on the scale, then press Confirm\./)
})

// Norm, 2026-12-09: a pool participant stopped by the time limit continues to the debrief; no other early end does,
// and no Prolific page does.
test('the pool time-limit page continues the session; every other early end does not', () => {
  assert.equal(endPage('timed_out', 'pool').continues, true)
  for (const status of ['practice_failed', 'interruption_cap', 'engine_changed', 'chain_broken']) assert.ok(!endPage(status, 'pool').continues, status)
  for (const status of ['practice_failed', 'timed_out', 'interruption_cap', 'engine_changed', 'chain_broken']) assert.ok(!endPage(status, 'prolific').continues, status)
})

test('the pool study runs a 75-minute time limit; the plain step keeps 60; a preview ?limit_s still wins', () => {
  const pool = makeConfig(runConfigOptions({ mode: 'online', preview: false, choice: { arm: 'breath' }, stepSetting: POOL }))
  assert.equal(pool.session.max_total_ms, 75 * 60 * 1000)
  const plain = makeConfig(runConfigOptions({ mode: 'online', preview: false, choice: { arm: 'breath' } }))
  assert.equal(plain.session.max_total_ms, 60 * 60 * 1000)
  const quick = makeConfig(runConfigOptions({ mode: 'online', preview: true, choice: { arm: 'breath', limitS: 90 }, stepSetting: POOL }))
  assert.equal(quick.session.max_total_ms, 90 * 1000)
  // the limit is outside the engine: the pool's config hash does not move with it
  assert.equal(configHash(pool.engine), configHash(makeConfig(runConfigOptions({ mode: 'online', preview: false, choice: { arm: 'breath' }, stepSetting: { ...POOL, maxTotalMs: undefined } })).engine))
})
