// ── Game suggestion after a check-in ──────────────────────────────────────────
// One entry per label getCompositeLabel() can return, so nothing falls through.
// Until 2026-12-24 this was keyed on moods the wheel no longer uses (happy,
// content, bored, stressed): Good, Alert, Still and Bad matched nothing, and 63%
// of check-ins got the neutral line, including people who had just said "Bad".
// suggestions.test.mjs walks the wheel's own labels and fails if one is missing.
//
// `needs` names a gate from data/games.js; `instead` is offered while that gate
// is closed, so the button never leads to a locked game.

const FACE_READ = {
  title: 'Face Read', path: '/games/face-read', needs: 'still_water',
  desc: "You're sharp right now — a good moment to read emotions.",
  instead: {
    title: 'Pond Watch', path: '/games/pond-watch',
    desc: "You're sharp right now — a good moment for some quick watching.",
  },
}

const FARM_JOY_LOW = {
  title: 'Farm Joy', path: '/games/farm-joy',
  desc: 'Connecting with what matters can help on harder days.',
}

const DRIFT = {
  title: 'Drift', path: '/games/drift',
  desc: 'A steady state is great for tuning into felt time.',
}

export const SUGGESTION_FOR = {
  Excited: FACE_READ,
  Alert:   FACE_READ,
  Good:    { title: 'Farm Joy', path: '/games/farm-joy', desc: 'A good moment to look at what you value.' },
  Calm:    { title: 'Farm Joy', path: '/games/farm-joy', desc: 'A calm mind is perfect for values work.' },
  Still:   DRIFT,
  neutral: DRIFT,
  Sad:     FARM_JOY_LOW,
  Bad:     FARM_JOY_LOW,
  Tense: {
    title: 'Ebb & Flow', path: '/games/ebb-flow', needs: 'first_contact',
    desc: 'A few breaths in Ebb & Flow can help settle things.',
    instead: {
      title: 'Contact', path: '/games/first-contact',
      desc: 'Contact is a minute of breathing together with your Ripple.',
    },
  },
}

// `unlocked` is { still_water: bool, first_contact: bool }. An unknown state
// counts as locked: the fallback game is open to everyone.
export function suggestionFor(label, unlocked = {}) {
  const s = SUGGESTION_FOR[label] ?? SUGGESTION_FOR.neutral
  return s.needs && !unlocked[s.needs] ? s.instead : s
}
