// ── A study's welcome page, before anything else in the session ─────────────
//
// Pure and node-testable (welcomePages.test.mjs). SessionEntry shows it after the hard gates and before the
// screener and the consent form, for a study whose `studies.welcome_page` names one of the pages below
// (20261203_study_welcome_page.sql). NULL, which every other study has, shows nothing, exactly as before.
//
// The words live here in code, not in the database, so they are reviewed and versioned with the rest of the
// participant text; the column only says which page a study shows. A page with `deviceCheck` runs the BCAT task's
// device rule (src/games/BcatThreshold/device.js) on itself: a phone, a tablet or a screen under 800 x 500 gets that
// rule's message (texts.js DEVICE) instead of the page, and no way to continue.
//
// It is a courtesy, not a gate (CLAUDE.md, "Hard gates"): it decides nothing about whether a session may open. If the
// study's setting cannot be read (the column not yet added, a failed read) the session goes on without the page,
// and the step's own device check still stops a phone before the task.
//
// Shown until the participant has consented (enrollment.consent_date), so a reload before consent shows it again and
// a participant resuming after consent goes straight back to their step.

import { POOL_STUDY_WELCOME } from '../games/BcatThreshold/texts.js'

export const WELCOME_PAGES = Object.freeze({
  // The BCAT two-part study for the participant pool ("Sensory Attention Study"; Norm, 2026-12-03)
  bcat_pool: Object.freeze({ ...POOL_STUDY_WELCOME, deviceCheck: true }),
  // Sandy Study 4 (2026-12-17): computers only, because the hold check uses the spacebar and the word and colouring
  // tasks need a keyboard and a full-size screen
  study4: Object.freeze({
    heading: 'Welcome to the study',
    paragraphs: Object.freeze([
      'This study takes about 55 minutes and is done in one sitting.',
      'You need a desktop or laptop computer with a physical keyboard. It cannot be done on a phone or tablet.',
      'Please find a quiet place where you will not be interrupted, and close other programs and tabs.',
    ]),
    deviceCheck: true,
  }),
})

/**
 * The welcome page a study names, or null. An unknown name (the database ahead of this code) is null, with a warning.
 * @param {unknown} key  studies.welcome_page
 */
export function welcomePageFor(key) {
  if (key === null || key === undefined || key === '') return null
  if (typeof key === 'string' && Object.prototype.hasOwnProperty.call(WELCOME_PAGES, key)) return WELCOME_PAGES[key]
  console.warn(`welcome page: the study names ${JSON.stringify(key)}, which this code does not have; none is shown`)
  return null
}

/** Whether to look for a welcome page at all: only before consent is recorded. */
export function welcomeMayShow(enrollment) {
  return !enrollment?.consent_date
}

/**
 * The welcome page for this session, or null: reads studies.welcome_page under the participant's own session
 * ("studies: enrolled participant read"). Any failed read, including a column that does not exist yet, is null.
 * @param {{ from: Function }} sb  the participant's Supabase client
 * @param {{ link?: { study_id?: string }, enrollment?: object }} data  get_session_by_token's payload
 */
export async function loadWelcomePage(sb, data) {
  const studyId = data?.link?.study_id
  if (!studyId || !welcomeMayShow(data?.enrollment)) return null
  try {
    const { data: row, error } = await sb.from('studies').select('welcome_page').eq('id', studyId).maybeSingle()
    if (error) {
      // 42703 / PGRST204: the column is not on this database yet (code merged before the migration): no page, quietly
      if (!['42703', 'PGRST204'].includes(error.code)) console.warn('welcome page: the study setting could not be read, none is shown:', error.message)
      return null
    }
    return welcomePageFor(row?.welcome_page)
  } catch (e) {
    console.warn('welcome page: the study setting could not be read, none is shown:', e?.message ?? e)
    return null
  }
}
