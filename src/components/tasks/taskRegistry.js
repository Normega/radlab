// What the Task Library (/admin/tasks, website.md §25a) knows about each game
// activity the session builder offers, keyed by activities.subcategory.
//
// The list of tasks itself comes from the database (activities where
// category = 'game'), exactly as the session builder reads it; this file adds
// only what the database does not hold.
//
//   name           — for the public preview page, which cannot read activities
//   route          — the game's own page, which plays it live and saves to the
//                    signed-in account (what /admin/games' "Review" opens)
//   previewable    — has a no-save preview (TaskPreviewPlayer). Only games that
//                    write but never read may be added: the preview's stub
//                    client answers reads with a placeholder row (previewClient.js)
//   timed          — has a session countdown, so a preview can run it short
//   runsInSessions — GameStepWrapper can render it as a study step. Kept equal to
//                    GameStepWrapper's GAME_COMPONENTS by taskRegistry.test.mjs
//   hidesSessionStepLabel — a session (SessionEntry) does not show its "Step k of n"
//                    line above this step: the task counts its own parts, and the
//                    label, unchanged for the whole task, reads as its counter
//                    (BCAT threshold: "Step 1 of 6" for 35 minutes over a Part 2 of
//                    six blocks; Norm, 2026-12-03). The progress bar stays.
//   note           — shown on the card

export const TASKS = {
  aptitude_suite: { name: 'Aptitude Suite', route: '/games/aptitude-suite', previewable: true, timed: true, runsInSessions: true },
  color_max:      { name: 'ColorMax', route: '/games/color-max',      previewable: true, timed: true, runsInSessions: true },
  word_max:       { name: 'WordMax', route: '/games/word-max',       previewable: true, timed: true, runsInSessions: true },
  // Foggy Valleys (Sandy Study 4): the preview plays both valleys; a session runs
  // one valley per step (FoggyValleysStep.jsx), and the review of every searched
  // picture is its own step (FoggyValleysReview.jsx). No live route: it would save.
  foggy_valleys:  { name: 'Foggy Valleys', previewable: true, timed: true, note: 'Sandy Study 4 · not piloted' },
  foggy_valleys_1: { name: 'Foggy Valleys – first valley', runsInSessions: true, note: 'Sandy Study 4 · fog from slot valley_order' },
  foggy_valleys_2: { name: 'Foggy Valleys – second valley', runsInSessions: true, note: 'Sandy Study 4 · after the first valley' },
  foggy_valleys_review: { name: 'Foggy Valleys – review of what was missed', runsInSessions: true, note: 'Sandy Study 4 · after both valleys' },
  // BCAT threshold pilot (NextStudy/Thresholds): the arm comes from slot bcat_arm in a session; the preview
  // takes ?arm=vision|touch|breath|vision_hold, &demo=1, &simulate=1, or offers a chooser. Stage B: nothing is saved.
  bcat_threshold: { name: 'BCAT threshold task', previewable: true, runsInSessions: true, hidesSessionStepLabel: true, note: 'Threshold pilot · arm from slot bcat_arm · not piloted' },
  // The same task with the participant-pool study's fixed setting (BcatThreshold/stepSettings.js): Part A 16 per
  // direction, Part B 48 rating trials, arms breath and vision_hold (watch, breathe normally, hold W/S) only, starting
  // rating order from slot bcat_rating_order.
  bcat_threshold_ab_pool: { name: 'BCAT two-part task (pool study)', previewable: true, runsInSessions: true, hidesSessionStepLabel: true, note: 'Part A + Part B · arms breath, vision_hold · slots bcat_arm, bcat_rating_order · not piloted' },
  // The online rehearsal of the BCAT scanner task (src/games/BcatPilot/), two sessions a week apart. Condition from slot
  // bcat_circle_position; the preview takes ?circle=&demo=1&simulate=1 or a chooser.
  bcat_pilot_1: { name: 'BCAT scanner pilot, session 1', previewable: true, runsInSessions: true, hidesSessionStepLabel: true, note: 'Threshold session · slot bcat_circle_position · not piloted' },
  bcat_pilot_2: { name: 'BCAT scanner pilot, session 2', previewable: true, runsInSessions: true, hidesSessionStepLabel: true, note: 'Scanner-style runs · needs session 1 · not piloted' },
  pond_watch:     { name: 'Pond Watch', route: '/games/pond-watch',     runsInSessions: true },
  still_water:    { name: 'Still Water', route: '/games/still-water',    runsInSessions: true },
  breath_belt:    { name: 'Breath Belt', route: '/games/breath-belt',    runsInSessions: true, note: 'Requires Polar H10 belt' },
  drift:          { name: 'Drift', route: '/games/drift' },
  ebb_and_flow:   { name: 'Ebb & Flow', route: '/games/ebb-flow' },
  face_read:      { name: 'Face Read', route: '/games/face-read' },
  farm_joy:       { name: 'Farm Joy', route: '/games/farm-joy' },
  first_contact:  { name: 'First Contact', route: '/games/first-contact' },
  owl_barn:       { name: 'Owl Barn', route: '/safari/owl-barn' },
}

export function taskInfo(slug) {
  return TASKS[slug] ?? {}
}

// Whether a session step (a session_template_nodes row with its activity nested, as
// StepDispatcher reads it) is a game step whose task hides the session's step label, or one of
// Breath Attention's long timed steps (BRE_TIMED_STEPS, below).
export function hidesSessionStepLabel(node) {
  const activity = node?.activity ?? node?.activities
  if (activity?.category === 'bre_task') return BRE_TIMED_STEPS.has(activity.subcategory)
  return activity?.category === 'game' && TASKS[activity.subcategory]?.hidesSessionStepLabel === true
}

// Breath Attention's two long timed steps (not games, so not in TASKS). "Step 16 of 18" stayed up for the
// whole ~40-minute training and clip task, so a pilot tester read it as nearly done (Dec 26 notes; Norm,
// Dec 27). The baseline step (3-min cross and ratings) gets the same treatment. The progress bar stays.
const BRE_TIMED_STEPS = new Set(['bre_baseline', 'bre_main'])

export const PREVIEWABLE_SLUGS = Object.keys(TASKS).filter(s => TASKS[s].previewable)
