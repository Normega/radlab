// ── BCAT threshold: the settings a study step carries ──────────────────────
//
// Pure and node-testable (stepSettings.test.mjs).
//
// A game step has no per-step config on this site: session_template_nodes holds an activity and nothing else, and
// GameStepWrapper passes every game the same props. The site's way for a game step to differ by study is the
// session-builder entry itself (website.md, Foggy Valleys: "Two session-builder entries ... because a game step has
// no per-step config"): one `activities` row per configuration, its subcategory naming a fixed setting held here in
// code. A study picks the setting by placing that entry in its session template. So:
//
//   game/bcat_threshold          no setting: exactly the Stage C step (Part B off, config hash fnv1a64:64c7ed04da72a6ae)
//   game/bcat_threshold_ab_pool  the two-part BCAT for the participant-pool study (Norm, 2026-12-01): Part A 16 change
//                                trials per direction, then Part B, 48 rating trials in 6 blocks (12 no-change, 9
//                                threshold-level and 9 large per direction), rating order counterbalanced by block with
//                                the starting order from slot bcat_rating_order, the 0-100 line from "Drowsy" to
//                                "Alert" (POOL_RATING below; Stage E); arms breathe along
//                                (`breath`) and watch and hold (`vision_hold`: breathe normally, hold W and S in time
//                                with the circle; Norm, 2026-12-01, Stage E) from slot bcat_arm; the pool's end-page
//                                wording. Stage D's draft listed `vision` (no keys); no study had used the setting, so
//                                Stage E changed it in place (Norm's ruling).
//
// A setting is never changed in place once a study has run it: a new setting is a new entry (a new slug), so a saved
// run always names what it ran. The run records the setting twice over: `config.step_setting` (slug, name, platform,
// arms) and `config.part_b` / the run's `part_b` column (the Part B settings it resolved to, as Stage R records them).
// Its Part B values are written out in full rather than left to PART_B_DEFAULTS, so a later change of the defaults
// cannot change what this study runs; config.test.mjs checks they resolve to the Stage R default hash.
//
//   arms      the arms this study may run. An assigned arm outside the list fails closed, as no arm does.
//   platform  'pool' or 'prolific': which sentence the pages that end the session early close with (texts.js
//             endPage). The pool has no "return your submission", and says the credit is still given.

// The pool study's rating (Norm, 2026-12-01): Bond and Lader's (1974) alert-drowsy line in place of the "awake" wording
// (DESIGN_2026-11-30 D2). ONE place for the question and the two ends. The ends are listed LEFT FIRST: the left end is
// 0 on the line and the right end is line_max (100). Norm has not ruled on the side (Bond and Lader print "Alert" at the
// left); to swap the sides, swap the two words in POOL_RATING_ENDS and nothing else: label_low, label_high and the
// recorded direction (`higher_is`, which the run records in its part_b snapshot so the data cannot be read the wrong
// way round) all follow from it. DRAFT wording, needs Norm: `about` (how the Part B pages refer to the question).
const POOL_RATING_QUESTION = 'How do you feel right now?'
const POOL_RATING_ENDS = ['Drowsy', 'Alert']   // [left = 0, right = 100]
const POOL_RATING = Object.freeze({
  scale: 'line',
  question: POOL_RATING_QUESTION,
  label_low: POOL_RATING_ENDS[0],
  label_high: POOL_RATING_ENDS[1],
  about: 'how you feel',
  higher_is: POOL_RATING_ENDS[1].toLowerCase(),
})

export const STEP_SETTINGS = Object.freeze({
  bcat_threshold: null,
  bcat_threshold_ab_pool: Object.freeze({
    slug: 'bcat_threshold_ab_pool',
    name: 'two_part_pool_v1',
    platform: 'pool',
    arms: Object.freeze(['breath', 'vision_hold']),
    // The session time limit (config.js session.max_total_ms, 60 min by default), raised for this study from 60 to
    // 75 minutes by Norm's ruling of 2026-12-09: 8 of the first 33 starters (Dec 4-8) were stopped at 60, while
    // finishers took a median of 41 and a 90th percentile of 54. Outside the engine, so the config hash, and the
    // resume of runs begun under 60, are unchanged; every run records its limit (config session.max_total_ms,
    // result time_limit_ms), so runs under the two limits stay distinguishable.
    maxTotalMs: 75 * 60 * 1000,
    partB: Object.freeze({
      part_a_change_trials_per_direction: 16,
      n_blocks: 6,
      n_no_change: 12,
      n_threshold_per_direction: 9,
      n_large_per_direction: 9,
      rating_order: 'counterbalanced',
      rating: POOL_RATING,
    }),
  }),
})

/** Every slug of the step (the session-builder entries and preview slugs). */
export const STEP_SLUGS = Object.freeze(Object.keys(STEP_SETTINGS))

export const PLATFORMS = Object.freeze(['prolific', 'pool'])

/** The setting for a step slug: null for the plain step; throws on an unknown slug. */
export function stepSettingFor(slug) {
  if (!Object.prototype.hasOwnProperty.call(STEP_SETTINGS, slug)) throw new Error(`bcat threshold: no step ${JSON.stringify(slug)}`)
  return STEP_SETTINGS[slug]
}

/** What the run records of its setting, in config.step_setting (the Part B values are config.part_b). */
export function describeStepSetting(s) {
  return s ? { slug: s.slug, name: s.name, platform: s.platform, arms: [...s.arms] } : null
}
