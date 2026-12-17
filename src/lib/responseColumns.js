// Naming the administrations of an instrument that a session collects MORE THAN
// ONCE.
//
// Most instruments are collected once per session, so the session — its label or
// its study day — names the column and that is the end of it. An instrument
// asked repeatedly inside one sitting breaks that: Sandy Study 3 asks five
// sliders and a stress scale at up to three points of a single session, and
// every one of those ratings carries the same schedule_id, the same study day
// and the same session label. Named from the session alone they all resolve to
// one column, and only the last written survives.
//
// The within-session coordinate is the STEP. It is a protocol position — every
// participant's step 19 is the same moment of the same session — which is what
// separates it from occurrence numbering. An occurrence count says "the third
// time this person answered", which drifts apart between participants the
// moment anyone drops out midway, and reads as a timepoint to whoever opens the
// file (CLAUDE.md participant-data rule 3).

// Which subcategories this study administers more than once within a single
// session instance.
//
// Read off the step log, which is written per delivered step, so this is a fact
// about the protocol. Decided per STUDY rather than per participant on purpose:
// the suffix then applies to every participant's columns for that instrument,
// including someone who only ever reached the first administration. Deciding it
// per participant is what makes one person's `vas_stress_d1` mean a different
// moment from another's.
//
// Counts DISTINCT steps, not rows. A session re-entered after a refresh logs the
// same step again; counting rows marked that instrument "repeated" and renamed
// every participant's columns for it (gad7_midpoint_1 -> gad7_midpoint_s3_1).
// A row with no step_index cannot be shown to be the same step, so each one
// counts on its own.
export function repeatedSubcatsFromSteps(stepRows) {
  const perSessionInstance = new Map()
  for (const r of stepRows ?? []) {
    if (!r?.subcategory || !r?.participant_schedule_id) continue
    const k = `${r.participant_schedule_id}\u0000${r.subcategory}`
    let steps = perSessionInstance.get(k)
    if (!steps) perSessionInstance.set(k, steps = new Set())
    steps.add(r.step_index ?? Symbol('unknown step'))
  }
  const out = new Set()
  for (const [k, steps] of perSessionInstance) {
    if (steps.size > 1) out.add(k.slice(k.indexOf('\u0000') + 1))
  }
  return out
}

// The suffix that distinguishes one administration from the others.
//
//   ''            collected once per session — the session already names it
//   '_s8'         the recorded step that collected it
//   '_xstep2'     repeated, but the step is unknown and could not be
//                 reconstructed. Deliberately not a step-shaped label: a
//                 confidently wrong position is worse than an obviously vague
//                 one (rule 4), and `_s2` would claim a protocol point this row
//                 cannot be shown to occupy.
export function administrationSuffix({ repeats, stepIndex, ordinal }) {
  if (!repeats) return ''
  if (stepIndex != null) return `_s${stepIndex}`
  return `_xstep${ordinal ?? 1}`
}

// The export cell for one vas_responses row: its value, or 'pna' for a declined
// rating (20261013_rating_prefer_not_to_answer), the code every questionnaire
// item uses. A declined row has no value, so writing r.value would leave a blank
// that reads as missing: the participant answered, by declining.
export function vasCellValue(r) {
  return r?.declined === true ? 'pna' : r?.value
}

// Does this study repeat the scale behind a vas_responses row within a session?
// A scale reaches a participant either on its own step (`vas_<slug>`) or inside
// a package step (`vas_pkg_<slug>`), and either can be the repeated one. It can
// also be spread over several packages, each used once (Sandy Study 4 asks stress
// in `s4_ratings` twice but in `s4_ratings_end` once, 2026-12-04): `repeatedScales`
// (from repeatedVasScalesFromRows) catches that, keyed `<scale>\0<phase>`.
export function vasRepeats(repeatedSubcats, rawSlug, packageSlug, repeatedScales = null, phase = '') {
  if (repeatedScales?.has(`${rawSlug}\u0000${phase}`)) return true
  if (!repeatedSubcats) return false
  if (repeatedSubcats.has(`vas_${rawSlug}`)) return true
  return !!packageSlug && repeatedSubcats.has(`vas_pkg_${packageSlug}`)
}

// Scales this study rates at more than one step of a single session, within one
// phase (pre / post / none), whatever packages carried them. Without it, a scale
// asked once in each of two different packages fell back to the session's day
// name alone, and the two ratings shared one column. Only rows with a recorded
// step count: a row without one cannot be shown to be a different moment, and
// counting it would rename a legacy study's columns on a guess. Decided per study,
// like repeatedSubcatsFromSteps.
export function repeatedVasScalesFromRows(rows, { scaleOf, phaseOf }) {
  const steps = new Map()
  for (const r of rows ?? []) {
    if (!r?.schedule_id || r.step_index == null) continue
    const sk = `${scaleOf(r)}\u0000${phaseOf(r)}`
    const k = `${r.schedule_id}\u0000${sk}`
    let s = steps.get(k)
    if (!s) steps.set(k, s = { sk, set: new Set() })
    s.set.add(r.step_index)
  }
  const out = new Set()
  for (const { sk, set } of steps.values()) if (set.size > 1) out.add(sk)
  return out
}

// Questionnaire slugs (sliders included) answered at more than one step of a
// single session, read off the responses themselves. The step log names a slider
// only when it is its own step; a slider inside a rating bundle is logged as
// `vas_pkg_<bundle>`, so the log alone never marked it repeated and its ratings
// fell back to `_r2`..`_r7` in the order answered (Sandy Study 4, found 2026-12-17:
// its stress, calm and emotionality ratings). Same rules as
// repeatedVasScalesFromRows: distinct recorded steps within one schedule row,
// decided per study.
export function repeatedQuestionnairesFromRows(rows) {
  const keys = repeatedVasScalesFromRows(rows, { scaleOf: r => r.questionnaire_slug, phaseOf: () => '' })
  return new Set([...keys].map(k => k.slice(0, k.indexOf('\u0000'))))
}

// The phase a package's ratings belong to, read off its slug (WP-L1).
export const vasPhaseOf = packageSlug => {
  const pkg = String(packageSlug ?? '')
  return pkg.includes('pre') ? '_pre' : pkg.includes('post') ? '_post' : ''
}

// ── Questionnaire answer columns: the trailing number, or (opt-in) the full id ──
//
// By default a questionnaire's answer column is named by the trailing number of
// the statement id (`sf2b_03` -> `<prefix>_03`, `item_7` -> `<prefix>_7`), and an
// id with no trailing number by the id itself. Two ids that end in the same
// number then share a column, and the second lands in `_03_r2` (exportIntegrity).
//
// A form may opt in to columns named by the FULL statement id, by putting
//   "export_columns": "full_id"
// in its definition (questionnaires.definition). Only that form changes; every
// form without the key is named exactly as before (responseColumns.test.mjs). The
// `item_` prefix is dropped either way. First used by the BCAT pool study's
// sense foraging candidates form (Stage E, 2026-12-01), whose ids sfr_03, sfr_11
// and sfr_12 would otherwise clash with sf2b-scale's numbers in a reader's eye.
export const FULL_ID_COLUMNS = 'full_id'

export function usesFullIdColumns(definition) {
  return !!definition && typeof definition === 'object' && definition.export_columns === FULL_ID_COLUMNS
}

// The column suffix for one answer (`<prefix>_<suffix>`): `rawKey` is the key in
// responses. Default: exactly what studyExport.js did before the opt-in existed.
export function questionnaireItemSuffix(rawKey, { fullId = false } = {}) {
  const cleanKey = String(rawKey).replace(/^item_/, '')
  if (fullId) return cleanKey
  const m = cleanKey.match(/(\d+)$/)
  return m ? m[1] : cleanKey
}

// The suffix of the position column for one item of `_order.positions`
// (`<prefix>_pos_<suffix>`). Default: exactly as before (an id with no trailing
// number keeps its `item_` prefix, as it always did there).
export function questionnairePositionSuffix(item, { fullId = false } = {}) {
  const clean = String(item).replace(/^item_/, '')
  if (fullId) return clean
  const im = clean.match(/(\d+)$/)
  return im ? im[1] : item
}
