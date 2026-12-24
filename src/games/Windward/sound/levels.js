// Every level in the game, in one place. Loudness is the loudest 400 ms, in LUFS, at
// full device volume. A voice sits at -18, as the passages were made.
export const VOICE = -18

export const LEVELS = {
  bell: -28,
  stampBell: -30,
  farBell: -37,
  bed: -45,
  breeze: -41,
  carrier: -45,
}

// How far things step back while a voice is speaking, in dB.
export const DUCK = { bells: -4, rest: -12, before: 0.35, down: 0.12, after: 0.25, up: 0.6 }

// No single paper sound may reach above this, in dBFS.
export const PAPER_PEAK = -20
