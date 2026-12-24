// How much should session 1 count in session 2? Run: node src/games/BcatPilot/sim/recal_sim.mjs [people per cell] [one shift]
// Simulated people: thresholds spread as in the pool study (median about 0.2, wide), criterion giving false-alarm rates
// of about 0.10 to 0.45, and a threshold that moves between sessions by a normal shift on the log scale.
import { pilotConfig, PILOT } from '../pilotConfig.js'
import { createSession1Engine, createSizer } from '../pilotEngine.js'
import { SimulatedObserver, makeRng, CELLS } from '../../BcatThreshold/engine/adaptive.js'

const N = Number(process.argv[2] || 60)
const cfg = pilotConfig(), S2 = PILOT.session2
const med = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
for (const shift of (process.argv[3] ? [Number(process.argv[3])] : [0, 0.25, 0.45])) {
  const out = {}
  for (let p = 0; p < N; p++) {
    const rng = makeRng(1000 + p)
    const base = { criterion: 1.25 + 0.3 * rng.normal(), lapse_rate: 0.03, beta_speeding: 1.25, beta_slowing: 1.25,
      alpha_speeding: 0.15 * Math.exp(0.45 * rng.normal()), alpha_slowing: 0.15 * Math.exp(0.55 * rng.normal()) }
    const o1 = new SimulatedObserver(base)
    const o2 = new SimulatedObserver({ ...base, criterion: base.criterion + 0.2 * rng.normal(),
      alpha_speeding: base.alpha_speeding * Math.exp(shift * rng.normal()), alpha_slowing: base.alpha_slowing * Math.exp(shift * rng.normal()) })
    const e = createSession1Engine(cfg.engine, 5000 + p), s1 = []
    while (e.current) { const t = e.current, r = o1.respond(t, rng); s1.push({ cell: t.cell, magnitude: t.magnitude, response: r }); e.answer(r) }
    const truth = (c, m) => { const [slow, , fast] = o2.probs(m, c); return c === 'speeding' ? fast : slow }
    const note = (name, sizer) => { for (const c of CELLS) (out[name] ||= []).push(truth(c, sizer.size(c).magnitude)) }
    const opts = w => ({ weight: w, target: PILOT.target_noticed, min: S2.size_min, max: S2.size_max })
    note('no recalibration', createSizer(cfg.engine, s1, opts(1)))
    for (const w of [0.25, 0.5, 1]) {
      const z = createSizer(cfg.engine, s1, opts(w))
      const items = [...Array(S2.recal.change_per_direction).fill('speeding'), ...Array(S2.recal.change_per_direction).fill('slowing'), ...Array(S2.recal.no_change).fill('no_change')]
      for (const c of rng.shuffle(items)) { const m = c === 'no_change' ? 0 : z.size(c).magnitude; z.update({ cell: c, magnitude: m, response: o2.respond({ cell: c, magnitude: m }, rng) }) }
      note(`recalibrated, weight ${w}`, z)
    }
  }
  console.log(`\nshift between sessions (SD of ln threshold) ${shift}`)
  for (const [k, v] of Object.entries(out)) {
    const inside = v.filter(x => x >= 0.35 && x <= 0.65).length / v.length, mean = v.reduce((a, b) => a + b, 0) / v.length
    const rmse = Math.sqrt(v.reduce((a, b) => a + (b - 0.5) ** 2, 0) / v.length)
    console.log(`${k.padEnd(28)} mean noticed ${mean.toFixed(2)}  median ${med(v).toFixed(2)}  within 35-65% ${(100 * inside).toFixed(0)}%  typical miss ${rmse.toFixed(3)}`)
  }
}
