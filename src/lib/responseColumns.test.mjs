// Run directly:  node src/lib/responseColumns.test.mjs
//
// Regression cover for the defect that cost Sandy Study 3 its repeated slider
// measures (2026-08-26/27). Two independent halves failed the same way:
//
//   * the DB dedupe trigger keyed an administration on (user, instrument,
//     session) and so read the 2nd and 3rd administration inside one session as
//     double-fires of the 1st, discarding them at insert time;
//   * the export names a column from the session, and all administrations in a
//     session share one — so even the rows that DID survive (stress, task
//     satisfaction, all intact in vas_responses) flattened to one column.
//
// Both halves rest on the same missing idea: a session may collect an
// instrument more than once, and the STEP is what tells the collections apart.
// These checks pin that idea down on the export side; the trigger side is
// pinned by 20260910_dedupe_by_step_index.sql.

import { repeatedSubcatsFromSteps, administrationSuffix, vasRepeats, vasCellValue,
  repeatedVasScalesFromRows, repeatedQuestionnairesFromRows, vasPhaseOf, usesFullIdColumns, questionnaireItemSuffix, questionnairePositionSuffix } from './responseColumns.js'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

let pass = 0, fail = 0
function check(name, cond) {
  if (cond) { pass++ } else { fail++; console.error(`  FAIL: ${name}`) }
}

// ── 1. Detecting a repeated instrument from the step log ─────────────────────

// Sandy Study 3's actual shape: one session, negative emotionality at steps
// 2 / 8 / 20, stress at 1 / 7 / 19, the questionnaires once each at the end.
const sandySteps = [
  { participant_schedule_id: 'sch1', subcategory: 'vas_stress',                   step_index: 1 },
  { participant_schedule_id: 'sch1', subcategory: 'slider_negative_emotionality', step_index: 2 },
  { participant_schedule_id: 'sch1', subcategory: 'vas_stress',                   step_index: 7 },
  { participant_schedule_id: 'sch1', subcategory: 'slider_negative_emotionality', step_index: 8 },
  { participant_schedule_id: 'sch1', subcategory: 'vas_stress',                   step_index: 19 },
  { participant_schedule_id: 'sch1', subcategory: 'slider_negative_emotionality', step_index: 20 },
  { participant_schedule_id: 'sch1', subcategory: 'aps-r',                        step_index: 25 },
]
const sandy = repeatedSubcatsFromSteps(sandySteps)

check('a slider asked three times in one session is repeated',
  sandy.has('slider_negative_emotionality'))
check('a scale asked three times in one session is repeated',
  sandy.has('vas_stress'))
check('a questionnaire asked once is NOT repeated',
  !sandy.has('aps-r'))

// The distinction that broke Liliana's export the other way: the same
// instrument in DIFFERENT sessions is not a within-session repeat, and must
// keep being named by its session rather than by a step.
const longitudinal = repeatedSubcatsFromSteps([
  { participant_schedule_id: 'day1',  subcategory: 'gad7', step_index: 3 },
  { participant_schedule_id: 'day14', subcategory: 'gad7', step_index: 3 },
  { participant_schedule_id: 'day28', subcategory: 'gad7', step_index: 3 },
])
check('the same instrument across separate sessions is not a within-session repeat',
  !longitudinal.has('gad7'))

// Two participants each sitting the same session once must not look like a
// repeat just because the study has more than one participant.
const twoParticipants = repeatedSubcatsFromSteps([
  { participant_schedule_id: 'p1s1', subcategory: 'vas_stress', step_index: 1 },
  { participant_schedule_id: 'p2s1', subcategory: 'vas_stress', step_index: 1 },
])
check('two participants sitting one session each is not a repeat',
  !twoParticipants.has('vas_stress'))

// Rows with no schedule link carry no session, so they can prove nothing.
check('steps with no schedule link are ignored',
  repeatedSubcatsFromSteps([
    { participant_schedule_id: null, subcategory: 'vas_stress', step_index: 1 },
    { participant_schedule_id: null, subcategory: 'vas_stress', step_index: 7 },
  ]).size === 0)

// A session re-entered after a refresh logs the same step a second time. That is
// one administration, not two — counting rows here renamed every participant's
// columns for the instrument (gad7_midpoint_1 -> gad7_midpoint_s3_1).
check('the same step logged twice in one session (a re-entry) is NOT a repeat',
  !repeatedSubcatsFromSteps([
    { participant_schedule_id: 'sch1', subcategory: 'gad7', step_index: 3 },
    { participant_schedule_id: 'sch1', subcategory: 'gad7', step_index: 3 },
  ]).has('gad7'))
check('two different steps in one session ARE a repeat',
  repeatedSubcatsFromSteps([
    { participant_schedule_id: 'sch1', subcategory: 'gad7', step_index: 3 },
    { participant_schedule_id: 'sch1', subcategory: 'gad7', step_index: 9 },
  ]).has('gad7'))
check('a re-entry on top of a genuine repeat is still a repeat',
  repeatedSubcatsFromSteps([
    { participant_schedule_id: 'sch1', subcategory: 'vas_stress', step_index: 1 },
    { participant_schedule_id: 'sch1', subcategory: 'vas_stress', step_index: 1 },
    { participant_schedule_id: 'sch1', subcategory: 'vas_stress', step_index: 7 },
  ]).has('vas_stress'))

check('an empty or absent step log yields nothing', repeatedSubcatsFromSteps([]).size === 0)
check('an absent step log does not throw',          repeatedSubcatsFromSteps(undefined).size === 0)

// ── 2. The suffix ────────────────────────────────────────────────────────────

check('an instrument collected once gets no suffix — the session names it',
  administrationSuffix({ repeats: false, stepIndex: 8, ordinal: 2 }) === '')

check('a repeated administration is named by its recorded step',
  administrationSuffix({ repeats: true, stepIndex: 8, ordinal: 2 }) === '_s8')

check('step 0 is a real step, not a missing one',
  administrationSuffix({ repeats: true, stepIndex: 0, ordinal: 1 }) === '_s0')

// The failure that rule 4 exists for: where the step is unknown, the label must
// not look like a step. `_s2` would assert a protocol position this row cannot
// be shown to occupy.
const vague = administrationSuffix({ repeats: true, stepIndex: null, ordinal: 2 })
check('an unknown step falls back to an explicitly non-committal marker',
  vague === '_xstep2')
check('the fallback marker cannot be mistaken for a recorded step',
  !/^_s\d+$/.test(vague))

// ── 3. The three administrations must not collide ────────────────────────────
// The actual bug, stated as an invariant: three ratings of one scale in one
// session, identical in day, package and schedule, must produce three columns.

const base = 'vas_stress_d1'
const cols = [1, 7, 19].map(stepIndex =>
  base + administrationSuffix({ repeats: vasRepeats(sandy, 'stress', null), stepIndex }))
check('three administrations in one session produce three distinct columns',
  new Set(cols).size === 3)
check('the columns are named for the protocol position, not the occurrence',
  cols.join(',') === 'vas_stress_d1_s1,vas_stress_d1_s7,vas_stress_d1_s19')

// And the converse: a once-per-session scale keeps the column name it has
// always had, so fixing this does not rename every other study's export.
check('a once-per-session scale keeps its existing column name',
  'vas_sleep_d1' + administrationSuffix({ repeats: vasRepeats(sandy, 'sleep', null), stepIndex: 4 })
    === 'vas_sleep_d1')

// ── 4. Package delivery ──────────────────────────────────────────────────────

const pkgSteps = repeatedSubcatsFromSteps([
  { participant_schedule_id: 'sch1', subcategory: 'vas_pkg_pre_ratings', step_index: 2 },
  { participant_schedule_id: 'sch1', subcategory: 'vas_pkg_pre_ratings', step_index: 9 },
])
check('a scale inside a repeated package step counts as repeated',
  vasRepeats(pkgSteps, 'calm', 'pre_ratings'))
check('the same scale outside that package does not',
  !vasRepeats(pkgSteps, 'calm', null))
check('vasRepeats tolerates a missing set', !vasRepeats(null, 'calm', 'pre_ratings'))

// ── A scale spread over several packages, each used once (Sandy Study 4, 2026-12-04) ──
// Stress is in `s4_ratings` (steps 4, 11) and `s4_ratings_end` (step 26). The end
// package is used once, so the package rule alone gave its stress no step suffix.
{
  const rows = [
    { schedule_id: 'sch1', scale: 'stress_slider', pkg: 's4_ratings', step_index: 4 },
    { schedule_id: 'sch1', scale: 'stress_slider', pkg: 's4_ratings_end', step_index: 26 },
    { schedule_id: 'sch1', scale: 'mood', pkg: 'liliana_pre_ratings', step_index: 2 },
    { schedule_id: 'sch1', scale: 'mood', pkg: 'liliana_post_ratings', step_index: 9 },
    { schedule_id: 'sch2', scale: 'sleep', pkg: 'a', step_index: null },
    { schedule_id: 'sch2', scale: 'sleep', pkg: 'b', step_index: null },
    { schedule_id: 'sch3', scale: 'focus', pkg: 'a', step_index: 5 },
    { schedule_id: 'sch3', scale: 'focus', pkg: 'a', step_index: 5 },
  ]
  const opts = { scaleOf: r => r.scale, phaseOf: r => vasPhaseOf(r.pkg) }
  const rep = repeatedVasScalesFromRows(rows, opts)
  check('a scale at two steps through two packages counts as repeated',
    vasRepeats(new Set(), 'stress_slider', 's4_ratings_end', rep, ''))
  check('pre and post are separate phases, so one each is not repeated (Liliana names unchanged)',
    !rep.has('mood\u0000_pre') && !rep.has('mood\u0000_post'))
  check('rows without a step never make a scale repeated', !rep.has('sleep\u0000'))
  check('the same step logged twice is one administration', !rep.has('focus\u0000'))
  check('vasPhaseOf reads pre / post / none off the package slug',
    vasPhaseOf('x_pre_y') === '_pre' && vasPhaseOf('post') === '_post' && vasPhaseOf(null) === '')
}

// ── Sliders inside rating bundles (Sandy Study 4, 2026-12-17) ─────────────────
// The step log says `vas_pkg_s4_ratings`, never `slider_stress_slider`, so the
// log rule missed them and they exported as _r2.._r7 in the order answered.
{
  const q = (schedule_id, questionnaire_slug, step_index) => ({ schedule_id, questionnaire_slug, step_index })
  const rep = repeatedQuestionnairesFromRows([
    q('sch1', 'slider_stress_slider', 4), q('sch1', 'slider_stress_slider', 8), q('sch1', 'slider_stress_slider', 11),
    q('sch2', 'slider_stress_slider', 4),
    q('sch1', 'slider_attention_on_task', 12),
    q('sch1', 'aps-r', 0), q('sch1', 'aps-r', 0),
    q('day1', 'gad7', 3), q('day14', 'gad7', 5),
    q('sch1', 'legacy', null), q('sch1', 'legacy', null),
  ])
  check('a bundled slider answered at three steps is repeated', rep.has('slider_stress_slider'))
  check('a slider asked once is not repeated', !rep.has('slider_attention_on_task'))
  check('a questionnaire re-answered at the same step is not repeated', !rep.has('aps-r'))
  check('the same form in separate sessions is not repeated (Liliana names unchanged)', !rep.has('gad7'))
  check('responses without a step never make a form repeated', !rep.has('legacy'))
  check('no rows, no repeats', repeatedQuestionnairesFromRows(undefined).size === 0)
  check('T2 stress is named by its step', administrationSuffix({ repeats: rep.has('slider_stress_slider'), stepIndex: 11, ordinal: 3 }) === '_s11')
}

// ── A declined rating (20261013_rating_prefer_not_to_answer) ─────────────────
// It has no value, and must export as 'pna' (the questionnaire code), never as
// a blank cell that reads as a rating never given.
check('a declined rating exports as pna', vasCellValue({ value: null, declined: true }) === 'pna')
check('an ordinary rating exports its value', vasCellValue({ value: 4, declined: false }) === 4)
check('a row from before the declined column exports its value', vasCellValue({ value: 2 }) === 2)

// ── Questionnaire answer columns: the full-id opt-in (Stage E, 2026-12-01) ──────
// The default must be exactly what studyExport.js did before the opt-in: the
// two inline expressions it used are copied here verbatim and compared key by key.
const oldAnswer = rawKey => { const cleanKey = rawKey.replace(/^item_/, ''); const m = cleanKey.match(/(\d+)$/); return m ? m[1] : cleanKey }
const oldPosition = item => { const im = item.replace(/^item_/, '').match(/(\d+)$/); return im ? im[1] : item }
const KEYS = ['sf2b_03', 'sfr_03', 'sfr_attn_disagree', 'item_7', 'item_q', 'gad7_1', 'maia_12', 'phq_10', 'q', 'item_', '3', 'attn_check_2b', 'sfr_11']
check('default answer columns are unchanged, key by key', KEYS.every(k => questionnaireItemSuffix(k) === oldAnswer(k)))
check('default position columns are unchanged, key by key', KEYS.every(k => questionnairePositionSuffix(k) === oldPosition(k)))
check('fullId: false is the default', KEYS.every(k => questionnaireItemSuffix(k, { fullId: false }) === oldAnswer(k)))
check('the clash the opt-in exists for: by default sf2b_03 and sfr_03 share _03',
  questionnaireItemSuffix('sf2b_03') === '03' && questionnaireItemSuffix('sfr_03') === '03')
check('opted in: the full id, item_ dropped',
  questionnaireItemSuffix('sfr_03', { fullId: true }) === 'sfr_03' && questionnaireItemSuffix('item_7', { fullId: true }) === '7'
  && questionnaireItemSuffix('sfr_attn_disagree', { fullId: true }) === 'sfr_attn_disagree')
check('opted in: positions by the full id too', questionnairePositionSuffix('sfr_12', { fullId: true }) === 'sfr_12')
check('the opt-in is the one key, with the one value',
  usesFullIdColumns({ export_columns: 'full_id' }) && !usesFullIdColumns({ export_columns: 'number' })
  && !usesFullIdColumns({}) && !usesFullIdColumns(null) && !usesFullIdColumns(undefined) && !usesFullIdColumns('full_id'))
// Every questionnaire definition in this repo (seeds and build-script outputs) keeps the default.
{
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const defs = []
  const walk = d => {
    for (const name of readdirSync(d)) {
      if (name === 'node_modules' || name.startsWith('.') || name === 'dist') continue
      const f = join(d, name)
      if (statSync(f).isDirectory()) walk(f)
      else if (name.endsWith('.json')) {
        let j = null
        try { j = JSON.parse(readFileSync(f, 'utf8')) } catch { continue }
        if (j && typeof j === 'object' && !Array.isArray(j) && typeof j.questionnaire_type === 'string') defs.push([f, j])
      }
    }
  }
  for (const d of ['scripts', 'src', 'supabase', 'public']) { try { walk(join(root, d)) } catch { /* absent */ } }
  check(`definitions found in the repo (${defs.length})`, defs.length > 0)
  const opted = defs.filter(([, j]) => usesFullIdColumns(j)).map(([f]) => f)
  check(`no existing definition opts in (${opted.join(', ') || 'none'})`, opted.length === 0)
}

console.log(`# response column naming: ${pass}/${pass + fail} checks passed`)
if (fail) process.exit(1)
