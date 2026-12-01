// ── BCAT threshold task: all settings in one object ───────────────────────
//
// Pure and node-testable. makeConfig() returns a fresh copy; nothing here is mutated at run time.
//
// `engine` is the adaptive procedure's configuration, key for key as 6_online_pilot/js/config.js and the
// approved 4_task_prototype/bcat_threshold_config.yaml (model `sdt`, 2026-11-11). It is what the engine
// worker's `init` message takes. The two modes differ only where the source builds differed:
//
//   mode     change trials per direction   catch trials (4 slowing trials at 8-s pulses, data only)
//   online   30                            on   (the online pilot build)
//   lab      40                            off  (the YAML default)
//
// Both are switchable (changeTrialsPerDirection, catchTrials). Belt recording and Biopac triggers are a
// later stage (PLAN.md stage F); `mode` is the switch they will hang from.

import { validateConfig, deepCopy, deepMerge, safeMaxMagnitude, VERSION as PORT_VERSION } from './engine/adaptive.js'
import { RATING_DEFAULTS } from './texts.js'
import { PLATFORMS } from './stepSettings.js'

/** Recorded with every run. Bump the suffix whenever anything in engine/ changes what a session does. */
export const ENGINE_VERSION = `sdt-${PORT_VERSION}+radlab.1`

// JSON with object keys in sorted order at every level, so equal configs give equal text whatever order their
// keys were written in. Values follow JSON (undefined object members are left out, as JSON.stringify does).
function canonicalJson(v) {
  if (v === null || typeof v !== 'object') {
    if (typeof v === 'number' && !Number.isFinite(v)) throw new TypeError(`configHash: ${v} cannot be hashed`)
    if (typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint' || v === undefined) throw new TypeError(`configHash: a ${typeof v} cannot be hashed`)
    return JSON.stringify(v)
  }
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return '[' + Array.from(v, canonicalJson).join(',') + ']'
  const keys = Object.keys(v).filter(k => v[k] !== undefined).sort()
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalJson(v[k])).join(',') + '}'
}

/**
 * A deterministic fingerprint of a config snapshot: 64-bit FNV-1a over the UTF-8 bytes of its canonical JSON
 * (keys sorted), as 'fnv1a64:' + 16 hex digits. Synchronous and identical in node and browsers (TextEncoder and
 * BigInt). Not a security hash: it detects a config that differs from the stored one, it does not resist forgery.
 * replay() checks configHash(cfg.engine), the engine config it is given, so store that one with the run.
 */
export function configHash(cfg) {
  const bytes = new TextEncoder().encode(canonicalJson(cfg))
  let h = 0xcbf29ce484222325n
  const PRIME = 0x100000001b3n, MASK = 0xffffffffffffffffn
  for (const b of bytes) h = ((h ^ BigInt(b)) * PRIME) & MASK
  return 'fnv1a64:' + h.toString(16).padStart(16, '0')
}

export const MODES = {
  online: { change_trials_per_cell: 30, catch_trials_enabled: true },
  lab:    { change_trials_per_cell: 40, catch_trials_enabled: false },
}

// The approved `sdt` configuration (6_online_pilot/js/config.js, sections model to sdt).
const LN_1_5 = Math.log(1.5)

const ENGINE = {
  model: 'sdt',
  stimulus: {
    baseline_pulse_s: 4.0,      // one pulse = grow (inhale) + shrink (exhale); 4 s = 15 breaths/min
    n_lead_in_pulses: 0,        // no lead-in: two pulses at baseline, then two changed (Norm, 2026-11-12)
    n_pulses: 4,                // the trial's pulses
    change_after_pulse: 2,      // pulses 1-2 at baseline, 3-4 changed (abrupt)
    min_pulse_s: 2.0,
    max_pulse_s: 8.0,
  },
  design: {
    no_change_rate: 0.25,       // share of ALL trials with no change (they update only criterion and lapse)
    block_change_trials_per_cell: 3,
    after_cell_stops: 'drop',
    catch_trials: { enabled: true, cell: 'slowing', n_trials: 4, magnitude: 'ln2' },   // enabled: set by mode
  },
  stopping: {
    change_trials_per_cell: 30, // set by mode
    precision_rule: { enabled: false, max_sd_ln_threshold: 0.20, min_change_trials_per_cell: 15, max_change_trials_per_cell: 80 },
  },
  placement: {
    reserved_every: 3, reserved_after: 4, sub_target_dprime: 0.5, supra_target_dprime: 3.0,
    yesno_sub_factor: 0.5, yesno_supra_factor: 2.0,
  },
  sdt: {
    likelihood_categories: 3,
    separate_slopes: true,
    stim_grid: { geomspace: [0.01, 'ln2', 24] },
    alpha_grid: { geomspace: [0.02, 1.5, 40] },
    alpha_prior: { median: 0.2, log_sd: 1.0 },
    beta_grid: [0.4, 0.5, 0.6, 0.8, 1.0, 1.25, 1.6, 2.0, 2.5, 3.2, 4.0],
    beta_prior: { median: 1.2, log_sd: 0.6 },
    criterion_grid: { linspace: [0.0, 4.0, 17] },
    criterion_prior: { mean: 1.2, sd: 0.7 },
    lapse_grid: [0.0, 0.03, 0.06, 0.10, 0.15, 0.25, 0.40, 0.60, 0.80],
    lapse_prior: { logit_normal: { median: 0.049, logit_sd: 2.3 } },
    miss: {
      speeding: { grid: [0.0], prior_weights: [1] },
      slowing: { grid: [0.0, 0.1, 0.2, 0.3, 0.4], prior_weights: [12, 1, 1, 1, 1] },
    },
    threshold_dprime: 2.0,
    secondary_dprime: 1.0,
    n_best: 1,
    credible_interval: 0.95,
    quality_flag: { lapse_at_least: 0.25, probability_above: 0.5 },
  },
}

// The source build's ?demo=1: 3 change trials per direction and 1 catch trial (about 9 trials).
const DEMO_OVERRIDES = { stopping: { change_trials_per_cell: 3 }, design: { catch_trials: { n_trials: 1 } } }

const BASE = {
  timing: {
    fixation_ms: 1500,          // still circle at its smallest size before the first pulse (decision 9.2)
  },
  display: {
    circle_min_size: 0.1,       // diameter as a fraction of the window height, as the source build
    circle_max_size: 0.3,
  },
  keys: {
    // Pacer keys (touch and breath arms): hold W while the circle grows, S while it shrinks. Matched by the
    // character typed, with the physical key as the fallback (an AZERTY board's W and S still work).
    grow:   { key: 'w', code: 'KeyW', label: 'W' },
    shrink: { key: 's', code: 'KeyS', label: 'S' },
    answers: { slowed: 'ArrowLeft', same: 'ArrowUp', sped_up: 'ArrowRight' },
  },
  keyLog: {
    min_hold_ms: 300,           // a hold shorter than this is a slip (Kite's MIN_HOLD_MS)
    merge_gap_ms: 300,          // a release shorter than this between two same-key holds is merged (Kite's MERGE_GAP_MS)
    onset_window_frac: 0.5,     // a hold scores against a half-pulse if it starts within ± this share of the half
  },
  practice: {
    enabled: true,
    feedback: true,             // after each practice trial, say what the circle did
    // ln 1.5: 4-s pulses become 2.67 s or 6 s. Was ln 2 (2 s or 8 s), which Norm found excessive (2026-11-12).
    // One practice set is these three trials; the gate below may ask for another set.
    trials: [{ cell: 'speeding', magnitude: LN_1_5 }, { cell: 'slowing', magnitude: LN_1_5 }, { cell: 'no_change' }],
    // The practice gate (sessionRules.js; Norm, 2026-11-19, ruling 12), touch and breath arms only: after each set,
    // the mean coverage of the last `window` assessed practice trials must be at least compliance.min_coverage
    // (the exclusion criterion; that value is the one threshold, it is not repeated here). Not met: the arm's key
    // instruction again and another set, up to `max_sets` sets; then the session ends.
    gate: {
      enabled: true,
      window: 3,                // assessed practice trials in the moving window (older ones drop out)
      max_sets: 3,              // sets of practice before the session ends unpassed
    },
  },
  // The session's own rules (sessionRules.js; Norm, 2026-11-19, rulings 5 and 10). Outside `engine`.
  session: {
    break_at_half: true,        // one break after half the planned main trials (the trial plan's count, rounded)
    max_total_ms: 60 * 60 * 1000,   // from the first practice trial's start; past it no new trial starts
  },
  // Compliance reminders (compliance.js; Norm, 2026-11-12). Outside `engine`: they never change what the engine
  // is told, and configHash(cfg.engine) does not include them. Compliance is scored and recorded on every
  // trial whatever `reminders` says; `reminders` switches only what is shown.
  compliance: {
    reminders: true,            // show the fixation line and the page reminder
    min_coverage: 0.5,          // touch, breath: a trial is non-compliant below this share of the pulses covered by the right key
    vision_min_press_ms: 0,     // vision: a W or S press during the pulses of at least this length is non-compliant (0: any press)
    page_after: 3,              // this many non-compliant trials in a row bring the page reminder before the next trial
  },
  // The mid-session exclusion flag (sessionRules.js; Norm, 2026-11-19, ruling 8): a moving average over the last
  // `moving_window` assessed main trials. Touch and breath: mean coverage, flagged below compliance.min_coverage
  // (the one threshold). Vision: the share of those trials with any W or S press, recorded with no threshold. A
  // flag only: it never stops the session. Outside `engine`.
  exclusion: {
    moving_window: 10,
  },
  // Full screen (fullscreen.js; the test build's online.require_fullscreen; Norm, 2026-11-12). Outside `engine`:
  // configHash(cfg.engine) does not include it. Asked for in both modes; a browser that cannot or will not go
  // full screen runs the task windowed, and the run records why.
  fullscreen: {
    enabled: true,
  },
}

// The demo's shorter non-engine settings: a moving window that fills within its 9 or so trials. The break (at
// half the demo's own plan) and the practice gate (sets of the same three trials) need nothing shorter.
const DEMO_BASE = { exclusion: { moving_window: 3 } }

// ── Part B, the rating trials (Stage R; Norm, 2026-11-29) ────────────────────
//
// The standard session becomes two parts: Part A, the threshold trials above (detection only), then Part B, blocks
// of rating trials: each trial has the detection question and one rating, and the engine goes on learning from
// every detection answer (partB.js, session.js). OFF by default: with Part B off makeConfig() returns exactly the
// Stage C object, with no `part_b` key at all, so configHash(cfg.engine), every row and every replay are Stage C's.
//
// Switched on with makeConfig({ partB: true }) (these defaults) or makeConfig({ partB: { ...settings } }). It sits
// outside `engine`, but three engine settings change when it is on, so configHash(cfg.engine) does too:
//   placement.reserved_every    null (no reserved d' 0.5 / 3 trials in Part A, as simulated in 12_two_part_sim)
//   placement.sub_target_dprime part_b.target_dprime: Part B's threshold-level trials are sized by the engine's own
//                               fixed-d' rule (nextMagnitude 'fixed_sub'), unused in Part A once reserved_every is null
//   stopping.change_trials_per_cell  part_b.part_a_change_trials_per_direction (16) unless changeTrialsPerDirection
//                               is given (16, 20 and 24 were simulated); the demo keeps its 3
// Counts: n_no_change no-change trials, and n_threshold_per_direction and n_large_per_direction trials of each
// direction, over n_blocks blocks (partB.js says how they are spread). The default is the 48-trial version (6 blocks,
// 12 / 9 / 9); the 32-trial version is { n_blocks: 4, n_no_change: 8, n_threshold_per_direction: 6, n_large_per_direction: 6 }.
// large_ratio: the large trials' changed pulse is baseline x ratio (slowing) or / ratio (speeding): 1.5 makes the
// 4-s pulse 6 s or 2.67 s. Off the engine's stimulus grid (engine.js, logLikRowAt).
// rating_order: 'counterbalanced' (blocks ABBA or BAAB; the starting order is the assignment slot
// bcat_rating_order in a study, the seed in a preview or a simulated run), 'rating_first' or 'detection_first'.
// rating: the question and end labels (texts.js RATING_DEFAULTS, draft wording) and the scale ('line': 0 to line_max,
// click or drag, then confirm; 'points': n_points numbered points, click one, then confirm). No default value.
// practice: two practice rating trials after the page between the parts, one in each order (both in the one order
// when it is fixed), at practice_ratio; none when cfg.practice.enabled is false.
// Defaults (Norm, 2026-11-29, revised the same day): Part A 16 change trials per direction, Part B the 48-trial version.
export const PART_B_DEFAULTS = Object.freeze({
  part_a_change_trials_per_direction: 16,
  n_blocks: 6,
  n_no_change: 12,
  n_threshold_per_direction: 9,
  n_large_per_direction: 9,
  target_dprime: 1.5,
  large_ratio: 1.5,
  rating_order: 'counterbalanced',
  practice: true,
  practice_ratio: 1.5,
  rating: Object.freeze({ ...RATING_DEFAULTS, scale: 'line', line_max: 100, n_points: 6 }),
})
// Optional rating settings, with no default (so a Part B without them records exactly what it did before):
//   higher_is  which end a high value means, as a word: label_high in lower case (Stage E; the pool setting records
//              'alert'). Checked against label_high, so the recorded direction cannot disagree with the screen.
export const OPTIONAL_RATING_SETTINGS = Object.freeze(['higher_is'])
export const RATING_ORDER_SETTINGS = Object.freeze(['counterbalanced', 'rating_first', 'detection_first'])
export const RATING_SCALES = Object.freeze(['line', 'points'])

// The demo's Part B: two blocks of three trials, each one no-change, one threshold-level and one large trial
// (partB.js spreads the directions: speeding threshold-level and slowing large in one block, the reverse in the other).
const DEMO_PART_B = { n_blocks: 2, n_no_change: 2, n_threshold_per_direction: 1, n_large_per_direction: 1 }

const isWhole = (v, min = 0) => Number.isInteger(v) && v >= min

/** The Part B settings for opts.partB (true, or an object of settings), or null when it is off. Throws on a bad one. */
export function resolvePartB(option, { demo = false } = {}) {
  if (option === undefined || option === null || option === false) return null
  if (option !== true && (typeof option !== 'object' || Array.isArray(option))) throw new Error('partB must be true, false or an object of settings.')
  const over = option === true ? {} : option
  for (const k of Object.keys(over)) if (!(k in PART_B_DEFAULTS)) throw new Error(`partB: unknown setting ${k}`)
  if (over.rating !== undefined) for (const k of Object.keys(over.rating || {})) if (!(k in PART_B_DEFAULTS.rating) && !OPTIONAL_RATING_SETTINGS.includes(k)) throw new Error(`partB.rating: unknown setting ${k}`)
  let pb = deepMerge(deepCopy(PART_B_DEFAULTS), demo ? DEMO_PART_B : {})
  pb = deepMerge(pb, over)
  return pb
}

/** Checks the Part B settings against the engine config they will run with. Throws on anything that cannot run. */
export function validatePartB(pb, engine) {
  if (!isWhole(pb.part_a_change_trials_per_direction, 1)) throw new Error('part_b.part_a_change_trials_per_direction must be a whole number >= 1.')
  if (!isWhole(pb.n_blocks, 1)) throw new Error('part_b.n_blocks must be a whole number >= 1.')
  for (const k of ['n_no_change', 'n_threshold_per_direction', 'n_large_per_direction']) if (!isWhole(pb[k])) throw new Error(`part_b.${k} must be a whole number >= 0.`)
  if (pb.n_no_change + 2 * (pb.n_threshold_per_direction + pb.n_large_per_direction) < pb.n_blocks) throw new Error('part_b: every block needs at least one trial.')
  if (!RATING_ORDER_SETTINGS.includes(pb.rating_order)) throw new Error(`part_b.rating_order must be one of ${RATING_ORDER_SETTINGS.join(', ')}.`)
  if (pb.rating_order === 'counterbalanced' && pb.n_blocks % 2 !== 0) throw new Error('part_b: a counterbalanced rating order needs an even number of blocks.')
  if (!(pb.target_dprime > 0 && pb.target_dprime < engine.placement.supra_target_dprime)) throw new Error('part_b.target_dprime must be > 0 and below placement.supra_target_dprime.')
  const safe = safeMaxMagnitude(engine.stimulus)
  for (const k of ['large_ratio', 'practice_ratio']) {
    if (!(pb[k] > 1) || Math.log(pb[k]) > safe + 1e-12) throw new Error(`part_b.${k} must be > 1 and keep the pulse within ${engine.stimulus.min_pulse_s} to ${engine.stimulus.max_pulse_s} s.`)
  }
  if (typeof pb.practice !== 'boolean') throw new Error('part_b.practice must be true or false.')
  const r = pb.rating
  for (const k of ['question', 'label_low', 'label_high', 'about']) if (typeof r[k] !== 'string' || !r[k].trim()) throw new Error(`part_b.rating.${k} must be a text.`)
  if (!RATING_SCALES.includes(r.scale)) throw new Error(`part_b.rating.scale must be one of ${RATING_SCALES.join(', ')}.`)
  if ('higher_is' in r && r.higher_is !== r.label_high.trim().toLowerCase()) throw new Error('part_b.rating.higher_is must be label_high in lower case.')
  if (!(Number.isFinite(r.line_max) && r.line_max > 0)) throw new Error('part_b.rating.line_max must be > 0.')
  if (!isWhole(r.n_points, 2) || r.n_points > 11) throw new Error('part_b.rating.n_points must be a whole number from 2 to 11.')
  return pb
}

const STEP_ARMS = ['vision', 'touch', 'breath', 'vision_hold']   // keysGate.js ARMS

/**
 * The step setting a study step was given (stepSettings.js describeStepSetting), checked, as the run records it in
 * config.step_setting. Absent (null/undefined) for the plain step, which then has no `step_setting` key at all.
 */
export function validateStepSetting(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Error('stepSetting must be an object.')
  for (const k of Object.keys(s)) if (!['slug', 'name', 'platform', 'arms'].includes(k)) throw new Error(`stepSetting: unknown key ${k}`)
  for (const k of ['slug', 'name']) if (typeof s[k] !== 'string' || !s[k]) throw new Error(`stepSetting.${k} must be a text.`)
  if (!PLATFORMS.includes(s.platform)) throw new Error(`stepSetting.platform must be one of ${PLATFORMS.join(', ')}.`)
  if (!Array.isArray(s.arms) || !s.arms.length || s.arms.some(a => !STEP_ARMS.includes(a)) || new Set(s.arms).size !== s.arms.length) {
    throw new Error(`stepSetting.arms must be distinct arms from ${STEP_ARMS.join(', ')}.`)
  }
  return { slug: s.slug, name: s.name, platform: s.platform, arms: [...s.arms] }
}

/**
 * makeConfig, but a bad option (an unknown `mode` prop, say) comes back as { error } for the step's error screen
 * instead of throwing where nothing catches it (review item 10).
 * @returns {{ cfg: object } | { error: Error }}
 */
export function tryMakeConfig(opts) {
  try { return { cfg: makeConfig(opts) } } catch (error) { return { error } }
}

/**
 * @param {{ mode?: 'online'|'lab', demo?: boolean, catchTrials?: boolean, changeTrialsPerDirection?: number,
 *           practice?: boolean, fixationMs?: number, reminders?: boolean, fullscreen?: boolean,
 *           maxTotalMs?: number|null, practiceGate?: boolean, breakAtHalf?: boolean, movingWindow?: number,
 *           partB?: boolean|object, stepSetting?: object|null }} [opts]
 *   maxTotalMs: null switches the time limit off (tests only)
 *   partB: off by default (no `part_b` key); true or an object of settings switches Part B on (PART_B_DEFAULTS)
 *   stepSetting: the step setting the study step was given (stepSettings.js), recorded as `step_setting`; outside
 *     `engine`, so it never changes the config hash. Absent: no `step_setting` key (the Stage C object).
 */
export function makeConfig(opts = {}) {
  const mode = opts.mode === undefined ? 'online' : opts.mode
  if (!Object.prototype.hasOwnProperty.call(MODES, mode)) throw new Error(`Unknown mode ${JSON.stringify(mode)}: use 'online' or 'lab'.`)
  const m = MODES[mode]
  let engine = deepCopy(ENGINE)
  engine.stopping.change_trials_per_cell = m.change_trials_per_cell
  engine.design.catch_trials.enabled = m.catch_trials_enabled
  if (opts.demo) engine = deepMerge(engine, DEMO_OVERRIDES)
  if (opts.changeTrialsPerDirection !== undefined) {
    const n = Number(opts.changeTrialsPerDirection)
    if (!Number.isInteger(n) || n < 1) throw new Error('changeTrialsPerDirection must be a whole number >= 1.')
    engine.stopping.change_trials_per_cell = n
  }
  if (opts.catchTrials !== undefined) engine.design.catch_trials.enabled = !!opts.catchTrials
  const partB = resolvePartB(opts.partB, { demo: !!opts.demo })
  if (partB) {
    // the three engine settings Part B changes (see PART_B_DEFAULTS above)
    engine.placement.reserved_every = null
    engine.placement.sub_target_dprime = partB.target_dprime
    if (opts.changeTrialsPerDirection === undefined && !opts.demo) engine.stopping.change_trials_per_cell = partB.part_a_change_trials_per_direction
    partB.part_a_change_trials_per_direction = engine.stopping.change_trials_per_cell   // the snapshot says what ran
    validatePartB(partB, engine)
  }
  validateConfig(engine)

  let cfg = deepCopy(BASE)
  if (opts.demo) cfg = deepMerge(cfg, DEMO_BASE)
  if (opts.practice !== undefined) cfg.practice.enabled = !!opts.practice
  if (opts.practiceGate !== undefined) cfg.practice.gate.enabled = !!opts.practiceGate
  if (opts.breakAtHalf !== undefined) cfg.session.break_at_half = !!opts.breakAtHalf
  if (opts.maxTotalMs !== undefined) {
    const t = opts.maxTotalMs === null ? null : Number(opts.maxTotalMs)
    if (t !== null && !(t > 0)) throw new Error('maxTotalMs must be > 0 (or null for no limit).')
    cfg.session.max_total_ms = t
  }
  if (opts.movingWindow !== undefined) cfg.exclusion.moving_window = Number(opts.movingWindow)
  if (opts.fixationMs !== undefined) {
    const f = Number(opts.fixationMs)
    if (!(f >= 0)) throw new Error('fixationMs must be >= 0.')
    cfg.timing.fixation_ms = f
  }
  if (opts.reminders !== undefined) cfg.compliance.reminders = !!opts.reminders
  if (opts.fullscreen !== undefined) cfg.fullscreen.enabled = !!opts.fullscreen
  const cc = cfg.compliance
  if (!(cc.min_coverage >= 0 && cc.min_coverage <= 1)) throw new Error('compliance.min_coverage must be in [0, 1].')
  if (!Number.isInteger(cc.page_after) || cc.page_after < 1) throw new Error('compliance.page_after must be a whole number >= 1.')
  if (!(cc.vision_min_press_ms >= 0)) throw new Error('compliance.vision_min_press_ms must be >= 0.')
  if (!Number.isInteger(cfg.exclusion.moving_window) || cfg.exclusion.moving_window < 1) throw new Error('exclusion.moving_window must be a whole number >= 1.')
  const pg = cfg.practice.gate
  if (!Number.isInteger(pg.window) || pg.window < 1) throw new Error('practice.gate.window must be a whole number >= 1.')
  if (!Number.isInteger(pg.max_sets) || pg.max_sets < 1) throw new Error('practice.gate.max_sets must be a whole number >= 1.')
  const stepSetting = opts.stepSetting === undefined || opts.stepSetting === null ? null : validateStepSetting(opts.stepSetting)
  return { mode, demo: !!opts.demo, engine_version: ENGINE_VERSION, engine, ...cfg, ...(partB ? { part_b: partB } : {}),
    ...(stepSetting ? { step_setting: stepSetting } : {}) }
}
