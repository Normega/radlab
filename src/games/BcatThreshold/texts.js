// ── BCAT threshold: every participant-facing text ──────────────────────────
//
// Ported from the test build, NextStudy/Thresholds/6_online_pilot/js/texts.js (2026-11-11), whose texts were
// adapted from approved study materials (Study 4 task screens and Qualtrics condition texts; the touch arm is
// new). Kept word for word apart from: the HTML became plain strings, the curly quotes are characters, the
// key labels come from config.keys, and key names are marked [[like this]] so the page draws them as key caps
// (the test build already showed W, S and the space bar as keys; the arrow-key names are now caps too).
// The consent, decline, welcome, debrief and goodbye texts are not here: consent and debrief are separate
// study steps, so their [NORM: ...] markers were dropped with them.
//
// Texts marked NEW below are not in the test build: they say what this step needs and the test build did not
// (the keys-up cue, the end of the step, error screens). They add no claim about the study.
//
// `n` is the number of pulses a participant sees per round (lead-in included), 4 in the approved config (no lead-in).

/** [[W]] -> a key cap. Split a text into strings and { key } parts. */
export function richParts(text) {
  const out = []
  const re = /\[\[(.+?)\]\]/g
  let last = 0, m
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index))
    out.push({ key: m[1] })
    last = re.lastIndex
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

const cap = label => `[[${label}]]`

// The sentences of each arm's instruction page that say what to do while the circle pulses. Defined once and
// used twice: in the instruction page below (unchanged wording) and, word for word, in the compliance
// reminders (armReminderPage, complianceLine). No reminder has wording of its own.
function doSentences(arm, keys) {
  const K = cap(keys.grow.label), Ks = cap(keys.shrink.label)
  return {
    vision: ['Please just watch the circle. Do not press any keys while the circle is pulsing.'],
    breath: [
      'As the circle pulses, please breathe along with the circle. Please breathe in when the circle expands, and breathe out when the circle shrinks.',
      `As you breathe in, hold down the ${K} key. As you breathe out, hold down the ${Ks} key. Use your left hand.`,
    ],
    touch: [
      `As the circle pulses, please tap along with the circle: hold down the ${K} key while the circle expands, and hold down the ${Ks} key while the circle shrinks. Use your left hand.`,
    ],
    // Stage E, DRAFT, needs Norm: the breath arm's two sentences changed as little as possible. Only the breathing
    // instruction differs ("breathe normally"); the keys follow the circle, which the breath arm's keys also do.
    vision_hold: [
      'As the circle pulses, please breathe normally.',
      `As the circle expands, hold down the ${K} key. As the circle shrinks, hold down the ${Ks} key. Use your left hand.`,
    ],
  }[arm]
}

// How the welcome page and instruction page 2 name the circle's movement, by the study's recruitment platform (the
// step setting's `platform`, as endPage below). The pool study says "expand and shrink" throughout, as its instruction
// sentences and cue do (Norm, 2026-12-02). Every other step keeps the test build's "grow and shrink", word for word.
const PULSE_WORDS = { prolific: 'grow and shrink', pool: 'expand and shrink' }
const PLATFORM_WORDS = Object.keys(PULSE_WORDS)

/**
 * The three instruction pages of an arm: [{ heading?, paragraphs }].
 * @param {'vision'|'touch'|'breath'|'vision_hold'} arm
 * @param {number} n  pulses per round, lead-in included
 * @param {{ grow: { label }, shrink: { label } }} keys  config.keys
 * @param {'prolific'|'pool'} [platform]  the step setting's platform; the plain step has none ('prolific')
 */
export function instructionPages(arm, n, keys, platform = 'prolific') {
  const moves = PULSE_WORDS[platform]
  if (!moves) throw new Error(`instructionPages: unknown platform ${JSON.stringify(platform)}`)
  const welcome = {
    heading: 'Welcome to the Sensory Attention Task',
    paragraphs: [
      `In this task you will see a circle ${moves} ${n} times in a row. You will be judging whether things are speeding up, slowing down, or staying the same.`,
    ],
  }
  if (!['vision', 'breath', 'touch', 'vision_hold'].includes(arm)) throw new Error(`instructionPages: unknown arm ${JSON.stringify(arm)}`)
  const doing = doSentences(arm, keys)
  const pulses = `In the task, you will see a circle that “pulses”: it will ${moves} ${n} times in a row.`
  const arms = {
    vision: [
      pulses,
      `We would like you to watch the circle and judge whether it changes speed as it pulses. You should be judging only over those ${n} pulses, not what happened on previous rounds.`,
      'The circle could: (i) speed up, (ii) slow down, or (iii) stay the same speed.',
      doing[0],
    ],
    breath: [
      `${pulses} ${doing[0]}`,
      doing[1],
      `We would like you to notice your breath and judge whether it changes speed as it pulses. You should be judging only over those ${n} breaths, not what happened on previous rounds.`,
      'Your breath could: (i) speed up, (ii) slow down, or (iii) stay the same speed.',
    ],
    touch: [
      `${pulses} ${doing[0]}`,
      `We would like you to notice your finger tapping and judge whether it changes speed as it pulses. You should be judging only over those ${n} pulses, not what happened on previous rounds.`,
      'Your tapping could: (i) speed up, (ii) slow down, or (iii) stay the same speed.',
    ],
    // Stage E, DRAFT, needs Norm: the breath arm's page, with its two key sentences (doSentences above) and, for what is
    // judged, the vision arm's two sentences word for word (the circle, not the breath, is what is judged here).
    vision_hold: [
      `${pulses} ${doing[0]}`,
      doing[1],
      `We would like you to watch the circle and judge whether it changes speed as it pulses. You should be judging only over those ${n} pulses, not what happened on previous rounds.`,
      'The circle could: (i) speed up, (ii) slow down, or (iii) stay the same speed.',
    ],
  }
  const responses = {
    paragraphs: [
      `After each set of circles, you will be asked if things: slowed down (${cap('left arrow')}), stayed the same (${cap('up arrow')}), or sped up (${cap('right arrow')}). There will be a picture to remind you.`,
      'Keep your right hand on the arrow keys.',
      'The next round starts as soon as you answer. If you need a break, take it before you answer.',
    ],
  }
  return [welcome, { paragraphs: arms[arm] }, responses]
}

export const CONTINUE_HINT = `Press the ${cap('space bar')} to continue.`

export const PRACTICE_INTRO = 'First, three practice rounds. In these, the changes are large and easy to see.'

export const PRACTICE_FEEDBACK = {
  speeding: 'In that round, the circle sped up.',
  slowing: 'In that round, the circle slowed down.',
  no_change: 'In that round, the circle stayed the same speed.',
}

export const READY = 'That’s the end of the practice. In the task, the changes are often much smaller, and sometimes there is no change at all. Just give your best guess.'

/** The cue line during practice circles (the test build showed it in practice only). */
export function pacerReminder(arm, keys) {
  if (arm === 'vision') return 'Just watch the circle.'
  const K = cap(keys.grow.label), Ks = cap(keys.shrink.label)
  // vision_hold (Stage E): the breath cue with the circle in place of the breath; "expands", the pool study's word
  // (Norm, 2026-12-02; the arm runs only in the pool study)
  if (arm === 'vision_hold') return `Hold ${K} as the circle expands, ${Ks} as the circle shrinks`
  return arm === 'breath'
    ? `Hold ${K} as you breathe in, ${Ks} as you breathe out`
    : `Hold ${K} while the circle grows, ${Ks} while the circle shrinks`
}

// ── Compliance reminders (compliance.js decides when). Wording only from the texts above. ──

/**
 * The line shown during the fixation of the trial after a non-compliant one (gone when the circle starts to
 * move). Touch and breath: the practice cue, pacerReminder. Vision: the vision instruction page's last
 * paragraph, "Please just watch the circle. Do not press any keys while the circle is pulsing."
 */
export function complianceLine(arm, keys) {
  return arm === 'vision' ? doSentences('vision', keys)[0] : pacerReminder(arm, keys)
}

/**
 * The full-page reminder after a run of non-compliant trials: the arm's instruction-page sentences on what to
 * do while the circle pulses, word for word (touch: the tap-along sentences of its first paragraph; breath:
 * the breathe-along sentences and the W/S paragraph; vision: "Please just watch the circle. ..."). Shown with
 * the Continue button and CONTINUE_HINT, like every other page; no heading (there is none to reuse).
 */
export function armReminderPage(arm, keys) {
  const p = doSentences(arm, keys)
  if (!p) throw new Error(`armReminderPage: unknown arm ${JSON.stringify(arm)}`)
  return { paragraphs: p.slice() }
}

// ── Full screen (fullscreen.js). The test build's own sentences, 6_online_pilot/js/app.js: `enter` is the
// message of ensureFullscreen('The task runs in full screen.') (l. 338), `return` the one shown between trials
// (l. 217), and `hint` the line every one of those pages had (l. 192), with the space bar drawn as a key cap. On
// these pages `hint` takes the place of CONTINUE_HINT; the button is CONTINUE, as on every page. The test build's
// third message, 'The task needs full screen.' (l. 355, before the main trials), is not used: here the page
// between trials comes before every trial, practice included, so `return` covers that case too. ──
export const FULLSCREEN = {
  enter: 'The task runs in full screen.',
  return: 'The task needs full screen. Please return to full screen to continue.',
  hint: `Press the ${cap('space bar')} to switch to full screen.`,
}

/** The answer screen. Words as on the test build's picture (img/SpeedImg.png); the icons are drawn in the step. */
export const ANSWER_QUESTION = 'Did you sense a change?'
export const ANSWER_LABELS = { slowed: 'slower', same: 'same', sped_up: 'faster' }
/** What the answer screen shows, for screen readers. */
export const ANSWER_PICTURE_ALT = 'Did you sense a change? Left arrow: slower. Up arrow: same. Right arrow: faster.'

// ── Stage C: the break, the practice gate and the time limit (Norm, 2026-11-19) ──
// The test build had no break page, no practice gate and no time limit. Sources, sentence by sentence:
//   BREAK                    NEW. The pool study's (breakPageFor) adds "the first part" (2026-12-03).
//   PRACTICE_RETRY           first sentence NEW; then the arm's key instruction, armReminderPage (instruction-page
//                            sentences, word for word, as the compliance page uses them). The pool study puts one more NEW
//                            sentence first, PRACTICE_RETRY_WHY (2026-12-03).
//   PRACTICE_FAILED          first sentence NEW, opening as the consent decline message does ("Sorry, but you ...");
//                            second sentence: that decline message's own ending, as in the draft-2 consent for
//                            Protocol #49227 (8_consent_debrief_49227/build_forms_docx_draft2.py: "Otherwise,
//                            please just close the browser window to exit and return your submission on Prolific."),
//                            with "Otherwise," dropped.
//   TIME_LIMIT               first sentence NEW; second as PRACTICE_FAILED's.

// The pool study's reason for another practice set (Norm, 2026-12-03). NEW.
const PRACTICE_RETRY_WHY = 'You did not hold the keys in time with the circle closely enough.'

export const BREAK = {
  paragraphs: ['You are halfway through. Take a break if you like, and continue when you are ready.'],
}

/**
 * The break page halfway through the adaptive trials. In the pool study the session has a second part after them,
 * so its page says "the first part" (Norm, 2026-12-03); every other step keeps BREAK word for word.
 * @param {'prolific'|'pool'} [platform]  the step setting's platform; the plain step has none ('prolific')
 */
export function breakPageFor(platform = 'prolific') {
  if (!PLATFORM_WORDS.includes(platform)) throw new Error(`breakPageFor: unknown platform ${JSON.stringify(platform)}`)
  if (platform !== 'pool') return BREAK
  return { paragraphs: ['You are halfway through the first part. Take a break if you like, and continue when you are ready.'] }
}

/**
 * The page before another practice set: one new line, then the arm's own instruction sentences. The pool study
 * (platform 'pool') first says why the practice repeats (Norm, 2026-12-03); every other step keeps the page word
 * for word.
 * @param {'prolific'|'pool'} [platform]  the step setting's platform; the plain step has none ('prolific')
 */
export function practiceRetryPage(arm, keys, platform = 'prolific') {
  if (!PLATFORM_WORDS.includes(platform)) throw new Error(`practiceRetryPage: unknown platform ${JSON.stringify(platform)}`)
  return { paragraphs: [
    ...(platform === 'pool' ? [PRACTICE_RETRY_WHY] : []),
    'Let’s do the practice rounds once more.',
    ...armReminderPage(arm, keys).paragraphs,
  ] }
}

const RETURN_ON_PROLIFIC = 'Please just close the browser window to exit and return your submission on Prolific.'

export const PRACTICE_FAILED = {
  paragraphs: ['Sorry, but you cannot continue with the study.', RETURN_ON_PROLIFIC],
}

/** The run stopped after more than INTERRUPTION_POLICY.maxWithheld interrupted trials (review item 2). First
 *  sentence NEW; second as PRACTICE_FAILED's. */
export const INTERRUPTION_CAP = {
  paragraphs: ['Sorry, this part of the session has stopped, because it was interrupted too many times.', RETURN_ON_PROLIFIC],
}

export const TIME_LIMIT = {
  paragraphs: ['The time limit for this task has been reached, so the task has ended.', RETURN_ON_PROLIFIC],
}

// ── Stage D: the same pages in a participant-pool study (stepSettings.js, platform 'pool'). ──
// A pool participant has no Prolific submission to return, so these pages close with the first half of that
// sentence only. A pool participant who stops early still gets their course credit, so every pool page that ends
// the session early says so in its own paragraph, just before the closing line (Norm, 2026-12-03, from live
// testing). The Prolific pages never promise anything and stay word for word.
const CLOSE_WINDOW = 'Please just close the browser window to exit.'
const POOL_CREDIT = 'You will still receive your credit.'
const POOL_TIME_LIMIT_NEXT = 'Please press Continue to answer a few short questions and finish the study.'

/** The page that ends the session early for a result status, in the study's recruitment platform's wording, or null. */
export function endPage(status, platform = 'prolific') {
  const page = { practice_failed: PRACTICE_FAILED, timed_out: TIME_LIMIT, engine_changed: ENGINE_CHANGED, interruption_cap: INTERRUPTION_CAP,
    chain_broken: CHAIN_BROKEN }[status]
  if (!page) return null
  if (platform !== 'pool') return page
  // A pool participant stopped by the time limit goes on to the session's remaining steps (questionnaires and the
  // debrief) instead of closing the window (Norm, 2026-12-09): 8 of the first 33 pool starters hit the limit and,
  // with no Continue, never saw the debrief. `continues` puts the Continue button on the page; the step then
  // completes with status 'timed_out'. Every other early end still closes the window.
  if (status === 'timed_out') return { paragraphs: [page.paragraphs[0], POOL_CREDIT, POOL_TIME_LIMIT_NEXT], continues: true }
  const paragraphs = page.paragraphs.map(p => (p === RETURN_ON_PROLIFIC ? CLOSE_WINDOW : p))
  // the credit line goes before the closing line, the last paragraph of every one of these pages
  return { paragraphs: [...paragraphs.slice(0, -1), POOL_CREDIT, paragraphs[paragraphs.length - 1]] }
}

// ── NEW: not in the test build ─────────────────────────────────────────────

/** Touch, breath and vision_hold arms: the next round waits until W and S are up. */
export function releaseKeysCue(keys) {
  return `Let go of ${cap(keys.grow.label)} and ${cap(keys.shrink.label)} to start.`
}

export const CONTINUE = 'Continue'

export const DONE = {
  heading: 'Thank you',
  paragraphs: ['You have finished this part of the study.'],
}

// Device check (the test build's wording, app.js deviceProblem). small_screen's second sentence is NEW (pre-launch
// review, 2026-12-03): a laptop whose display scaling or zoom makes the screen read as under 800 x 500 can often fix it.
export const DEVICE = {
  mobile: 'This study needs a desktop or laptop computer with a physical keyboard. It cannot be done on a phone or tablet.',
  small_screen: 'This study needs a screen of at least 800 × 500 pixels. On a laptop or desktop computer, try zooming out in your browser or lowering the display scaling in your computer’s settings, then reload this page.',
}

// The pool study's welcome page (Norm, 2026-12-03). NEW. Not a page of this step: SessionEntry shows it before the
// consent form, for a study whose studies.welcome_page names it (src/lib/welcomePages.js, key 'bcat_pool'), with the
// device check above on it: a phone, a tablet or a small screen gets DEVICE's message there and no Continue. The
// step's own check stays, as the second guard.
export const POOL_STUDY_WELCOME = Object.freeze({
  heading: 'Welcome to the Sensory Attention Study',
  paragraphs: Object.freeze([
    'This study takes about 45 minutes and is done in one sitting.',
    'You need a desktop or laptop computer with a physical keyboard. It cannot be done on a phone or tablet.',
    'Please find a quiet place where you will not be interrupted, and close other programs and tabs.',
  ]),
})

export const ERRORS = {
  no_arm: 'This part of the session could not start. Please reload the page. If it happens again, contact the research team.',
  engine: 'Sorry, something went wrong and this part of the session stopped. Please contact the research team.',
}
// The same words as no_arm, for a step that cannot read or save its data (Stage C: no enrollment, tables missing,
// the saved session could not be read). Not new text.
ERRORS.start = ERRORS.no_arm

// ── Stage C: saving and resume. NEW except where noted. ──
/** While a saved session is replayed after a reload (a full session takes about 8 s). NEW. */
export const RESTORING = 'Picking up where you left off…'
/** While the last rows are saved. NEW. */
export const SAVING = 'Saving your answers…'
/** Rows still unsaved: the step waits here until they are. "Please check your connection and try again." and
 *  "Try again" are SaveRetryBanner's (src/components/study/SaveRetryBanner.jsx); the first sentence is NEW. */
export const SAVE_FAILED = {
  message: 'Some of your answers have not been saved yet. Please check your connection and try again.',
  retry: 'Try again',
}
/** A resume refused because the task changed after the session started (engine version or config). First
 *  sentence NEW; the second is ERRORS.engine's last sentence. */
export const ENGINE_CHANGED = {
  paragraphs: ['Sorry, this part of the session cannot be continued, because the task was updated after you started it.', 'Please contact the research team.'],
}
/** A resume refused because the saved trials have a gap or an overlap (resume.js engineTrialBreak), so the session
 *  cannot be rebuilt. First sentence NEW, built as ENGINE_CHANGED's; the second is ENGINE_CHANGED's. */
export const CHAIN_BROKEN = {
  paragraphs: ['Sorry, this part of the session cannot be continued, because some of your earlier answers were not saved correctly.', 'Please contact the research team.'],
}

// ── Stage R: Part B, the rating trials (Norm, 2026-11-29). ALL DRAFT, NEW: the wording is not final. ──
// The rating's question and end labels are settings (config.part_b.rating; these are their defaults, the brief's
// own words). `about` is the rating question as the other Part B texts refer to it ("the question about how
// awake you feel"); it goes with the question and changes with it.
export const RATING_DEFAULTS = Object.freeze({
  question: 'How awake do you feel right now?',
  label_low: 'Not at all awake',
  label_high: 'Extremely awake',
  about: 'how awake you feel',
})

/** The rating screen's button, and the line under the scale. NEW, draft. */
export const RATING_CONFIRM = 'Confirm'
export function ratingHint(scale) {
  return scale === 'points' ? 'Click a number, then press Confirm.' : 'Click on the line, then press Confirm.'
}

// Stage E (Norm's draft for the pool study, 2026-12-01): the line is called a line, as the hint under it says ("Click on
// the line, then press Confirm."); the points scale keeps "scale".
const scaleWord = rating => (rating.scale === 'line' ? 'line' : 'scale')

/**
 * The page between Part A and Part B. It counts as a break (session.js records how long it was up). NEW, draft.
 * @param {{ question: string, label_low: string, label_high: string, about: string }} rating  config.part_b.rating
 * @param {{ counterbalanced: boolean, practice: boolean }} o
 */
export function partBIntroPage(rating, { counterbalanced = true, practice = true } = {}) {
  return {
    heading: 'Part 2',
    paragraphs: [
      'You have finished the first part. Take a break if you like, and continue when you are ready.',
      `The second part has the same rounds, with one more question each time: “${rating.question}” You answer it on a ${scaleWord(rating)} from “${rating.label_low}” to “${rating.label_high}”. Click on the ${scaleWord(rating)}, then press Confirm. There are no right or wrong answers.`,
      ...(counterbalanced
        ? [`In some blocks of rounds the question about ${rating.about} comes first, and in others the question “${ANSWER_QUESTION}” comes first. Each block starts with a line that says which.`]
        : []),
      ...(practice ? ['First, two practice rounds.'] : []),
    ],
  }
}

/** The one line that opens each Part B block (a page with Continue). NEW, draft. */
export function blockLine(order, rating) {
  return order === 'rating_first'
    ? `In this block, the question about ${rating.about} comes first.`
    : `In this block, the question “${ANSWER_QUESTION}” comes first.`
}

/**
 * The page that opens each Part B block. The pool study (platform 'pool') first says which block it is, "Block 2 of
 * 6", as its own line (Norm, 2026-12-03: the session's step label had been read as a block counter); every other
 * step keeps the one line (blockLine) word for word. The Part B practice trials are not a block and have no such page.
 * @param {{ block: number, order: string }} b  the plan's block (partB.js; block is 1-based)
 * @param {{ n_blocks: number, rating: object }} partB  config.part_b
 * @param {'prolific'|'pool'} [platform]  the step setting's platform; the plain step has none ('prolific')
 */
export function blockIntroPage(b, partB, platform = 'prolific') {
  if (!PLATFORM_WORDS.includes(platform)) throw new Error(`blockIntroPage: unknown platform ${JSON.stringify(platform)}`)
  const n = partB.n_blocks
  if (platform === 'pool' && !(Number.isInteger(b.block) && b.block >= 1 && b.block <= n)) {
    throw new Error(`blockIntroPage: block ${JSON.stringify(b.block)} is not one of 1 to ${n}`)
  }
  return { paragraphs: [
    ...(platform === 'pool' ? [`Block ${b.block} of ${n}`] : []),
    blockLine(b.order, partB.rating),
  ] }
}
