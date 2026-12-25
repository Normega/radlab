// ── BCAT scanner pilot: participant wording ─────────────────────────────────
// ALL NEW TEXT HERE IS A DRAFT FOR NORM. Sentences that exist in the live task are imported from its texts.js, so the
// two studies say the same thing where they mean the same thing. [[X]] draws a key cap.
//
// The two instruction groups differ in exactly these places and nowhere else:
//   READY[group]       the last page before the threshold trials
//   REMINDER[group]    one line repeated at the start of session 2, before the runs, and at each pause
//   pausePage          `strict` also sees how many unchanged rounds it called "same"

import { READY as READY_GUESS, armReminderPage } from '../BcatThreshold/texts.js'

const SMALL = 'That’s the end of the practice. In the task, the changes are often much smaller, and sometimes there is no change at all.'

export const REMINDER = Object.freeze({
  guess: 'Just give your best guess.',
  strict: 'Only answer “slower” or “faster” if you noticed a change. If you would only be guessing, answer “same”.',
})
export const READY = Object.freeze({ guess: READY_GUESS, strict: `${SMALL} ${REMINDER.strict}` })

export const CONFIDENCE_QUESTION = 'How sure are you?'
export const CONFIDENCE_LABELS = Object.freeze(['guessing', 'not very sure', 'fairly sure', 'very sure'])
export const CONFIDENCE_ALT = 'How sure are you? Press 1 for guessing, 2 for not very sure, 3 for fairly sure, 4 for very sure.'

export const PRACTICE_INTRO_1 = 'First, three practice rounds. In these, the changes are large and easy to see.'

/** Session 2's opening page: what to do, as session 1 said it. */
export function recalIntroPage(group, keys) {
  return { heading: 'Welcome back', paragraphs: [
    'This is the same task as last time. The first part takes about 4 minutes.',
    ...armReminderPage('breath', keys).paragraphs,
    `After each set of circles, say whether things slowed down ([[left arrow]]), stayed the same ([[up arrow]]), or sped up ([[right arrow]]). ${REMINDER[group]}`,
  ] }
}

export function runsIntroPage(group) {
  return { heading: 'The main part', paragraphs: [
    'The rounds are now a little different. After the circle stops, please wait: the question comes a few seconds later. Keep looking at the circle until it does.',
    `After you answer, you will be asked how sure you are, from 1 (${CONFIDENCE_LABELS[0]}) to 4 (${CONFIDENCE_LABELS[3]}). Press [[1]], [[2]], [[3]] or [[4]] at the top of the keyboard with your left hand.`,
    REMINDER[group],
    'There are three short parts. First, two practice rounds.',
  ] }
}

/** Before each run: which part, and whether to breathe along or watch. */
export function runIntroPage({ run, n, arm }, keys) {
  return { heading: `Part ${run} of ${n}`, paragraphs: [
    arm === 'breath' ? 'In this part, breathe along with the circle.' : 'In this part, do not breathe along with the circle. Just watch it, and breathe normally.',
    ...armReminderPage(arm, keys).paragraphs,
  ] }
}

/** The pause. Both groups get it at the same moments; only `strict` gets the count. */
export function pausePage(group, { unchanged, said_same }) {
  const count = group === 'strict' && unchanged > 0
    ? [`Since the last page, the pace stayed the same in ${unchanged} ${unchanged === 1 ? 'round' : 'rounds'}. You answered “same” in ${said_same} of them.`, REMINDER.strict]
    : [REMINDER[group]]
  return { paragraphs: ['Take a short break if you like, and continue when you are ready.', ...count] }
}

export const TOO_SOON = 'Thank you for taking part in the first session. The second session is not open yet. Please come back when you receive the invitation on Prolific.'
export const NO_SESSION_1 = 'We could not find your first session, so this part cannot start. Please contact the research team through Prolific.'
