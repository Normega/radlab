// Seeded randomness. The same seed always gives the same paper.

export function hashSeed(seed) {
  let h = 2166136261
  for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) }
  return h >>> 0
}

// A stream of numbers in [0, 1).
export function rng(seed) {
  let a = hashSeed(seed)
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function lattice(base, i) {
  let h = Math.imul(base ^ Math.imul(i | 0, 374761393), 668265263)
  h ^= h >>> 13
  h = Math.imul(h, 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// Smooth noise along a line, in [-1, 1].
export function noise1(seed) {
  const base = hashSeed(seed)
  return (x) => {
    const i = Math.floor(x)
    const f = x - i
    const u = f * f * (3 - 2 * f)
    return (lattice(base, i) * (1 - u) + lattice(base, i + 1) * u) * 2 - 1
  }
}

// Smooth noise over a plane that repeats every `period` cells, in [-1, 1].
export function noise2(seed, period = 0) {
  const base = hashSeed(seed)
  const wrap = period ? (n) => ((n % period) + period) % period : (n) => n
  const at = (i, j) => lattice(base ^ Math.imul(wrap(j) + 1, 2246822519), wrap(i))
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y)
    const fx = x - i, fy = y - j
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
    const top = at(i, j) * (1 - u) + at(i + 1, j) * u
    const low = at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u
    return (top * (1 - v) + low * v) * 2 - 1
  }
}
