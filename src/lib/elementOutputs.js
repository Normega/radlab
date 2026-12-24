// v1 — manifest of the variables each element type produces on step completion.
// Powers the variable picker in the display editor and documents the
// session-context naming convention:
//
//   {{<slot>}}                  — condition arm from draw_assignment (e.g. {{condition}})
//   {{slider.<slug>.value}}     — slider step output
//   {{vas.<slug>.value}}        — VAS step output
//   {{game.<slug>.<key>}}       — game onSessionComplete payload key
//
// Games list only what their onSessionComplete actually reports. When a game's
// payload changes, update it here so the picker stays honest.

export const GAME_LABELS = {
  aptitude_suite: 'Aptitude Suite',
  word_max:       'WordMax',
  color_max:      'ColorMax',
  pond_watch:     'Pond Watch',
  still_water:    'Still Water',
  breath_belt:    'Breath Belt',
  bcat_pilot_1:           'BCAT scanner pilot, session 1',
  bcat_pilot_2:           'BCAT scanner pilot, session 2',
  bcat_threshold:         'BCAT threshold task',
  bcat_threshold_ab_pool: 'BCAT two-part task (pool study)',
}

export const GAME_OUTPUTS = {
  aptitude_suite: [
    'anagram_score', 'anagram_pct',
    'fluency_score', 'fluency_pct',
    'wordprobe_score', 'wordprobe_pct',
    'avg_pct', 'overall_pct', 'task_switch_count',   // overall_pct only where the study sets score_norms
  ],
  word_max:  ['total_score', 'sets_completed', 'duration_ms'],
  // redemption_score isn't in ColorMax's own onSessionComplete payload — SessionEntry
  // derives it as aptitude_suite.avg_pct + color_max.avg_pct once both steps have run.
  color_max: ['avg_coverage', 'avg_precision', 'avg_pct', 'overall_pct', 'redemption_score', 'images_attempted', 'total_secs'],
  pond_watch: [],    // metrics land in pond_watch_results (nested payload, not flat step outputs)
  still_water: [],   // reports no outputs
  breath_belt: [],   // physio data lands in belt_sessions, not step outputs
  // BCAT threshold (BcatThreshold.jsx): every trial lands in bcat_threshold_*; the step reports its run, arm and
  // status (and n_rows, except when a step already completed is reopened)
  bcat_pilot_1:           ['run_id', 'status'],
  bcat_pilot_2:           ['run_id', 'status'],
  bcat_threshold:         ['run_id', 'arm', 'status', 'n_rows'],
  bcat_threshold_ab_pool: ['run_id', 'arm', 'status', 'n_rows'],
}

/** Flat list of {{token}} strings for a set of games. */
export function gameVariableTokens(slugs = Object.keys(GAME_OUTPUTS)) {
  return slugs.flatMap(slug =>
    (GAME_OUTPUTS[slug] ?? []).map(key => `{{game.${slug}.${key}}}`)
  )
}
