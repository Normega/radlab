// Small signal tools: seeded noise, filters, envelopes and loudness. Pure: plain
// arrays in, plain arrays out. Randomness is always a function passed in.

// mulberry32. The same seed gives the same sound on every device.
export function seeded(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const lerp = (a, b, p) => a + (b - a) * p
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
export const toDb = (v) => 20 * Math.log10(Math.max(1e-9, v))
export const fromDb = (db) => 10 ** (db / 20)
// 0 to 1 with no corners.
export const ease = (p) => { const q = clamp(p, 0, 1); return q * q * (3 - 2 * q) }
// Up over `rise` seconds, level, then down over `fall` seconds, ending at `len`.
export const hump = (t, len, rise, fall) => ease(t / rise) * ease((len - t) / fall)

export const secs = (s, fs) => new Float32Array(Math.max(1, Math.round(s * fs)))

export function white(n, rand) {
  const x = new Float32Array(n)
  for (let i = 0; i < n; i++) x[i] = rand() * 2 - 1
  return x
}

// A state variable filter that stays stable while its frequency moves.
// mode: 'low' | 'band' | 'high'. f: hertz, or a function of seconds.
export function filter(x, fs, mode, f, q = 0.707) {
  const y = new Float32Array(x.length)
  const moving = typeof f === 'function'
  const k = 1 / q
  let g = 0, a1 = 0, a2 = 0, a3 = 0, s1 = 0, s2 = 0
  const set = (hz) => {
    g = Math.tan(Math.PI * clamp(hz, 10, fs * 0.46) / fs)
    a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2
  }
  set(moving ? f(0) : f)
  for (let i = 0; i < x.length; i++) {
    if (moving && (i & 31) === 0) set(f(i / fs))
    const v3 = x[i] - s2
    const v1 = a1 * s1 + a2 * v3
    const v2 = s2 + a2 * s1 + a3 * v3
    s1 = 2 * v1 - s1; s2 = 2 * v2 - s2
    y[i] = mode === 'low' ? v2 : mode === 'band' ? k * v1 : x[i] - k * v1 - v2
  }
  return y
}

export function shape(x, fs, env) {
  for (let i = 0; i < x.length; i++) x[i] *= env(i / fs)
  return x
}

// Adds b into a, `at` seconds in.
export function mix(a, b, gain = 1, at = 0, fs = 1) {
  const from = Math.round(at * fs)
  const n = Math.min(b.length, a.length - from)
  for (let i = Math.max(0, -from); i < n; i++) a[from + i] += b[i] * gain
  return a
}

// One dying ring: a fibre letting go, a tap on wood. Starts at zero, so it cannot click.
export function ping(out, fs, at, hz, decay, amp) {
  const from = Math.round(at * fs)
  const n = Math.min(out.length - from, Math.round(decay * 7 * fs))
  if (from < 0 || n <= 0 || hz > fs * 0.45) return
  const w = 2 * Math.PI * hz / fs
  const r = Math.exp(-1 / (decay * fs))
  const c = 2 * r * Math.cos(w)
  let y1 = 0, y2 = -Math.sin(w) / r * amp
  for (let i = 0; i < n; i++) { const y = c * y1 - r * r * y2; out[from + i] += y1; y2 = y1; y1 = y }
}

// Paper crackle: many tiny pings at uneven times. Sizes follow a power law, as
// crumpling paper does: many small, few large.
//   rate(t): pings a second. hz, decay: [low, high]. tail: smaller is rougher.
export function crackle(out, fs, rand, { from = 0, to, rate, hz, decay, amp = 1, tail = 2 }) {
  let t = from
  const peak = 4000
  while (t < to) {
    t += -Math.log(1 - rand()) / peak
    if (t >= to || rand() > rate(t) / peak) continue
    const size = Math.min(6, (1 - rand()) ** (-1 / tail)) / 6
    const f = hz[0] * (hz[1] / hz[0]) ** rand()
    // Three cycles at most: any longer and a fibre plinks like a drop of water.
    const d = Math.min(lerp(decay[0], decay[1], rand() ** 2), 3 / (6 * f) + 0.0002)
    const a = amp * size * (rand() < 0.5 ? -1 : 1)
    ping(out, fs, t, f, d, a)
    ping(out, fs, t + 0.0003, f * lerp(0.45, 0.75, rand()), d * 1.4, a * 0.6)
  }
  return out
}

// A slow uneven wander between 0 and 1, `hz` changes a second.
export function wander(rand, len, hz) {
  const n = Math.ceil(len * hz) + 2
  const v = Array.from({ length: n }, rand)
  return (t) => { const p = clamp(t * hz, 0, n - 2); const i = Math.floor(p); return lerp(v[i], v[i + 1], ease(p - i)) }
}

// Pink noise that can go round for ever: its end is blended into its start.
export function pinkLoop(len, fs, rand) {
  const n = Math.round(len * fs), over = Math.round(0.5 * fs)
  const x = new Float32Array(n + over)
  let b0 = 0, b1 = 0, b2 = 0
  for (let i = -4000; i < x.length; i++) {
    const w = rand() * 2 - 1
    b0 = 0.99765 * b0 + w * 0.099046
    b1 = 0.963 * b1 + w * 0.2965164
    b2 = 0.57 * b2 + w * 1.0526913
    if (i >= 0) x[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2
  }
  const y = x.slice(0, n)
  for (let i = 0; i < over; i++) { const p = i / over * Math.PI / 2; y[i] = x[i] * Math.sin(p) + x[n + i] * Math.cos(p) }
  return y
}

// Loudness as ITU-R BS.1770 weights it, for one channel at any sample rate.
export function weigh(x, fs) {
  const pass = (y, b0, b1, b2, a1, a2) => {
    const o = new Float32Array(y.length)
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0
    for (let i = 0; i < y.length; i++) {
      const v = b0 * y[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
      x2 = x1; x1 = y[i]; y2 = y1; y1 = v; o[i] = v
    }
    return o
  }
  let k = Math.tan(Math.PI * 1681.974450955533 / fs)
  let q = 0.7071752369554196
  const vh = 10 ** (3.999843853973347 / 20)
  const vb = vh ** 0.4996667741545416
  let a0 = 1 + k / q + k * k
  const shelf = pass(x, (vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0)
  k = Math.tan(Math.PI * 38.13547087602444 / fs)
  q = 0.5003270373238773
  a0 = 1 + k / q + k * k
  return pass(shelf, 1, -2, 1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0)
}

// The loudest 400 ms, in LUFS. A sound shorter than that is measured as if silence followed.
export function loudness(x, fs, win = 0.4) {
  const y = weigh(x, fs)
  const w = Math.round(win * fs)
  const hop = Math.round(w / 8)
  let best = 0
  for (let s = 0; s === 0 || s + w <= y.length; s += hop) {
    let e = 0
    for (let i = s; i < Math.min(y.length, s + w); i++) e += y[i] * y[i]
    best = Math.max(best, e / w)
  }
  return -0.691 + 10 * Math.log10(best + 1e-12)
}

export const peakOf = (x) => { let p = 0; for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i])); return p }

// Brings a sound to a loudness, folding down any peak above the cap, and makes sure it
// begins and ends on silence.
export function settle(x, fs, lufs, peakDb) {
  const cap = fromDb(peakDb)
  const edge = Math.min(Math.round(0.0015 * fs), x.length >> 2)
  const tail = Math.min(Math.round(0.02 * fs), x.length >> 2)
  for (let i = 0; i < edge; i++) x[i] *= i / edge
  for (let i = 0; i < tail; i++) x[x.length - 1 - i] *= i / tail
  for (let turn = 0; turn < 4; turn++) {
    const gain = fromDb(lufs - loudness(x, fs))
    for (let i = 0; i < x.length; i++) {
      const v = x[i] * gain
      const a = Math.abs(v)
      const knee = cap * 0.6
      x[i] = a <= knee ? v : Math.sign(v) * (knee + (cap - knee) * Math.tanh((a - knee) / (cap - knee)))
    }
  }
  return x
}
