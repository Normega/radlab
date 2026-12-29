// Stress test for Camera Scope's tracker, on simulated video (about 3 minutes).
//   node src/games/shared/breath/cameraStress.mjs [seconds=110] [seed=77] [filter]
//
// Each case films a simulated person breathing irregularly while something else
// goes wrong (camera noise smeared as phones leave it), and counts single breaths found by the live tracker. The second
// column is the first attempt (BreathScope, March 2026): average brightness of
// a fixed box, two moving averages, peaks at least 2 s apart. It is given the
// constant time shift that suits it best. The simulation was written alongside
// the tracker, so this compares methods; it does not predict accuracy on people.
// "unseen" = breaths not found while the live view was saying it could not tell.

import { createSimPerson } from './cameraBreath.js'
import { createCameraProcessor } from './cameraProcessor.js'
import { createLiveBreath } from './liveBreath.js'
import { matchOnsets } from './breathEvents.js'

const W = 280, H = 480, FPS = 15
const seconds = Number(process.argv[2]) || 110, seed = Number(process.argv[3]) || 77, only = process.argv[4]
const wave = (t, f) => Math.sin(2 * Math.PI * f * t)

const CASES = {
  'Still': {},
  'Tiny breaths (1 px)': { px: 1 },
  'Plain shirt': { plain: true },
  'Slow, 5 a minute': { bpm: 5 },
  'Fast, 24 a minute': { bpm: 24 },
  'Two 15 s holds': { holds: [25, 55] },
  'Small after large': { grow: t => (t < 45 ? 1.6 : 0.4), bpm: 14 },
  'Leaning early on': { lift: t => 10 * Math.min(1, Math.max(0, (t - 14) / 1.5)) },
  'Three quick moves': { lift: t => 14 * (Math.min(1, Math.max(0, (t - 40) / 0.4)) - Math.min(1, Math.max(0, (t - 60) / 0.4)) + Math.min(1, Math.max(0, (t - 80) / 0.4))) },
  'Swaying 6 px': { pose: t => ({ side: 6 * wave(t, 0.11) + 2 * wave(t, 0.31) }) },
  'Swaying, plain shirt': { plain: true, pose: t => ({ side: 6 * wave(t, 0.11) + 2 * wave(t, 0.31) }) },
  'Phone shaking 2 px': { pose: t => ({ shakeX: 1.5 * wave(t, 0.23), shakeY: 2 * wave(t, 0.17) + 0.6 * wave(t, 0.9) }) },
  'Light changing 8%': { pose: t => ({ gain: 1 + 0.08 * wave(t, 0.13) }) },
  'Someone walking behind': { pose: t => ({ visitor: ((t / 9) % 1) * 1.4 - 0.2 }) },
  'Sway, shake and light': { pose: t => ({ side: 4 * wave(t, 0.11), shakeX: wave(t, 0.23), shakeY: 1.2 * wave(t, 0.17), gain: 1 + 0.05 * wave(t, 0.13) }) },
  'Blank wall': { blankWall: true },
  'Dim: grainy, 12 frames/s': { noise: 3.5, fps: 12, px: 1.5 },
  'Uneven frames': { uneven: true, px: 1.5 },
  'Empty chair': { pose: () => ({ empty: true }) },
}

function breather(bpm, holds) {
  let s = seed
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  const on = [], list = []
  for (let t = 0.5; t < seconds + 5;) {
    const T = 60 / bpm * (0.88 + 0.24 * r()), size = 0.85 + 0.3 * r()
    list.push([t, T, size]); on.push(t * 1000)
    t += T + (holds.some(h => h >= t && h < t + T) ? 15 : 0)
  }
  return {
    on,
    at(x) {
      for (const [a, T, size] of list) {
        const p = (x - a) / T
        if (p >= 0 && p < 1) return size * (p < 0.4 ? 0.5 - 0.5 * Math.cos(Math.PI * p / 0.4) : p < 0.85 ? 0.5 + 0.5 * Math.cos(Math.PI * (p - 0.4) / 0.45) : 0)
      }
      return 0
    },
  }
}

function firstAttempt() {
  const x = [], times = []
  return {
    push(t, g) {
      let s = 0, n = 0
      for (let y = Math.floor(H * 0.3); y < H * 0.7; y++) for (let q = Math.floor(W * 0.25); q < W * 0.75; q++) { s += g[y * W + q]; n++ }
      x.push(s / n); times.push(t)
    },
    peaks() {
      const avg = (n) => x.map((_, i) => { const a = x.slice(Math.max(0, i - n + 1), i + 1); return a.reduce((p, q) => p + q, 0) / a.length })
      const slow = avg(45), y = avg(3).map((v, i) => v - slow[i]), pk = []
      for (let i = 1; i < y.length - 1; i++) {
        if (!(y[i] > y[i - 1] && y[i] > y[i + 1])) continue
        if (!pk.length || i - pk[pk.length - 1] >= 2 * FPS) pk.push(i)
        else if (y[i] > y[pk[pk.length - 1]]) pk[pk.length - 1] = i
      }
      return pk.map(i => times[i])
    },
  }
}

const inside = (t) => t > 24000 && t < seconds * 1000 - 4000
function count(truth, found, tol) {
  const m = matchOnsets(truth, found, tol), hit = new Set(m.map(p => p.j))
  return { missed: truth.filter((t, i) => inside(t) && !m.some(p => p.i === i)), hit: m.filter(p => inside(truth[p.i])).length, extra: found.filter((t, j) => inside(t) && !hit.has(j)).length }
}

const total = { n: 0, hit: 0, extra: 0, unseen: 0, oldHit: 0, oldExtra: 0 }
console.log(`${'Case'.padEnd(26)}${'breaths'.padStart(8)}${'found'.padStart(8)}${'false'.padStart(7)}${'unseen'.padStart(8)}   | March: found, false`)
for (const [name, c] of Object.entries(CASES)) {
  if (only && !name.toLowerCase().includes(only.toLowerCase())) continue
  const person = createSimPerson({ w: W, h: H, plain: c.plain, blankWall: c.blankWall, noise: c.noise, smoothNoise: true, seed: seed % 97 }), cam = createCameraProcessor({ w: W, h: H })
  const live = createLiveBreath(), old = firstAttempt(), bpm = c.bpm || 12, b = breather(bpm, c.holds || [])
  const fps = c.fps || FPS
  let jitter = seed
  const gap = () => { if (!c.uneven) return 1 / fps; jitter = (jitter * 16807) % 2147483647; const r = jitter / 2147483647; return r < 0.05 ? 0.4 : 0.033 + 0.1 * r }
  for (let t = 0; t < seconds; t += gap()) {
    const g = person.frame({ up: (c.px || 3) * (c.grow?.(t) ?? 1) * b.at(t) + (c.lift?.(t) ?? 0), ...c.pose?.(t) })
    const s = cam.pushFrame(t * 1000, g)
    if (s?.ready) live.push(s.t, s.v, s.held, s.why)
    old.push(t * 1000, g)
  }
  const truth = name === 'Empty chair' ? [] : b.on, n = truth.filter(inside).length
  const tol = Math.min(2500, Math.max(900, 0.4 * 60000 / bpm))
  const now = count(truth, live.breaths.map(x => x.on).concat(live.current ? [live.current.on] : []), tol)
  const T = 60000 / bpm, unseen = now.missed.filter(t => live.gaps.some(([a, b]) => b > t - 500 && a < t + 1.3 * T)).length
  let was = null
  for (let sh = -1000; sh <= 4000; sh += 250) { const r = count(truth, old.peaks().map(t => t - sh), tol); if (!was || r.hit - r.extra > was.hit - was.extra) was = r }
  console.log(`${name.padEnd(26)}${String(n).padStart(8)}${String(now.hit).padStart(8)}${String(now.extra).padStart(7)}${String(unseen).padStart(8)}   | ${String(was.hit).padStart(5)}${String(was.extra).padStart(7)}`)
  total.n += n; total.hit += now.hit; total.extra += now.extra; total.unseen += unseen; total.oldHit += was.hit; total.oldExtra += was.extra
}
console.log(`${'Total'.padEnd(26)}${String(total.n).padStart(8)}${String(total.hit).padStart(8)}${String(total.extra).padStart(7)}${String(total.unseen).padStart(8)}   | ${String(total.oldHit).padStart(5)}${String(total.oldExtra).padStart(7)}`)
