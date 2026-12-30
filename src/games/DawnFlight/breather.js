// ── breather.js ─────────────────────────────────────────────────────────────
//
// An invented player, for the tests and for ?sim=1. Nobody real breathes like
// this: it never tires, leans or gets bored. It looks at the gates ahead at the
// start, top and bottom of each breath and stretches or shortens the next part a
// little to meet them, with noise in what it sees and does.
//
//   const b = createBreather({ T: 4.5, steer: true, seed: 1, soft })   soft as in the flight
//   b.step(tS, dtS, gates) → movement in px, + = in-breath     gates: flight.ahead()
//   b.set({ size, hold, T, soft })   change size of breaths; hold still for so many seconds; usual length; duck
import { SOFT, createResponse, rng } from './flight.js'

const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)))
const at = (s, b) => s < b.i ? ease(s / b.i) : s < b.i + b.hold ? 1 : s < b.i + b.hold + b.e ? 1 - ease((s - b.i - b.hold) / b.e) : 0

export function createBreather({ T = 4.5, steer = true, seed = 1, noise = 0.15, see = 0.15, px = 5, drift = 0, soft = SOFT } = {}) {
  const r = rng(seed * 7919 + 13), gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r())
  const nz = () => Math.exp(noise * gauss()), usual = (f) => ({ i: 0.4 * T * f, hold: 0, e: 0.45 * T * f, p: 0.15 * T * f })
  let b = null, s = 0, part = 0, size = 1, wander = 0, held = 0, x = 0, amp = 1
  const lens = []
  let duck = createResponse(soft)

  // how high this breath, then breaths of f times the usual, would be s seconds in
  const plan = (q, c, f) => {
    const L = c.i + c.hold + c.e + c.p
    return Math.min(1.05, (q > L ? at((q - L) % (T * f), usual(f)) : at(q, c)) / 0.9)
  }
  function best(options, now, gates) {
    const next = gates.filter(g => g.t / 1000 > now - 0.1).slice(0, 2).map(g => ({ ...g, at: g.t / 1000 + see * gauss() - 0.1 }))
    if (!steer || !next.length) return options.find(o => o.usual)
    let win = null
    for (const o of options) {
      let cost = 0.25 * o.dev
      next.forEach((g, n) => {
        const ahead = Math.max(0, g.at - now + 0.06 * (g.P + T)), q = duck.copy(), hs = []      // where this plan would take the duck
        for (let u = 0; u <= ahead + 0.05; u += 0.05) hs.push(q.step(plan(s + u, o.b, o.f), 0.05, T))
        let room = 9
        for (let z = -1; z <= 1; z++) for (const e of [-0.06, 0.06]) {
          const h = hs[Math.max(0, Math.min(hs.length - 1, Math.round((g.at - now + z * 0.06 * g.P + e * T) / 0.05)))]
          room = Math.min(room, g.side > 0 ? h - g.need : g.need - h)
        }
        cost += (room < 0 ? 1 - room : 0.3 * Math.max(0, 0.25 - room)) / (1 + n)
      })
      if (!win || cost < win.cost) win = { ...o, cost }
    }
    return win
  }

  return {
    lens,
    set(o) { if (o.size) size = o.size; if (o.hold) held = o.hold; if (o.T) T = o.T; if (o.soft != null) duck = createResponse(o.soft) },
    step(now, dt, gates = []) {
      wander += 0.1 * gauss() * Math.sqrt(dt) + drift * dt
      if (held > 0) held -= dt
      else {
        s += dt
        if (!b || (part === 2 && s >= b.i + b.hold + b.e + b.p)) {
          if (b) lens.push(s)
          s = 0; part = 0; amp = size * (1 + 0.12 * gauss())
          const F = [0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2]
          b = { ...best(F.map(f => ({ b: usual(f), f, dev: Math.abs(f - 1) * 4, usual: f === 1 })), now, gates).b }
          b.i *= nz()
        } else if (part === 0 && s >= b.i) {
          part = 1
          const C = []
          for (const ho of [0, 0.3, 0.6, 0.9]) for (const q of [0.8, 0.9, 1, 1.15]) for (const f of [0.9, 1, 1.1, 1.2]) C.push({ b: { ...b, hold: ho, e: b.e * q }, f, dev: ho / T * 3 + Math.abs(q - 1) * 2 + Math.abs(f - 1) * 4, usual: !ho && q === 1 && f === 1 })
          const z = best(C, now, gates).b
          b.hold = z.hold * nz(); b.e = z.e * nz()
        } else if (part === 1 && s >= b.i + b.hold + b.e) {
          part = 2
          const C = []
          for (const q of [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4]) for (const f of [0.9, 1, 1.1, 1.2]) if (q * T <= 2) C.push({ b: { ...b, p: q * T }, f, dev: Math.abs(q - 0.15) * 4 + Math.abs(f - 1) * 4, usual: q === 0.15 && f === 1 })
          b.p = best(C, now, gates).b.p * nz()
        }
        x = amp * at(s, b)
      }
      duck.step(Math.min(1.05, x / 0.9), dt, T)
      return px * x + wander + 0.1 * gauss()
    },
  }
}
