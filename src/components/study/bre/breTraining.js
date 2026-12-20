// Captions for the spoken training and the extra prompts during the 2-minute practice.
// Prototyped Dec 16, 2026; both turned ON for the study by Norm on Dec 20, before recruitment. Changing
// either changes what every participant sees, so never change them part way through recruitment.
// task_start logs which were on. /admin/breath-attention-preview can still toggle them for review.
export const TRAINING_LIVE = Object.freeze({ captions: true, prompts: true })

// One entry per sentence: [second it starts in the recording, text]. The starts are the pauses ffmpeg
// silencedetect finds in the Dec 7 recordings, so a re-rendered recording needs new times.
// breTraining.test.mjs checks that the sentences joined together are exactly the script that was recorded
// (scripts/tts/bre_audio.py).
export const CAPTIONS = Object.freeze({
  bre_train_sf: [
    [0,     'For this part of the study, you will pay attention to your breathing in a particular way, called sense foraging.'],
    [6.57,  'Sense foraging means being curious about the sensory information your body is giving you and exploring how it changes from moment to moment.'],
    [15.12, 'As you breathe, you might notice where you feel movement, any pressure or tension, the temperature of the air, the rhythm of your breathing, the length of each inhale and exhale, or the pauses between breaths.'],
    [27.63, 'There is no particular sensation you need to find.'],
    [30.98, 'If a sensation catches your interest, stay with it and explore it for a while.'],
    [36.34, 'When something else draws your attention, let your attention move there.'],
    [41.01, 'Whenever you notice that your mind has wandered away from your breathing, gently bring it back and continue exploring.'],
  ],
  bre_train_em: [
    [0,     'For this part of the study, you will pay attention to your breathing in a particular way, called breath monitoring.'],
    [6.84,  'Breath monitoring means checking whether your breathing is where it should be.'],
    [11.22, 'You probably have a sense of what calm, normal breathing feels like for you.'],
    [16.10, 'As you breathe, keep comparing your breathing to that standard.'],
    [19.95, 'Is it calm enough, or is it faster, shallower, or more uneven than it should be?'],
    [25.86, 'Is it better or worse than a moment ago?'],
    [28.65, 'Has it settled back to normal yet?'],
    [31.05, 'Your task is to keep judging how well your breathing matches what calm, normal breathing should be.'],
    [37.31, 'Whenever you notice that your mind has wandered away from your breathing, gently bring it back and continue monitoring.'],
  ],
})

/** The sentence being spoken `seconds` into a recording, or '' if it has no captions. */
export function captionAt(audioKey, seconds) {
  let text = ''
  for (const [start, sentence] of CAPTIONS[audioKey] ?? []) if (seconds >= start) text = sentence
  return text
}

/** Spoken and shown above the cross during the practice, at 30, 60 and 90 s of practice time. */
export const PRACTICE_PROMPTS = Object.freeze({
  sf: [
    { at: 30000, audio: 'bre_practice_sf_1', text: 'If your mind has wandered, please bring it back to exploring what you can notice about your breathing in this moment.' },
    { at: 60000, audio: 'bre_practice_sf_2', text: "Can you notice your breathing in some part of your body that you haven't been paying attention to?" },
    { at: 90000, audio: 'bre_practice_sf_3', text: 'What is changing in your breathing right now? Explore whatever catches your interest.' },
  ],
  em: [
    { at: 30000, audio: 'bre_practice_em_1', text: 'If your mind has wandered, please bring it back to judging whether you are breathing at a normal rate.' },
    { at: 60000, audio: 'bre_practice_em_2', text: 'Keep focusing on whether you are breathing calmly, and whether it is better or worse than a few moments ago.' },
    { at: 90000, audio: 'bre_practice_em_3', text: 'Is your breathing as calm as it should be right now? Keep judging how normal it is.' },
  ],
})

/** Every recording bre_main needs for one condition. */
export const trainingAudios = (condition, { prompts } = TRAINING_LIVE) => [
  `bre_train_${condition}`, `bre_cue_${condition}`,
  ...(prompts ? (PRACTICE_PROMPTS[condition] ?? []).map(p => p.audio) : []),
]
