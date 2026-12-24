// A quiet bed for each place: wind through two or three slowly moving filters, and now
// and then one small far thing. Nothing here has a beat. A bed that rose and fell every
// few seconds could pull a breath along with it, so every change is slow and uneven, and
// measure.mjs checks that breathing speeds stay flat.

import { crackle, ease, filter, hump, lerp, mix, ping, secs, settle, shape, wander, white } from './dsp.js'

// ── the small far things ──
const note = (x, fs, at, len, from, to, amp) => {
  let phase = 0
  const start = Math.round(at * fs), n = Math.round(len * fs)
  for (let i = 0; i < n && start + i < x.length; i++) {
    const t = i / fs
    phase += 2 * Math.PI * lerp(from, to, t / len) / fs
    x[start + i] += Math.sin(phase) * amp * hump(t, len, len * 0.3, len * 0.45)
  }
}

const NEAR = {
  // A few falling notes from a hedge a long way off.
  bird(rand, fs) {
    const x = secs(1.1, fs)
    const base = lerp(2700, 3500, rand())
    const count = 2 + Math.floor(rand() * 3)
    let at = 0.01
    for (let k = 0; k < count; k++) {
      const len = lerp(0.07, 0.15, rand())
      const hz = base * lerp(0.92, 1.12, rand())
      note(x, fs, at, len, hz * lerp(1.02, 1.12, rand()), hz * 0.93, lerp(0.5, 1, rand()))
      at += len + lerp(0.05, 0.16, rand())
    }
    return filter(x, fs, 'low', 2600, 0.6)
  },
  // Shed boards settling in the sun.
  creak(rand, fs) {
    const len = lerp(0.3, 0.5, rand())
    const x = secs(len + 0.1, fs)
    for (let t = 0.01; t < len;) {
      const a = hump(t, len, 0.1, 0.2) * lerp(0.4, 1, rand())
      ping(x, fs, t, lerp(400, 430, rand()), 0.01, a)
      ping(x, fs, t, lerp(760, 820, rand()), 0.006, a * 0.6)
      t += lerp(0.009, 0.026, rand())
    }
    return filter(x, fs, 'low', 1100, 0.6)
  },
  // Something in the dry grass, noon.
  hopper(rand, fs) {
    const len = lerp(0.6, 1.3, rand())
    const x = shape(filter(white(Math.round(len * fs), rand), fs, 'band', 5200, 2.5), fs, (t) => hump(t, len, 0.25, 0.35))
    const rate = lerp(24, 33, rand())
    return shape(x, fs, (t) => 0.25 + 0.75 * (0.5 - 0.5 * Math.cos(2 * Math.PI * rate * t)) ** 2)
  },
  // Wire easing against a fence post.
  wire(rand, fs) {
    const x = secs(0.5, fs)
    const hz = lerp(520, 640, rand())
    for (const [m, d, a] of [[1, 0.05, 1], [2.31, 0.03, 0.5], [3.9, 0.012, 0.25]]) ping(x, fs, 0.004, hz * m, d, a)
    return filter(x, fs, 'low', 1800, 0.6)
  },
  // A spit of rain on a tin roof.
  drops(rand, fs) {
    const len = lerp(1.6, 3.4, rand())
    const x = secs(len, fs)
    crackle(x, fs, rand, { from: 0.02, to: len - 0.05, rate: (t) => 26 * hump(t, len, len * 0.4, len * 0.5), hz: [700, 2600], decay: [0.001, 0.003], tail: 1.6 })
    return filter(x, fs, 'low', 2400, 0.6)
  },
  // A shutter shifting on its hook.
  shutter(rand, fs) {
    const x = secs(0.5, fs)
    const taps = rand() < 0.5 ? [0.004] : [0.004, lerp(0.14, 0.24, rand())]
    taps.forEach((at, k) => { for (const [hz, d, a] of [[230, 0.016, 1], [470, 0.01, 0.6], [900, 0.005, 0.25]]) ping(x, fs, at, hz * lerp(0.95, 1.05, rand()), d, a * (k ? 0.5 : 1)) })
    return filter(x, fs, 'low', 1300, 0.6)
  },
  // One cricket, some way down the hill. It stops and starts when it likes.
  cricket(rand, fs) {
    const chirps = 2 + Math.floor(rand() * 6)
    const gap = lerp(0.38, 0.56, rand())
    const hz = lerp(3900, 4400, rand())
    const x = secs(chirps * gap + 0.1, fs)
    for (let c = 0; c < chirps; c++) {
      const loud = ease((c + 1) / 2) * ease((chirps - c) / 2)
      for (let p = 0; p < 3; p++) note(x, fs, 0.01 + c * gap * lerp(0.98, 1.02, rand()) + p * 0.034, 0.024, hz, hz * 0.99, loud)
    }
    return filter(x, fs, 'low', 3000, 0.6)
  },
  // Cloth or paper on a far line.
  flutter(rand, fs) {
    const len = lerp(1, 1.9, rand())
    const uneven = wander(rand, len, 5)
    let turn = 0
    const gate = secs(len, fs)
    for (let i = 0; i < gate.length; i++) { turn += lerp(6, 13, uneven(i / fs)) / fs; gate[i] = (0.5 - 0.5 * Math.cos(2 * Math.PI * turn)) ** 3 }
    const x = shape(filter(white(gate.length, rand), fs, 'band', 700, 0.8), fs, (t) => hump(t, len, len * 0.35, len * 0.5))
    for (let i = 0; i < x.length; i++) x[i] *= 0.15 + 0.85 * gate[i]
    return mix(filter(x, fs, 'low', 1100, 0.6), x, 0.1)
  },
}
export const makeNear = (name, fs, rand, lufs) => settle(NEAR[name](rand, fs), fs, lufs, -26)

// ── the places ──
// air: filters over the shared wind. hz: how far it may wander. db: level inside the bed.
// swing: how far the level may wander either way, dB. side: -1 left to 1 right.
// near: what is heard now and then, and the shortest and longest wait for it, seconds.
// trim: dB that brings the whole bed to LEVELS.bed, found by measure.mjs.
export const BEDS = {
  // Morning: soft and close, leaves over the fence, a bird a long way off.
  shed: {
    trim: -30.5,
    air: [
      { type: 'band', hz: [260, 480], q: 0.6, db: 0, swing: 4, side: -0.3 },
      { type: 'band', hz: [1700, 3000], q: 0.8, db: -4, swing: 5, side: 0.4 },
    ],
    near: [{ name: 'bird', wait: [9, 34], lufs: -48 }, { name: 'creak', wait: [28, 80], lufs: -49 }],
  },
  // Noon: dry grass, bright and thin, and the fence wire humming.
  fence: {
    trim: -31.4,
    air: [
      { type: 'band', hz: [600, 1000], q: 0.8, db: -4, swing: 4, side: 0.2 },
      { type: 'band', hz: [2600, 4600], q: 0.8, db: -1, swing: 5, side: -0.4 },
      { type: 'band', hz: [405, 430], q: 20, db: 4, swing: 5, side: 0.5 },
    ],
    near: [{ name: 'hopper', wait: [12, 45], lufs: -49 }, { name: 'wire', wait: [18, 60], lufs: -48 }],
  },
  // Overcast: low wind round a wooden box, and a spit of rain on the roof.
  hut: {
    trim: -30.4,
    air: [
      { type: 'band', hz: [170, 330], q: 0.7, db: 0, swing: 5, side: 0 },
      { type: 'band', hz: [560, 1100], q: 1.4, db: -1, swing: 6, side: -0.4 },
    ],
    near: [{ name: 'drops', wait: [3, 13], lufs: -46 }, { name: 'shutter', wait: [24, 75], lufs: -48 }],
  },
  // Night: almost nothing, and a cricket down the hill.
  relay: {
    trim: -30.1,
    air: [
      { type: 'low', hz: [220, 380], q: 0.6, db: 0, swing: 3, side: 0.2 },
      { type: 'band', hz: [900, 1500], q: 0.6, db: -9, swing: 4, side: -0.3 },
    ],
    near: [{ name: 'cricket', wait: [5, 24], lufs: -52 }, { name: 'creak', wait: [40, 110], lufs: -50 }],
  },
  // Dusk: the widest wind, high up, with an edge that comes and goes.
  ridge: {
    trim: -32.8,
    air: [
      { type: 'band', hz: [340, 800], q: 0.6, db: 0, swing: 5, side: -0.5 },
      { type: 'band', hz: [1200, 2300], q: 0.8, db: -2, swing: 6, side: 0.5 },
      { type: 'band', hz: [560, 700], q: 9, db: 0, swing: 7, side: 0 },
    ],
    near: [{ name: 'flutter', wait: [10, 40], lufs: -47 }],
  },
  // The operator's set, once warm: a soft carrier with no voice on it.
  radio: {
    trim: -29.7,
    air: [
      { type: 'band', hz: [820, 1250], q: 0.7, db: 0, swing: 1.5, side: 0.1 },
      { type: 'band', hz: [2100, 2700], q: 1.2, db: -7, swing: 2.5, side: 0.1 },
    ],
    near: [],
  },
}
export const PLACES = Object.keys(BEDS).filter((p) => p !== 'radio')
// Home is the shed's yard.
export const bedFor = (place) => (place === 'home' ? 'shed' : BEDS[place] ? place : null)

const MOVE = { every: [11, 26], glide: [5, 9] }
const between = (rand, [lo, hi]) => lerp(lo, hi, rand())

// What a bed does between two moments. Pure: the engine only carries it out. `state`
// starts as {} and remembers when each part is next due, so chunks join up.
//   -> { moves: [{ layer, at, glide, hz, db }], near: [{ name, at, lufs, side }] }
export function planBed(place, rand, from, to, state) {
  const { air, near } = BEDS[place]
  state.air ??= air.map(() => from)
  state.near ??= near.map((n) => from + between(rand, n.wait) * 0.6)
  const out = { moves: [], near: [] }
  air.forEach((a, layer) => {
    while (state.air[layer] < to) {
      out.moves.push({ layer, at: state.air[layer], glide: between(rand, MOVE.glide), hz: a.hz[0] * (a.hz[1] / a.hz[0]) ** rand(), db: a.db + lerp(-a.swing, a.swing, rand()) })
      state.air[layer] += between(rand, MOVE.every)
    }
  })
  near.forEach((n, k) => {
    while (state.near[k] < to) {
      out.near.push({ name: n.name, at: state.near[k], lufs: n.lufs - 3 * rand(), side: lerp(-0.7, 0.7, rand()) })
      state.near[k] += between(rand, n.wait)
    }
  })
  return out
}
