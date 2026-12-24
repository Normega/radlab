// Run directly: node --test src/games/BcatPilot/pilot.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { pilotConfig, PILOT } from './pilotConfig.js'
import { createSession1Engine, createSizer, trialSpec } from './pilotEngine.js'
import { buildSession2Plan } from './pilotPlan.js'
import { runSession1, runSession2, outcomeOf, sameCount, ReplayError } from './pilotSession.js'
import { createPilotSimulator } from './pilotSimulate.js'
import { createPilotStore, createMemoryStore, classify, toRow, COLUMNS, loadSession, loadSession1 } from './pilotStore.js'
import { studyCondition, tooSoon } from './pilotOptions.js'
import { READY, REMINDER, pausePage, recalIntroPage, runsIntroPage, runIntroPage } from './pilotTexts.js'
import { questionDueMs, createPilotPresenter } from './pilotPresenter.js'
import { createCompliance } from '../BcatThreshold/compliance.js'
import { buildTimeline } from '../BcatThreshold/pacerClock.js'
import { makeConfig, configHash } from '../BcatThreshold/config.js'
import { stepSettingFor, STEP_SETTINGS } from '../BcatThreshold/stepSettings.js'
import { runConfigOptions } from '../BcatThreshold/options.js'

const cfg = pilotConfig()
const base = (o = {}) => {
  const rows = [], present = createPilotSimulator({ cfg, seed: o.seed ?? 7, ...(o.sim || {}) })
  return { rows, cfg, seed: o.seed ?? 7, runId: 'r', isCancelled: () => false, saveTrial: async r => { rows.push(r) }, present, clock: present.now,
    complianceFor: arm => createCompliance({ cfg, arm }) }
}
const cache = {}
const session1 = async () => (cache.s1 ??= await runSession1(base()))
const session2 = async () => (cache.s2 ??= await runSession2({ ...base({ seed: 11 }), session1Rows: (await session1()).rows.filter(r => r.phase === 'main'), circlePosition: 2 }))
const count = (rows, f) => rows.filter(f).length

test('the live pool study still runs its registered configuration', () => {
  const live = makeConfig(runConfigOptions({ mode: 'online', preview: false, choice: { arm: 'breath' }, partB: null, stepSetting: stepSettingFor('bcat_threshold_ab_pool') }))
  assert.equal(configHash(live.engine), 'fnv1a64:a1f487d3f7a90dc9')
  assert.deepEqual(Object.keys(STEP_SETTINGS), ['bcat_threshold', 'bcat_threshold_ab_pool'])
})

test('session 1: practice, then 16 speeding, 16 slowing and about 16 unchanged trials, all breathing along', async () => {
  const { status, rows, sizes } = await session1()
  assert.equal(status, 'completed')
  const main = rows.filter(r => r.phase === 'main')
  assert.equal(count(rows, r => r.phase === 'practice'), 3)
  assert.equal(count(main, r => r.cell === 'speeding'), 16)
  assert.equal(count(main, r => r.cell === 'slowing'), 16)
  assert.ok([16, 17].includes(count(main, r => r.cell === 'no_change')), `no-change ${count(main, r => r.cell === 'no_change')}`)
  assert.ok(rows.every(r => r.arm === 'breath' && r.confidence === null))
  for (const c of ['speeding', 'slowing']) assert.ok(sizes[c].magnitude >= PILOT.session2.size_min && sizes[c].magnitude <= PILOT.session2.size_max)
})

test('session 2: 12 recalibration, 2 practice, 3 runs of 15 at one fixed size per direction', async () => {
  const { status, rows, sizes } = await session2()
  assert.equal(status, 'completed')
  assert.equal(count(rows, r => r.phase === 'recal'), 12)
  assert.equal(count(rows, r => r.phase === 'practice'), 2)
  const main = rows.filter(r => r.phase === 'main')
  assert.equal(main.length, 45)
  for (const run of [1, 2, 3]) {
    const m = main.filter(r => r.run_number === run)
    assert.deepEqual([count(m, r => r.trial_kind === 'threshold' && r.cell === 'speeding'), count(m, r => r.trial_kind === 'threshold' && r.cell === 'slowing'),
      count(m, r => r.trial_kind === 'no_change'), count(m, r => r.trial_kind === 'obvious')], [5, 5, 4, 1])
    assert.ok(m.every(r => r.arm === (run === 2 ? 'vision_hold' : 'breath')))
  }
  for (const c of ['speeding', 'slowing']) {
    const used = new Set(main.filter(r => r.trial_kind === 'threshold' && r.cell === c).map(r => r.magnitude))
    assert.deepEqual([...used], [sizes[c].magnitude], 'noticed and missed trials show exactly the same change, in both conditions')
  }
  assert.ok(main.every(r => r.confidence >= 1 && r.confidence <= 4))
})

test('the question comes 14 s after the change point on every scanner-style trial, whatever changed', async () => {
  const { rows } = await session2()
  const onset = new Set(rows.filter(r => r.phase === 'main').map(r => Math.round(r.question_onset_ms)))
  assert.deepEqual([...onset], [1500 + 8000 + 14000])
  const slowest = buildTimeline(trialSpec(cfg.engine.stimulus, { cell: 'slowing', magnitude: PILOT.session2.obvious.slowing }).pulse_durations_s, { fixationMs: 1500 })
  assert.ok(slowest.totalMs < 23500, 'even the slowest trial ends before the question')
  assert.equal(questionDueMs({ timeline: slowest, changeIndex: 2, delayMs: null }), slowest.totalMs)
})

test('obvious changes are always larger than any fixed size, and pulses stay in the safe range', () => {
  const s = PILOT.session2, st = cfg.engine.stimulus
  for (const c of ['speeding', 'slowing']) {
    assert.ok(s.obvious[c] > s.size_max)
    const p = trialSpec(st, { cell: c, magnitude: s.obvious[c] }).changed_pulse_s
    assert.ok(p >= st.min_pulse_s && p <= st.max_pulse_s)
  }
})

test('the plan: same seed same order, no long streaks, no obvious change first, position respected', () => {
  for (let seed = 0; seed < 200; seed++) for (const pos of [1, 2, 3]) {
    const p = buildSession2Plan(cfg.pilot, seed, pos)
    if (seed < 5) assert.deepEqual(p, buildSession2Plan(cfg.pilot, seed, pos))
    assert.deepEqual(p.runs.map(r => r.arm === 'vision_hold'), [1, 2, 3].map(r => r === pos))
    assert.deepEqual(p.runs.flatMap(r => r.items.map(i => i.item)), Array.from({ length: 45 }, (_, i) => i + 1))
    const obvious = p.runs.map(r => r.items.find(i => i.kind === 'obvious').cell)
    assert.ok(obvious[0] !== obvious[1] && obvious[1] !== obvious[2])
    for (const r of p.runs) { assert.notEqual(r.items[0].kind, 'obvious'); r.items.forEach((it, i) => assert.ok(i < 3 || !r.items.slice(i - 3, i).every(x => x.cell === it.cell))) }
  }
})

test('the size aims at half noticed, and a stricter person gets a larger one', async () => {
  const s1 = (await session1()).rows.filter(r => r.phase === 'main')
  const o = { weight: 1, target: 0.5, min: 0.03, max: 0.45 }
  const z = createSizer(cfg.engine, s1, o), a = z.size('speeding')
  if (!a.limited) assert.ok(Math.abs(z.pNoticed('speeding', a.magnitude) - 0.5) < 0.01)
  assert.ok(z.pNoticed('speeding', 0.4) > z.pNoticed('speeding', 0.1))
  const strict = createSizer(cfg.engine, s1.map(r => (r.outcome === 'false_alarm' || (r.magnitude < 0.2 && r.outcome === 'noticed') ? { ...r, response: 'same' } : r)), o)
  assert.ok(strict.size('speeding').magnitude > a.magnitude)
})

test('reload at any point: the session ends exactly as it would have without one', async () => {
  for (const cut of [2, 3, 10, 30]) {
    const full = await session1(), rows = full.rows.slice(0, cut)
    const answers = new Map(full.rows.filter(r => r.phase === 'main').map(r => [r.item, r.response]))
    const b = base({ seed: 7 }), sim = b.present
    const present = async q => { const r = await sim(q); return q.phase === 'main' ? { ...r, answer: { ...r.answer, response: answers.get(q.spec.trial_index) } } : r }
    const out = await runSession1({ ...b, present, restore: { rows, elapsedMs: 1000 } })
    assert.equal(out.status, 'completed')
    const strip = rs => rs.filter(r => r.phase === 'main').map(r => [r.item, r.cell, r.magnitude, r.response])
    assert.deepEqual(strip(out.rows), strip(full.rows))
    assert.deepEqual(out.sizes, full.sizes)
    const seqs = out.rows.map(r => r.seq)
    assert.equal(new Set(seqs).size, seqs.length)
    assert.equal(count(out.rows, r => r.after_reload), 1)
  }
})

test('reload in session 2: fixed sizes are kept, nothing is shown twice, nothing is skipped', async () => {
  const full = await session2()
  for (const cut of [5, 12, 13, 14, 20, 45, 58]) {
    const out = await runSession2({ ...base({ seed: 11, sim: { pauseMs: 5 } }), session1Rows: (await session1()).rows.filter(r => r.phase === 'main'), circlePosition: 2, restore: { rows: full.rows.slice(0, cut), elapsedMs: 0 } })
    assert.equal(out.status, 'completed')
    if (cut >= 15) assert.deepEqual(out.sizes, full.sizes)
    assert.deepEqual(out.rows.filter(r => r.phase === 'main').map(r => r.item), Array.from({ length: 45 }, (_, i) => i + 1), `cut ${cut}`)
    assert.equal(count(out.rows, r => r.phase === 'recal'), 12)
  }
})

test('a saved session that does not match its seed is refused', async () => {
  const rows = (await session1()).rows.slice(0, 12).map(r => (r.item === 4 && r.phase === 'main' ? { ...r, magnitude: r.magnitude + 0.1 } : r))
  await assert.rejects(runSession1({ ...base(), restore: { rows, elapsedMs: 0 } }), ReplayError)
  const gap = (await session1()).rows.filter(r => !(r.phase === 'main' && r.item === 3)).slice(0, 12)
  await assert.rejects(runSession1({ ...base(), restore: { rows: gap, elapsedMs: 0 } }), ReplayError)
})

test('interrupted trials: replaced in session 1, shown once more in session 2, capped', async () => {
  const s1 = await runSession1(base({ sim: { interruptOn: n => n === 6 } }))
  const bad = s1.rows.filter(r => r.interrupted)
  assert.equal(bad.length, 1)
  assert.equal(bad[0].used_for_size, false)
  assert.equal(count(s1.rows, r => r.used_for_size && r.cell === 'speeding'), 16)
  const s2 = await runSession2({ ...base({ seed: 11, sim: { interruptOn: n => n === 3 || n === 20 } }), session1Rows: s1.rows.filter(r => r.phase === 'main'), circlePosition: 1 })
  assert.equal(count(s2.rows, r => r.repeat_of !== null), 2)
  const again = s2.rows.filter(r => r.phase === 'main' && r.repeat_of)[0], first = s2.rows.find(r => r.phase === 'main' && r.item === again.repeat_of && !r.repeat_of)
  assert.equal(again.magnitude, first.magnitude); assert.equal(again.run_number, first.run_number)
  const capped = await runSession1(base({ sim: { interruptOn: (n, phase) => phase === 'main' } }))
  assert.equal(capped.status, 'interruption_cap')
  assert.equal(count(capped.rows, r => r.interrupted), PILOT.max_interrupted + 1)
})

test('practice not followed ends session 1; the time limit ends either', async () => {
  const p = await runSession1(base({ sim: { offTask: (n, phase) => phase === 'practice' } }))
  assert.equal(p.status, 'practice_failed'); assert.equal(p.rows.length, 9)
  assert.equal((await runSession1(base({ sim: { pauseMs: 90000 } }))).status, 'timed_out')
})

test('outcomes and the count shown at a pause', () => {
  assert.equal(outcomeOf('speeding', 'sped_up'), 'noticed'); assert.equal(outcomeOf('slowing', 'slowed'), 'noticed')
  assert.equal(outcomeOf('speeding', 'slowed'), 'wrong_direction'); assert.equal(outcomeOf('slowing', 'same'), 'missed')
  assert.equal(outcomeOf('no_change', 'same'), 'correct_same'); assert.equal(outcomeOf('no_change', 'slowed'), 'false_alarm')
  const nc = (response, x = {}) => ({ cell: 'no_change', phase: 'main', response, interrupted: false, repeat_of: null, ...x })
  assert.deepEqual(sameCount([nc('same'), nc('slowed'), nc('same', { interrupted: true }), nc('same', { phase: 'practice' })]), { unchanged: 2, said_same: 1 })
})

test('the two groups differ only in the instruction and the count', () => {
  const k = cfg.keys, c = { unchanged: 5, said_same: 3 }
  const swap = s => JSON.stringify(s).replaceAll(REMINDER.strict, '#').replaceAll(REMINDER.guess, '#')
  assert.equal(swap(READY.guess), swap(READY.strict))
  assert.equal(swap(recalIntroPage('guess', k)), swap(recalIntroPage('strict', k)))
  assert.equal(swap(runsIntroPage('guess')), swap(runsIntroPage('strict')))
  assert.equal(pausePage('guess', c).paragraphs.length, 2)
  assert.match(pausePage('strict', c).paragraphs[1], /stayed the same in 5 rounds\. You answered “same” in 3 of them/)
  assert.match(runIntroPage({ run: 2, n: 3, arm: 'vision_hold' }, k).paragraphs[0], /do not breathe along/)
})

test('a study step without a valid drawn condition does not start', () => {
  assert.deepEqual(studyCondition({ bcat_instruction: 'strict', bcat_circle_position: 3 }), { instruction: 'strict', circlePosition: 3 })
  assert.ok(studyCondition(null).error); assert.ok(studyCondition({ bcat_instruction: 'strict' }).error); assert.ok(studyCondition({ bcat_instruction: 'x', bcat_circle_position: 1 }).error)
})

test('session 2 stays closed until five days after session 1', () => {
  const completedAt = '2027-01-10T12:00:00Z', minDays = PILOT.min_gap_days, at = d => Date.parse(completedAt) + d * 86400000
  assert.equal(minDays, 5)
  assert.equal(tooSoon({ completedAt, now: at(0.01), minDays }), true)
  assert.equal(tooSoon({ completedAt, now: at(4.9), minDays }), true)
  assert.equal(tooSoon({ completedAt, now: at(7), minDays }), false)
})

// ── saving ──
function fakeDb({ fail = () => null } = {}) {
  const t = { bcat_pilot_runs: [], bcat_pilot_trials: [], bcat_pilot_results: [] }
  const from = table => ({
    insert: async row => { const error = fail(table, row); if (!error) t[table].push({ id: row.id ?? `id${t[table].length}`, ...row }); return { error } },
    select() {
      let rows = t[table].slice()
      const q = { eq: (k, v) => { rows = rows.filter(r => r[k] === v); return q }, in: (k, v) => { rows = rows.filter(r => v.includes(r[k])); return q },
        order: k => { rows.sort((a, b) => (a[k] < b[k] ? -1 : 1)); return q }, limit: () => q, then: (ok, no) => Promise.resolve({ data: rows, error: null }).then(ok, no) }
      return q
    },
  })
  return { from, t }
}
const ctx = { userId: 'u', studyId: 's', scheduleId: 'd1' }

test('every field of a row has a column, and an unknown one is refused', async () => {
  for (const r of [...(await session1()).rows, ...(await session2()).rows]) assert.deepEqual(Object.keys(toRow('bcat_pilot_trials', r, ctx)).sort(), [...COLUMNS.bcat_pilot_trials, 'user_id', 'study_id', 'schedule_id'].sort())
  assert.throws(() => toRow('bcat_pilot_trials', { surprise: 1 }, ctx), /no column/)
})

test('the store: retries, a duplicate of a saved row is saved, a refusal stops', async () => {
  let n = 0
  const db = fakeDb({ fail: table => (table === 'bcat_pilot_trials' && ++n < 3 ? { code: '', message: 'network' } : null) })
  const s = createPilotStore({ db, ...ctx, sleep: async () => {} })
  await s.saveRun({ id: 'r' }); await s.saveTrial({ run_id: 'r', seq: 1 })
  assert.deepEqual(await s.flush(), { unsaved: 0, problem: null })
  assert.equal(db.t.bcat_pilot_trials.length, 1)
  assert.equal(classify('bcat_pilot_trials', { code: '23505', message: 'violates unique constraint "bcat_pilot_trials_run_id_seq_key"' }), 'saved')
  assert.equal(classify('bcat_pilot_results', { code: '23505', message: 'violates unique constraint "bcat_pilot_results_root_run_id_key"' }), 'conflict')
  const no = createPilotStore({ db: fakeDb({ fail: () => ({ code: '42501', message: 'denied' }) }), ...ctx, sleep: async () => {} })
  const warn = console.warn; console.warn = () => {}
  await assert.rejects(no.saveRun({ id: 'r' }), /denied/)
  console.warn = warn
  assert.throws(() => createPilotStore({ db, userId: 'u', studyId: 's', scheduleId: null }), /scheduleId/)
})

test('session 2 finds session 1 through the database, and only a completed one', async () => {
  const db = fakeDb(), s = createPilotStore({ db, ...ctx, sleep: async () => {} }), out = await session1()
  await s.saveRun({ id: 'r', root_run_id: 'r', session_number: 1, instruction: 'strict', started_at: '1' })
  for (const r of out.rows) await s.saveTrial(r)
  await s.flush()
  assert.equal(await loadSession1(db, ctx), null)
  await s.saveResult({ run_id: 'r', root_run_id: 'r', session_number: 1, status: 'completed', completed_at: '2' }); await s.flush()
  const back = await loadSession1(db, ctx)
  assert.equal(back.instruction, 'strict'); assert.equal(back.rows.length, out.rows.filter(r => r.phase === 'main').length)
  const again = await loadSession(db, ctx)
  assert.equal(again.rows.length, out.rows.length); assert.equal(again.result.status, 'completed')
  assert.equal((await loadSession(db, { ...ctx, scheduleId: 'd8' })).runs.length, 0)
  await createMemoryStore().saveTrial(out.rows[0])
})

// ── the live presenter on a fake screen ──
test('a delayed trial on a fake screen: the wait, both questions, early keys ignored, leaving during the wait counts', async () => {
  for (const leave of [false, true]) {
    let t = 1000, frames = []
    const L = {}, win = { addEventListener: (k, f) => { L[k] = f }, removeEventListener() {} }, doc = { visibilityState: 'visible', hasFocus: () => true, addEventListener() {}, removeEventListener() {} }
    const el = () => ({ style: {} }), els = { circle: el(), question: el(), confidence: el(), cue: el() }
    const p = createPilotPresenter({ cfg, els: () => els, setCue() {}, isCancelled: () => false, framePeriodMs: () => 20, runStart: 0, raf: f => frames.push(f), now: () => t, win, doc, timeOrigin: 0 })
    p.attach()
    const key = k => { const ev = { key: k, code: k, timeStamp: t, repeat: false, preventDefault() {} }; L.keydown(ev); L.keyup(ev) }
    const spec = trialSpec(cfg.engine.stimulus, { cell: 'speeding', magnitude: 0.2 })
    let out = null, shownAt = null, early = 0
    p.present({ phase: 'main', arm: 'breath', spec, questionAfterChangeMs: 14000, confidence: true }).then(r => { out = r })
    for (let i = 0; i < 4000 && !out; i++) {
      await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
      const f = frames; frames = []; t += 20; f.forEach(g => g(t))
      if (t === 18000) { key('ArrowRight'); early++ }
      if (leave && t === 20000) { L.blur({ timeStamp: t }); L.focus() }
      if (els.question.style.visibility === 'visible' && shownAt === null) shownAt = t
      if (shownAt && t === shownAt + 400) key('ArrowRight')
      if (els.confidence.style.visibility === 'visible' && t > shownAt + 800) key('3')
    }
    assert.ok(out, 'the trial ended')
    assert.equal(early, 1)
    assert.equal(out.answer.response, 'sped_up'); assert.equal(out.confidence.value, 3)
    assert.ok(Math.abs(out.answer.questionOnsetMs - 23500) <= 30, `question at ${out.answer.questionOnsetMs}`)
    assert.equal(out.answer.rtMs, 400)
    assert.equal(out.interrupted, leave)
  }
})
