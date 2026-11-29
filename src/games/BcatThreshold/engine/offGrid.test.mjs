// The off-grid update (Stage R, Part B's large trials) and the Part B engine entry points.
// Run: node --test src/games/BcatThreshold/engine/offGrid.test.mjs
//
// The brief's check: the smallest engine change that updates the posterior from a size off the stimulus grid, and a
// test that it equals the existing update EXACTLY on grid sizes. Exactly means bit for bit (assert.equal on every
// element of the log-likelihood arrays, and identical summaries), not within a tolerance. engine.test.mjs, unchanged,
// still replays the seven Python reference sessions.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import * as A from './adaptive.js'
import { makeConfig } from '../config.js'

const LN_1_5 = Math.log(1.5)
const sameArray = (a, b, what) => {
  assert.equal(a.length, b.length, `${what}: length`)
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) assert.fail(`${what}: element ${i} differs: ${a[i]} vs ${b[i]}`)
}

for (const cats of [3, 2]) {
  test(`Spec.logLikRowAt equals logLikRow bit for bit at every grid size and outcome (${cats} categories)`, () => {
    const cfg = makeConfig({ partB: true }).engine
    cfg.sdt.likelihood_categories = cats
    const proc = new A.SDTProcedure(cfg)
    for (const sp of proc.specs) {
      const n = sp.AM * sp.J, a = new Float64Array(n), b = new Float64Array(n)
      for (let is = 0; is < sp.S; is++) for (const outcome of cats === 3 ? [0, 1, 2] : [0, 1]) {
        sp.logLikRow(is, outcome, a)
        sp.logLikRowAt(sp.x[is], outcome, b)
        sameArray(a, b, `grid ${is} outcome ${outcome}`)
      }
    }
  })
}

test('SDTProcedure.updateChangeAt equals updateChange exactly on grid sizes (40 random answers, no-change trials between)', () => {
  const cfg = makeConfig({ partB: true }).engine
  const p1 = new A.SDTProcedure(cfg), p2 = new A.SDTProcedure(cfg)
  const rng = A.makeRng(12345), grid = Array.from(p1.stim_grid)
  for (let i = 0; i < 40; i++) {
    const cell = A.CELLS[rng.integer(2)], x = grid[rng.integer(grid.length)], resp = A.RESPONSES[rng.integer(3)]
    p1.updateChange(cell, x, resp, 'fixed_sub')
    p2.updateChangeAt(cell, x, resp, 'fixed_sub')
    if (i % 7 === 0) { p1.updateNoChange(true); p2.updateNoChange(true) }
  }
  sameArray(p1.engine.logL[0], p2.engine.logL[0], 'speeding log L')
  sameArray(p1.engine.logL[1], p2.engine.logL[1], 'slowing log L')
  assert.deepStrictEqual(p1.cells.speeding.history, p2.cells.speeding.history)
  assert.deepStrictEqual(p1.cells.slowing.history, p2.cells.slowing.history)
})

test('the posteriors after on-grid answers through either path have identical summaries', () => {
  const cfg = makeConfig({ partB: true }).engine
  const p1 = new A.SDTProcedure(cfg), p2 = new A.SDTProcedure(cfg)
  const rng = A.makeRng(777), grid = Array.from(p1.stim_grid)
  for (let i = 0; i < 30; i++) {
    const cell = A.CELLS[i % 2], x = grid[rng.integer(grid.length)], resp = A.RESPONSES[rng.integer(3)]
    p1.updateChange(cell, x, resp, i % 3 ? 'infogain' : 'fixed_sub')
    p2.updateChangeAt(cell, x, resp, i % 3 ? 'infogain' : 'fixed_sub')
    if (i % 4 === 0) { const fa = rng.random() < 0.3; p1.updateNoChange(fa); p2.updateNoChange(fa) }
  }
  assert.equal(JSON.stringify([p1.summary('speeding'), p1.summary('slowing'), p1.sessionFlags()]),
    JSON.stringify([p2.summary('speeding'), p2.summary('slowing'), p2.sessionFlags()]))
})

// The simulation driver's offGridUpdate (12_two_part_sim/sim_core.mjs, 2026-11-29), copied as an independent
// reference for an OFF-grid size: it adds log L of the answer at x to the engine's array with Spec.logLikRow's
// arithmetic, computing Phi inline. The engine's own off-grid update must give the same array.
function driverOffGridUpdate(proc, cell, x, response) {
  const clip = v => (v < 1e-12 ? 1e-12 : (v > 1 ? 1 : v))
  const k = A.CELLS.indexOf(cell), sp = proc.specs[k], cat = A.responseCategory(cell, response)
  const outcome = sp.cats === 3 ? cat : (cat === 1 ? 1 : 0)
  const { A: NA, M, B, C: NC, L, J } = sp, lg = proc.engine.logL[k], one = 1
  for (let ia = 0; ia < NA; ia++) for (let ib = 0; ib < B; ib++) {
    const dp = Math.pow(x / sp.a[ia], sp.b[ib])
    for (let ic = 0; ic < NC; ic++) {
      const fP = E.ndtr(dp - sp.cGrid[ic]), fN = E.ndtr(-dp - sp.cGrid[ic])
      for (let im = 0; im < M; im++) {
        const mu = sp.muGrid[im], own = (ia * M + im) * B + ib
        for (let il = 0; il < L; il++) {
          const lam = sp.lamGrid[il]
          const pcor = (one - mu) * ((one - lam) * fP + lam / 3)
          const pwrong = (one - mu) * ((one - lam) * fN + lam / 3)
          const psame = one - pcor - pwrong
          const l0 = clip(pcor), l1 = clip(psame), l2 = clip(pwrong), sum = l0 + l1 + l2
          lg[own * J + ic * L + il] += Math.log(outcome === 0 ? l0 / sum : (outcome === 1 ? l1 / sum : l2 / sum))
        }
      }
    }
  }
  proc.engine._lse[k] = null
  proc._record(cell, x, response, 'fixed_supra')
}

test('off the grid (ln 1.5): the engine update equals the simulation driver\'s, bit for bit', () => {
  const cfg = makeConfig({ partB: true }).engine
  const p1 = new A.SDTProcedure(cfg), p2 = new A.SDTProcedure(cfg)
  const grid = Array.from(p1.stim_grid)
  assert.ok(!grid.some(v => Math.abs(v - LN_1_5) <= 1e-9), 'ln 1.5 is not a grid value')
  assert.throws(() => p1.updateChange('slowing', LN_1_5, 'slowed', 'fixed_supra'), /not on the stimulus grid/, 'the grid update still refuses it')
  for (const [cell, resp] of [['slowing', 'slowed'], ['speeding', 'same'], ['speeding', 'sped_up'], ['slowing', 'sped_up']]) {
    p1.updateChangeAt(cell, LN_1_5, resp, 'fixed_supra')
    driverOffGridUpdate(p2, cell, LN_1_5, resp)
  }
  sameArray(p1.engine.logL[0], p2.engine.logL[0], 'speeding log L')
  sameArray(p1.engine.logL[1], p2.engine.logL[1], 'slowing log L')
  assert.equal(JSON.stringify(p1.summary('slowing')), JSON.stringify(p2.summary('slowing')))
})

test('updateChangeAt refuses what updateChange refuses (placement, size) and sizes past the safe range', () => {
  const p = new A.SDTProcedure(makeConfig({ partB: true }).engine)
  assert.throws(() => p.updateChangeAt('slowing', LN_1_5, 'slowed', 'catch'), /must not update/)
  assert.throws(() => p.updateChangeAt('slowing', 0, 'slowed', 'fixed_supra'), /magnitude > 0/)
  assert.throws(() => p.updateChangeAt('slowing', Math.log(2.5), 'slowed', 'fixed_supra'), /safe range/)
  assert.throws(() => p.updateChangeAt('sideways', LN_1_5, 'slowed', 'fixed_supra'), /Unknown cell/)
})

// ── AdaptiveSession.partBTrial and the controller message ──
const answer = t => (t.cell === 'speeding' ? 'sped_up' : t.cell === 'slowing' ? 'slowed' : 'same')
function finishPartA(sess) {
  for (let t = sess.nextTrial(); t; t = sess.nextTrial()) sess.recordResponse(t, answer(t))
}

test('partBTrial: refused while the adaptive trials run; afterwards threshold, large and no-change trials', () => {
  const cfg = makeConfig({ partB: true, demo: true }).engine
  const sess = new A.AdaptiveSession(cfg, A.makeRng(5))
  assert.throws(() => sess.partBTrial({ kind: 'threshold', cell: 'speeding' }), /only after the adaptive trials/)
  finishPartA(sess)
  assert.equal(sess.nextTrial(), null)
  const n0 = sess.trial_index
  const thr = sess.partBTrial({ kind: 'threshold', cell: 'slowing' })
  assert.equal(thr.trial_index, n0 + 1)
  assert.equal(thr.placement, 'fixed_sub')
  assert.equal(thr.target_dprime, 1.5, 'the target is part_b.target_dprime, through placement.sub_target_dprime')
  assert.ok(Array.from(sess.proc.stim_grid).includes(thr.magnitude), 'a threshold-level size is on the grid')
  const S = sess.proc.summary('slowing')
  assert.equal(thr.requested_magnitude, Math.exp(S.ln_alpha.mean + Math.log(1.5) / Math.exp(S.ln_slope.mean)), "the engine's own fixed-d' rule")
  const before = Float64Array.from(sess.proc.engine.logL[1])
  sess.recordResponse(thr, 'slowed')
  assert.notDeepStrictEqual(Array.from(sess.proc.engine.logL[1]), Array.from(before))
  const big = sess.partBTrial({ kind: 'large', cell: 'speeding', magnitude: LN_1_5 })
  assert.deepStrictEqual([big.placement, big.off_grid, big.magnitude, big.clamped, big.target_dprime], ['fixed_supra', true, LN_1_5, false, null])
  assert.equal(big.changed_pulse_s, 4 / 1.5)
  const sc = sess.recordResponse(big, 'sped_up')
  assert.equal(sc.posterior_update, 'change')
  assert.equal(sess.proc.cells.speeding.history.at(-1)[0], LN_1_5)
  const nc = sess.partBTrial({ kind: 'no_change' })
  assert.deepStrictEqual([nc.cell, nc.placement, nc.is_change, nc.magnitude], ['no_change', 'no_change', false, 0])
  assert.equal(sess.recordResponse(nc, 'same').posterior_update, 'criterion_only')
  assert.equal(sess.readout().n_trials_total, n0 + 3)
  assert.throws(() => sess.partBTrial({ kind: 'sideways' }), /kind/)
  assert.throws(() => sess.partBTrial({ kind: 'threshold', cell: 'no_change' }), /unknown cell/)
})

test('an unanswered Part B trial updates nothing, as any unanswered trial', () => {
  const cfg = makeConfig({ partB: true, demo: true }).engine
  const sess = new A.AdaptiveSession(cfg, A.makeRng(8))
  finishPartA(sess)
  const before = [Float64Array.from(sess.proc.engine.logL[0]), Float64Array.from(sess.proc.engine.logL[1])]
  const big = sess.partBTrial({ kind: 'large', cell: 'slowing', magnitude: LN_1_5 })
  const sc = sess.recordResponse(big, null)
  assert.equal(sc.posterior_update, 'none')
  sameArray(sess.proc.engine.logL[0], before[0], 'speeding')
  sameArray(sess.proc.engine.logL[1], before[1], 'slowing')
})

test("the controller's part_b_trial: after the last adaptive trial, answered with respond", () => {
  const cfg = makeConfig({ partB: true, demo: true }).engine
  const h = A.makeController(() => 0)
  let r = h({ type: 'init', cfg, seed: 3 })
  assert.throws(() => h({ type: 'part_b_trial', item: { kind: 'no_change' } }), /unanswered/)
  let t = r.trial
  while (t) { r = h({ type: 'respond', trial_index: t.trial_index, response: answer(t) }); t = r.next_trial }
  assert.equal(r.finished, true)
  const b = h({ type: 'part_b_trial', item: { kind: 'large', cell: 'slowing', magnitude: LN_1_5 } })
  assert.equal(b.type, 'trial')
  assert.equal(b.trial.off_grid, true)
  assert.throws(() => h({ type: 'part_b_trial', item: { kind: 'no_change' } }), /unanswered/, 'one Part B trial at a time')
  const res = h({ type: 'respond', trial_index: b.trial.trial_index, response: 'slowed' })
  assert.equal(res.next_trial, null)
  assert.equal(res.scoring.posterior_update, 'change')
  assert.equal(h({ type: 'readout' }).readout.cells.slowing.n_fixed_supra, 1)
})
