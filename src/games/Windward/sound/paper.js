// The one-shot sounds, worked out sample by sample. Three things make paper sound like
// paper: a rub (noise whose pitch follows the hand's speed), a crackle (hundreds of
// fibres letting go at uneven times) and a body (the sheet, or the bench under it).

import { crackle, ease, filter, hump, lerp, mix, ping, secs, settle, shape, wander, white } from './dsp.js'
import { PAPER_PEAK } from './levels.js'

const rub = (rand, fs, len, f, q, env) => shape(filter(white(Math.round(len * fs), rand), fs, 'band', f, q), fs, env)
const vary = (rand, v, by = 0.12) => v * lerp(1 - by, 1 + by, rand())
// Rounds off the top, and takes out rumble no phone can play.
const soften = (x, fs, hz) => filter(filter(x, fs, 'low', hz, 0.6), fs, 'high', 110, 0.6)

function cut(rand, fs) {
  const len = vary(rand, 0.46)
  const x = secs(len, fs)
  const close = len - 0.09
  const speed = (t) => hump(t, close, 0.07, 0.06) * lerp(0.7, 1, t / close)
  const bite = wander(rand, len, 34)
  mix(x, rub(rand, fs, len, (t) => lerp(1500, 3000, ease(t / close)), 0.9, (t) => speed(t) * (0.35 + 0.65 * bite(t))))
  mix(x, rub(rand, fs, len, 750, 0.8, speed), 0.5)
  crackle(x, fs, rand, { to: close, rate: (t) => 900 * speed(t), hz: [1400, 5200], decay: [0.0004, 0.0016], amp: 2, tail: 1.5 })
  // The blades meeting: small and dull, not a ring.
  for (const [hz, a] of [[1130, 0.16], [2350, 0.12], [3900, 0.06]]) ping(x, fs, close, vary(rand, hz, 0.04), 0.009, a)
  return soften(x, fs, 7500)
}

function fold(rand, fs) {
  const len = vary(rand, 0.72)
  const x = secs(len, fs)
  const over = len * 0.36
  // The sheet bends over, then a thumb runs along the crease.
  mix(x, rub(rand, fs, len, (t) => lerp(320, 700, ease(t / over)), 0.7, (t) => hump(t, over + 0.08, 0.12, 0.14)), 0.8)
  crackle(x, fs, rand, { from: 0.03, to: over, rate: () => 90, hz: [700, 3200], decay: [0.0008, 0.004], amp: 1.8, tail: 1.3 })
  const run = (t) => hump(t - over, len - over, 0.08, 0.16)
  mix(x, rub(rand, fs, len, (t) => lerp(1100, 1900, run(t)), 0.9, (t) => (t > over ? run(t) : 0)), 0.6)
  crackle(x, fs, rand, { from: over, to: len - 0.05, rate: (t) => 420 * run(t), hz: [1200, 4200], decay: [0.0004, 0.0016], amp: 1.6, tail: 1.6 })
  return soften(x, fs, 6500)
}

function tear(rand, fs) {
  const len = vary(rand, 0.62)
  const x = secs(len, fs)
  const pull = wander(rand, len, 13)
  const env = (t) => hump(t, len - 0.03, 0.06, 0.1) * (0.4 + 0.6 * pull(t))
  crackle(x, fs, rand, { to: len - 0.04, rate: (t) => 1500 * env(t), hz: [800, 5200], decay: [0.0003, 0.002], amp: 3.2, tail: 1.3 })
  mix(x, rub(rand, fs, len, (t) => lerp(1100, 2000, t / len) * lerp(0.85, 1.15, pull(t)), 0.8, env), 0.36)
  mix(x, rub(rand, fs, len, 480, 0.8, env), 0.3)
  return soften(x, fs, 7000)
}

function slide(rand, fs) {
  const len = vary(rand, 0.55)
  const x = secs(len, fs)
  const speed = (t) => hump(t, len, 0.16, 0.24)
  const grain = wander(rand, len, 60)
  mix(x, rub(rand, fs, len, (t) => lerp(450, 1250, speed(t)), 0.7, (t) => speed(t) * (0.6 + 0.4 * grain(t))))
  mix(x, rub(rand, fs, len, (t) => lerp(1500, 2800, speed(t)), 0.8, speed), 0.22)
  return soften(x, fs, 5000)
}

function pin(rand, fs) {
  const x = secs(0.24, fs)
  // The point goes through the sheet, then the head meets the board.
  crackle(x, fs, rand, { from: 0.004, to: 0.014, rate: () => 900, hz: [1500, 4000], decay: [0.0004, 0.0012], amp: 0.7 })
  // It never meets quite the same bit of board twice.
  const at = lerp(0.024, 0.036, rand()), board = vary(rand, 1, 0.16)
  for (const [hz, d, a] of [[215, 0.016, 1], [390, 0.012, 0.8], [640, 0.009, 0.6], [1180, 0.005, 0.3]]) ping(x, fs, at, vary(rand, hz * board, 0.07), d, vary(rand, a, 0.3))
  mix(x, rub(rand, fs, 0.05, 600, 0.6, (t) => hump(t, 0.05, 0.003, 0.04)), 0.4, at, fs)
  return x
}

function stitch(rand, fs) {
  const len = vary(rand, 0.5)
  const x = secs(len, fs)
  crackle(x, fs, rand, { from: 0.004, to: 0.02, rate: () => 700, hz: [900, 2600], decay: [0.0006, 0.002], amp: 0.8 })
  // Twisted thread through a hole: a rub with a fine rib, quick then slowing.
  const from = 0.07
  const speed = (t) => (t < from ? 0 : hump(t - from, len - from, 0.05, 0.28))
  let turn = 0
  const rib = secs(len, fs)
  for (let i = 0; i < rib.length; i++) { turn += lerp(90, 260, speed(i / fs)) / fs; rib[i] = 0.35 + 0.65 * (1 - (turn % 1)) ** 2 }
  const thread = rub(rand, fs, len, (t) => lerp(1100, 2300, speed(t)), 1.6, speed)
  for (let i = 0; i < thread.length; i++) thread[i] *= rib[i]
  mix(x, thread, 1)
  mix(x, rub(rand, fs, len, 620, 1, speed), 0.3)
  return soften(x, fs, 5500)
}

function stamp(rand, fs) {
  const x = secs(0.42, fs)
  for (const [hz, d, a] of [[118, 0.03, 0.8], [196, 0.026, 0.9], [335, 0.018, 0.8], [610, 0.01, 0.5]]) ping(x, fs, 0.004, vary(rand, hz, 0.05), d, a)
  shape(x, fs, (t) => ease((t - 0.003) / 0.012))        // rubber is soft: it lands, it does not knock
  mix(x, rub(rand, fs, 0.09, 520, 0.6, (t) => hump(t, 0.09, 0.006, 0.07)), 0.7, 0.002, fs)
  // The rubber lifting off wet ink.
  const lift = vary(rand, 0.2)
  crackle(x, fs, rand, { from: lift, to: lift + 0.1, rate: (t) => 420 * hump(t - lift, 0.1, 0.02, 0.07), hz: [700, 2200], decay: [0.0008, 0.003], amp: 0.3 })
  return soften(x, fs, 4000)
}

// A kite taking the air. `parts` is the kite that was made, as [rest, in, pause, out] in
// ms or the same as an object. Only its own outline is heard: a wide kite flaps slower, a
// tall one a little higher. There is nowhere to say whether it fit.
function flight(rand, fs, { parts } = {}) {
  const [rest, up, pause, down] = Array.isArray(parts) ? parts : [parts?.rest ?? 2000, parts?.in ?? 4000, parts?.pause ?? 2000, parts?.out ?? 4000]
  const tall = up + down, wide = rest + pause
  const spread = wide / Math.max(1, wide + tall)
  const len = 1.35
  const x = secs(len, fs)
  const body = lerp(560, 400, spread)
  const fill = (t) => hump(t, 0.5, 0.16, 0.3)
  mix(x, rub(rand, fs, len, (t) => lerp(body * 0.6, body * 1.4, fill(t)), 0.8, (t) => (t < 0.5 ? fill(t) : 0)), 1.2)
  // Then the sail flutters, uneven, and thins out as it climbs.
  let flap = 0
  const beat = lerp(17, 10, spread)
  const uneven = wander(rand, len, 6)
  const gate = secs(len, fs)
  for (let i = 0; i < gate.length; i++) {
    const t = i / fs
    flap += beat * lerp(0.75, 1.25, uneven(t)) / fs
    gate[i] = (0.5 - 0.5 * Math.cos(2 * Math.PI * flap)) ** 3
  }
  const away = (t) => ease((t - 0.18) / 0.15) * Math.exp(-Math.max(0, t - 0.35) / 0.36) * ease((len - t) / 0.2)
  const sail = rub(rand, fs, len, (t) => lerp(1300, 850, t / len), 0.7, away)
  for (let i = 0; i < sail.length; i++) sail[i] *= 0.12 + 0.88 * gate[i]
  mix(x, sail, 0.9)
  crackle(x, fs, rand, { from: 0.2, to: len - 0.1, rate: (t) => 260 * away(t) * gate[Math.min(gate.length - 1, Math.round(t * fs))], hz: [900, 3400], decay: [0.0005, 0.002], amp: 0.5 })
  return soften(x, fs, 5000)
}

function string(rand, fs) {
  const len = vary(rand, 1.05)
  const x = secs(len, fs)
  const speed = (t) => hump(t, len, 0.18, 0.6)
  const uneven = wander(rand, len, 9)
  // Line off a wooden reel: a soft tick for each turn, close enough together to purr.
  let turn = rand(), last = 0
  for (let i = 0; i < x.length; i++) {
    const t = i / fs
    turn += lerp(14, 62, speed(t)) * lerp(0.9, 1.1, uneven(t)) / fs
    if (Math.floor(turn) !== last) {
      last = Math.floor(turn)
      const a = speed(t) * lerp(0.6, 1, rand())
      ping(x, fs, t, vary(rand, 480, 0.05), 0.006, a * 0.6)
      ping(x, fs, t, vary(rand, 1050, 0.05), 0.003, a * 0.3)
    }
  }
  mix(x, rub(rand, fs, len, (t) => lerp(700, 1700, speed(t)), 0.9, speed), 0.45)
  return soften(x, fs, 4500)
}

function pencil(rand, fs) {
  const len = vary(rand, 0.58)
  const x = secs(len, fs)
  const speed = (t) => hump(t, len, 0.05, 0.16) * lerp(0.75, 1, 1 - Math.abs(2 * t / len - 0.9))
  const tooth = wander(rand, len, 170)
  const hand = wander(rand, len, 16)
  // Most of a pencil is the table under it, near 1 kHz, not hiss. The point skips over the
  // tooth of the paper, so it is grains with a little rub between them.
  crackle(x, fs, rand, { to: len - 0.05, rate: (t) => 950 * speed(t) * hand(t), hz: [560, 2100], decay: [0.0008, 0.0026], amp: 1.6, tail: 1.3 })
  mix(x, rub(rand, fs, len, (t) => lerp(700, 1200, speed(t)), 1.1, (t) => speed(t) * (0.3 + 0.7 * tooth(t)) * (0.5 + 0.5 * hand(t))), 0.55)
  mix(x, rub(rand, fs, len, 2900, 0.8, (t) => speed(t) * (0.2 + 0.8 * tooth(t))), 0.13)
  ping(x, fs, 0.004, vary(rand, 760, 0.05), 0.007, 0.35)
  return soften(x, fs, 6000)
}

// Tracing paper is thin and stiff: less body, more crinkle, and a breath of air under it.
function traceDown(rand, fs) {
  const len = vary(rand, 0.72)
  const x = secs(len, fs)
  const land = len * 0.42
  mix(x, rub(rand, fs, len, (t) => lerp(900, 380, ease(t / land)), 0.7, (t) => hump(t, land + 0.12, 0.16, 0.16)), 0.8)
  crackle(x, fs, rand, { from: 0.05, to: len - 0.12, rate: (t) => 150 * Math.exp(-(((t - land) / 0.11) ** 2)) + 26, hz: [1700, 6200], decay: [0.0006, 0.0035], amp: 1.8, tail: 1.3 })
  mix(x, rub(rand, fs, len, 1900, 0.8, (t) => (t > land - 0.05 ? hump(t - land + 0.05, len - land, 0.05, 0.2) : 0)), 0.35)
  return soften(x, fs, 7000)
}

function traceUp(rand, fs) {
  const len = vary(rand, 0.62)
  const x = secs(len, fs)
  crackle(x, fs, rand, { from: 0.02, to: len - 0.15, rate: (t) => 190 * Math.exp(-(((t - 0.12) / 0.1) ** 2)) + 34, hz: [1700, 6200], decay: [0.0006, 0.0035], amp: 1.9, tail: 1.3 })
  mix(x, rub(rand, fs, len, (t) => lerp(420, 1150, ease(t / len)), 0.7, (t) => hump(t, len, 0.24, 0.24)), 0.55)
  mix(x, rub(rand, fs, len, 2100, 0.8, (t) => hump(t, 0.3, 0.06, 0.2) * (t < 0.3)), 0.2)
  return soften(x, fs, 7000)
}

// The set's switch: a worn toggle, and the case it sits in.
function radioSwitch(rand, fs) {
  const x = secs(0.2, fs)
  for (const [at, a] of [[0.004, 0.45], [0.032, 1]]) {
    for (const [hz, d, b] of [[310, 0.009, 0.8], [720, 0.006, 0.8], [1650, 0.004, 0.45]]) ping(x, fs, at, vary(rand, hz, 0.05), d, a * b)
  }
  mix(x, rub(rand, fs, 0.03, 900, 0.7, (t) => hump(t, 0.03, 0.002, 0.025)), 0.35, 0.032, fs)
  return soften(x, fs, 4000)
}

// Turning the dial between two voices: static that opens and closes, and a thin whistle
// that slides down to nothing as the set settles. No speech, no tune.
function radioTune(rand, fs) {
  const len = vary(rand, 1.5, 0.08)
  const x = secs(len, fs)
  const busy = wander(rand, len, 7)
  const env = (t) => hump(t, len, 0.22, 0.45)
  mix(x, rub(rand, fs, len, (t) => lerp(700, 1700, busy(t)), 1.1, (t) => env(t) * (0.25 + 0.75 * busy(t))))
  crackle(x, fs, rand, { from: 0.1, to: len - 0.3, rate: (t) => 70 * busy(t), hz: [700, 2600], decay: [0.0008, 0.004], amp: 0.8, tail: 1.5 })
  const away = [vary(rand, 1500, 0.2), vary(rand, 900, 0.2)]
  const meet = [len * 0.42, len * 0.8]
  for (let k = 0; k < 2; k++) {
    let phase = 0
    for (let i = 0; i < x.length; i++) {
      const t = i / fs
      const hz = Math.abs(meet[k] - t) / meet[k] * away[k]
      phase += 2 * Math.PI * hz / fs
      const near = Math.exp(-(((t - meet[k]) / 0.2) ** 2))
      x[i] += Math.sin(phase) * near * ease(hz / 260) * 0.05
    }
  }
  return filter(soften(x, fs, 3200), fs, 'high', 260, 0.7)
}

// lufs: how loud. takes: how many different ones are kept, so none plays twice running.
export const PAPER = {
  cut: { make: cut, lufs: -38, takes: 4 },
  fold: { make: fold, lufs: -39, takes: 4 },
  tear: { make: tear, lufs: -38, takes: 4 },
  slide: { make: slide, lufs: -40, takes: 4 },
  pin: { make: pin, lufs: -40, takes: 4 },
  stitch: { make: stitch, lufs: -40, takes: 4 },
  stamp: { make: stamp, lufs: -37, takes: 2 },
  flight: { make: flight, lufs: -38, takes: 0 },
  string: { make: string, lufs: -40, takes: 3 },
  pencil: { make: pencil, lufs: -40, takes: 4 },
  traceDown: { make: traceDown, lufs: -39, takes: 3 },
  traceUp: { make: traceUp, lufs: -39, takes: 3 },
  radioSwitch: { make: radioSwitch, lufs: -40, takes: 2 },
  radioTune: { make: radioTune, lufs: -39, takes: 4 },
}

export const makePaper = (name, fs, rand, opts) => settle(PAPER[name].make(rand, fs, opts), fs, PAPER[name].lufs, PAPER_PEAK)
