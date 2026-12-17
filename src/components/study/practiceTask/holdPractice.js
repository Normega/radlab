// Practice breaths before the breathing arm's 4 minutes (Norm and Sandy,
// 2026-12-17): a couple of paced breaths with the hold check, scored by
// breathHold.js, repeated until the hold is in time or the tries run out.
// Nobody is stopped: after the last try the practice goes ahead and the record
// is flagged.
//
// Off unless the step's config sets hold_practice_breaths (and hold_to_inhale):
//   hold_practice_breaths  breaths in each try (Study 4: 2)
//   hold_practice_pass     a try passes when balanced_pct is ABOVE this (default 70)
//   hold_practice_tries    the most tries (default 3)

import { BREATH_DEFAULTS } from './breathTiming.js'

export function holdPracticePlan(config) {
  const breaths = Number(config?.hold_practice_breaths) || 0
  if (config?.hold_to_inhale !== true || breaths < 1) return null
  return {
    breaths,
    pass:  Number(config.hold_practice_pass ?? 70),
    tries: Math.max(1, Number(config.hold_practice_tries ?? 3)),
  }
}

/** The pacer settings for one try: the same settle and breaths, only fewer of them. */
export function holdPracticeConfig(config, plan) {
  const cfg = { ...BREATH_DEFAULTS, ...config }
  return { ...cfg, breathing_seconds: (cfg.settle_ms + plan.breaths * (cfg.inhale_ms + cfg.exhale_ms)) / 1000 }
}

/**
 * What to tell the participant after a try, from its holdSummary.
 *   'good'         passed
 *   'none'         nothing was held
 *   'through'      held for the in-breath but not let go for the out-breath
 *   'little'       let go on time but held for too little of the in-breath
 *   'out_of_step'  both, usually holding on the out-breath instead
 */
export function holdPracticeOutcome(summary, plan) {
  if ((summary.balanced_pct ?? 0) > plan.pass) return 'good'
  if (!summary.presses) return 'none'
  const missedIn = summary.inhale_held_pct < 60
  const heldOut  = summary.exhale_held_pct > 40
  if (heldOut && !missedIn) return 'through'
  if (missedIn && !heldOut) return 'little'
  return 'out_of_step'
}
