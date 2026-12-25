// ── BCAT scanner pilot: settings ────────────────────────────────────────────
//
// The online rehearsal of the BCAT fMRI task (plan: next_fmri_study/online_pilot_design.md, December 2026).
// Two sessions a week apart:
//   session 1  the threshold task, breathing along: 16 speeding, 16 slowing and 16 no-change trials
//   session 2  12 recalibration trials, then three scanner-style runs of 15 trials at ONE fixed change size per
//              direction: two runs breathing along and one watching the circle (its position is counterbalanced)
//
// It lives beside BcatThreshold/ and only imports from it. The live pool study (osf.io/kbe93) runs that code, so
// nothing there may change for this pilot.
//
// The shared modules (pacerClock, trialLoop, compliance, sessionRules, keysGate) read a makeConfig() object, so this
// one starts from makeConfig() and changes only what the pilot does differently.

import { makeConfig } from '../BcatThreshold/config.js'

export const PILOT_VERSION = 'bcat-pilot/1'

/** Everyone is told to answer "same" rather than guess (Norm, 25 December 2026). Saved with every run. */
export const INSTRUCTION = 'strict'
export const CIRCLE_POSITIONS = Object.freeze([1, 2, 3])

export const PILOT = Object.freeze({
  /** share of trials answered in the correct direction that the fixed size aims for */
  target_noticed: 0.5,
  session1: Object.freeze({
    change_trials_per_direction: 16,
    no_change_rate: 1 / 3,            // 16 of 48
    pause_after: Object.freeze([16, 32]),   // main trials shown before each pause page
  }),
  session2: Object.freeze({
    // recalibration: 5 + 5 change trials at the current 50% size, 2 with no change
    recal: Object.freeze({ change_per_direction: 5, no_change: 2 }),
    // how much session 1's answers count beside the new ones (sim/recal_sim.mjs)
    session1_weight: 0.5,
    n_runs: 3,
    per_run: Object.freeze({ threshold_per_direction: 5, no_change: 4, obvious: 1 }),
    // the question comes this long after the pace could change, in every trial, so its timing says nothing
    question_after_change_ms: 14000,
    // unmistakable changes, as pulse ratios: slowing 4 s -> 6.8 s, speeding 4 s -> 2.2 s
    obvious: Object.freeze({ slowing: Math.log(1.7), speeding: Math.log(4 / 2.2) }),
    // a fixed size is kept inside these (|ln ratio|), below the unmistakable ones
    size_min: 0.03,
    size_max: 0.45,
  }),
  /** session 2 opens this many days after session 1 ended (the join link alone would open it at once) */
  min_gap_days: 5,
  /** both sessions: from the first trial's start */
  max_total_ms: 50 * 60 * 1000,
  /** a session ends once more than this many trials were interrupted */
  max_interrupted: 10,
  confidence_keys: Object.freeze(['1', '2', '3', '4']),
})

/** The makeConfig() object the shared modules read, for either session. */
export function pilotConfig({ demo = false } = {}) {
  const cfg = makeConfig({ changeTrialsPerDirection: demo ? 2 : PILOT.session1.change_trials_per_direction })
  cfg.engine.design.no_change_rate = PILOT.session1.no_change_rate
  cfg.engine.design.catch_trials.enabled = false
  cfg.engine.placement.sub_target_dprime = 1.5      // as the pool study's threshold-level trials
  cfg.session.max_total_ms = PILOT.max_total_ms
  cfg.pilot = JSON.parse(JSON.stringify({ version: PILOT_VERSION, demo, ...PILOT }))
  if (demo) {
    cfg.pilot.session1.pause_after = [3]
    cfg.pilot.session2.recal = { change_per_direction: 1, no_change: 1 }
    cfg.pilot.session2.per_run = { threshold_per_direction: 1, no_change: 1, obvious: 1 }
  }
  return cfg
}
