// ── BCAT threshold: which arm and which version a run is ───────────────────
//
// Pure and node-testable (options.test.mjs).
//
// In a study the arm comes ONLY from the assignment slot `bcat_arm`, drawn and balanced by the server
// (website.md section 28; PLAN.md section 5). With no valid value the step fails closed: it shows an error
// and never picks an arm itself. Nothing in a study run reads the URL: no arm, no demo, no simulation.
//
// In a preview (the Task Library's no-save player, website.md section 25a, or the dev route) the URL may set
// them:  ?arm=vision|touch|breath|vision_hold   &demo=1 (about 9 trials)   &simulate=1 (a simulated observer, no display)
//        &practice=0 (skip the practice)   &limit_s=N (a time limit of N seconds instead of 60 minutes)
//        &sim=fail_practice|fail_practice_once|timeout (with simulate=1: simulate.js's SIM_SCENARIOS).
// A share link with the short version on (quick_demo) counts as demo=1. No seed parameter exists: every run
// draws its own (records.js, newSeed).
//
// Part B (Stage R). In a study it is on only when the step is given it (the `partB` prop; Stage D decides where the
// study sets it), and with a counterbalanced rating order the starting order comes ONLY from the assignment slot
// `bcat_rating_order` ('rating_first' or 'detection_first'), drawn and balanced by the server like the arm. With no
// valid value the step fails closed, as with no arm. A preview may set it from the URL:
//   &part_b=1 (Part B on)   &rating_scale=line|points   &rating_order=counterbalanced|rating_first|detection_first
//   &start_order=rating_first|detection_first (else drawn from the seed)
// and a simulated run (a preview's, or the admin runner's ?sim=1) draws it from the seed when no assignment is there.

import { ARMS } from './keysGate.js'
import { RATING_ORDERS, startOrderFromSeed } from './partB.js'
import { describeStepSetting } from './stepSettings.js'

export const ARM_SLOT = 'bcat_arm'
export const RATING_ORDER_SLOT = 'bcat_rating_order'

/** The assigned starting rating order, or null. */
export function ratingOrderFromAssignments(assignments) {
  const v = assignments && typeof assignments === 'object' ? assignments[RATING_ORDER_SLOT] : undefined
  return RATING_ORDERS.includes(v) ? v : null
}

/**
 * Part B's starting rating order for a run, and where it came from (recorded on the run).
 *   fixed order (rating_first / detection_first in every block)   { order: null, source: 'fixed' }
 *   real study step                                                the assignment, or { error: 'no_rating_order' } (fail closed)
 *   simulated study run (admin ?sim=1)                             the assignment if there is one, else the seed
 *   preview                                                        the URL's start_order, else the seed
 * @returns {{ order: string|null, source: 'assignment'|'seed'|'url'|'fixed' } | { error: 'no_rating_order' }}
 */
export function partBStartOrder({ cfg, studyMode, simulated = false, assignments = null, seed, previewStart = null }) {
  if (!cfg.part_b) return { order: null, source: null }
  if (cfg.part_b.rating_order !== 'counterbalanced') return { order: null, source: 'fixed' }
  const assigned = ratingOrderFromAssignments(assignments)
  if (studyMode) {
    if (assigned) return { order: assigned, source: 'assignment' }
    if (!simulated) return { error: 'no_rating_order' }
    return { order: startOrderFromSeed(seed), source: 'seed' }
  }
  if (RATING_ORDERS.includes(previewStart)) return { order: previewStart, source: 'url' }
  return { order: startOrderFromSeed(seed), source: 'seed' }
}

/** The study arm from the step's assignments, or null (then the step must not start). */
export function armFromAssignments(assignments) {
  const v = assignments && typeof assignments === 'object' ? assignments[ARM_SLOT] : undefined
  return ARMS.includes(v) ? v : null
}

/** Preview options from a query string. `quickDemo`: the preview player's short-version switch. */
export function previewOptions(search, { quickDemo = false } = {}) {
  const q = new URLSearchParams(search || '')
  const arm = ARMS.includes(q.get('arm')) ? q.get('arm') : null
  const limit = Number(q.get('limit_s'))
  return {
    arm,
    demo: quickDemo || q.get('demo') === '1',
    simulate: q.get('simulate') === '1',
    practice: q.get('practice') !== '0',
    limitS: q.has('limit_s') && Number.isFinite(limit) && limit > 0 ? limit : null,
    sim: SIM_NAMES.includes(q.get('sim')) ? q.get('sim') : null,
    // Part B keys only when asked for, so a preview without them is described exactly as before
    ...(q.get('part_b') === '1' ? { partB: previewPartB(q) } : {}),
    ...(RATING_ORDERS.includes(q.get('start_order')) ? { startOrder: q.get('start_order') } : {}),
  }
}

// A preview's Part B settings from the URL (only the scale and the order rule; the rest are the defaults).
function previewPartB(q) {
  const out = {}
  if (['line', 'points'].includes(q.get('rating_scale'))) out.rating = { scale: q.get('rating_scale') }
  if (['counterbalanced', 'rating_first', 'detection_first'].includes(q.get('rating_order'))) out.rating_order = q.get('rating_order')
  return Object.keys(out).length ? out : true
}

const SIM_NAMES = ['fail_practice', 'fail_practice_once', 'timeout']

/**
 * What a mounted step runs.
 * stepSetting (stepSettings.js; null for the plain step): an arm outside its `arms` fails closed in a study, as no arm
 * does; in a preview such an arm from the URL is dropped (the chooser offers the setting's arms), and the URL's Part B
 * keys are ignored, because the setting decides Part B.
 * @returns {{ arm, demo, simulate, practice } | { chooser: true, demo, simulate, practice } | { error: 'no_arm' }}
 */
export function initialChoice({ studyMode, preview, assignments, search, quickDemo, stepSetting = null }) {
  if (studyMode) {
    const arm = armFromAssignments(assignments)
    if (arm && stepSetting && !stepSetting.arms.includes(arm)) return { error: 'no_arm' }
    return arm ? { arm, demo: false, simulate: false, practice: true, limitS: null, sim: null } : { error: 'no_arm' }
  }
  if (preview) {
    let o = previewOptions(search, { quickDemo })
    if (stepSetting) {
      o = { ...o, arm: stepSetting.arms.includes(o.arm) ? o.arm : null }
      delete o.partB
    }
    return o.arm ? o : { ...o, chooser: true }
  }
  return { error: 'no_arm' }   // neither a study step nor a no-save preview: refuse rather than guess
}

/**
 * makeConfig's options for a run (BcatThreshold.jsx). Without a step setting, Part B comes from the `partB` prop, or in
 * a preview from the URL or the chooser (choice.partB) first; with one, from the setting alone, and the setting is
 * recorded (config.step_setting). With neither, the options name no Part B and no setting: the Stage C config.
 * A preview's short demo of a setting keeps the setting's rating and order rule but takes the demo's counts (config.js
 * DEMO_PART_B), as the demo shortens Part A; every other run of a setting has its counts exactly.
 */
export function runConfigOptions({ mode, preview, choice, partB = null, stepSetting = null }) {
  const demo = !!(preview && choice.demo)
  const b = stepSetting
    ? (demo ? { rating_order: stepSetting.partB.rating_order, rating: stepSetting.partB.rating } : stepSetting.partB)
    : preview ? choice.partB ?? partB : partB
  return {
    mode, demo: preview && choice.demo, practice: choice.practice !== false,
    // the time limit: a preview's ?limit_s first, then the study's step setting (stepSettings.js), else config.js's
    ...(preview && choice.limitS ? { maxTotalMs: choice.limitS * 1000 } : stepSetting?.maxTotalMs ? { maxTotalMs: stepSetting.maxTotalMs } : {}),
    ...(b ? { partB: b } : {}),
    ...(stepSetting ? { stepSetting: describeStepSetting(stepSetting) } : {}),
  }
}
