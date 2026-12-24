// Every number of levels 4 and 5 that core/rules.js does not hold. Times in whole ms.
// RULES_LISTEN.md names the rule each comes from. A round's facts carry `version`.

export const LISTEN = Object.freeze({
  version: 'listen-1',

  FIRST_START: 300,        // the voice starts this long after begin at the earliest (L11)
  LAST_START: 1500,        // ...and at the latest
  SPARE: 500,              // the last word is this long before the plan's out-breath ends
  LONG_FROM: 11000,        // a whole breath this long takes the long cut (L12)
  LONG_MAX: 10200,         // the longest speech that fits: what the recordings are tested against
  SHORT_MAX: 5900,

  CALL_AFTER: 300,         // from the kite closing or the last word to the call (L15)
  FADE_IF_LEFT: 3000,      // level 4: more voice left than this fades instead
  FADE_LATE: 400,
  FADE_EXIT: 150,
  FADE_OVER: 100,

  LOAD_WAIT: 4000,         // how long begin may wait for the first sound (L30)
  CAPTION_MAX: 34,         // characters in one phrase (L29)

  REST_ROUNDS: 4,          // a frame stays away this many frame rounds (L32)
  TONES: Object.freeze({ fair: Object.freeze({ p: 3, n: 3 }), all: Object.freeze({ p: 2, n: 2, u: 2 }) }),

  // Waiting for Norm: LN1, LN2, LN3.
  ALL_WEATHER: true,       // the player may turn unpleasant passages on
  SERIAL_FIRST: true,      // level 5 tells its story before it asks about unrelated scenes
  SERIAL_GATES: true,      // a story round needs its question answered rightly
})

// W19. In studies onboarding sets the voice (W20); in open play the player picks by ear.
export const VOICES = Object.freeze({
  a: Object.freeze({ kokoro: 'af_bella', speed: 0.83 }),
  b: Object.freeze({ kokoro: 'am_michael', speed: 0.88 }),
})
// Played when choosing a voice. Not one of the scenes, so no scene is used up.
export const SAMPLE = { id: 'sample', text: 'This is the voice you will hear up here. It talks about ordinary days.' }
