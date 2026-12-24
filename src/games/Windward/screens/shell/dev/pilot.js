// The synthetic breather at a live round: it presses, calls and answers through the same
// calls as a person's fingers, on the game's own clock, so it can be run fast.

import { seeded } from '../../../core/breather.js'

const SHAPES = {
  even: [600, 3800, 600, 3900], slow: [700, 5600, 700, 5700], longTail: [600, 2700, 600, 4800], tallTop: [600, 4800, 600, 2700],
  rightWing: [600, 3000, 2400, 3000], leftWing: [2400, 3000, 600, 3000], square: [2700, 2700, 2700, 2700], matched: [600, 3800, 600, 3900],
}
const RUN_IN = 900

// target: { round, spec, usesBegin, call(value) }   skill: the share of kites meant to fit
// pace: 1 breathes at the plan's own, 0.6 hurries
export function createPilot({ clock, seed = 5, skill = 0.85, pace = 1 }) {
  const rng = seeded(seed)
  let to = null
  let todo = []                                        // [{ t, act }], oldest first
  let wait = null

  function plan(view, t) {
    const parts = view.plan ? [view.plan.rest, view.plan.in, view.plan.pause, view.plan.out]
      : SHAPES[to.spec.row] ?? [600, 2300, 500, 2700].map((ms) => ms * rng.between(0.9, 1.15))
    const [rest, i, pause, out] = parts.map((ms, n) => Math.max(320, ms * pace + rng.between(-1, 1) * (n % 2 ? 90 : 30)))
    const long = rng.chance(skill) || to.spec.kind === 'own' ? 0 : 1900
    const { round } = to
    // A kite already resting began when the last out-breath ended, not on this frame.
    let at = !to.usesBegin && round.kiteOpen ? t - (view.parts?.rest ?? 0) : t
    const push = (ms, act) => { at += ms; const due = Math.round(at); todo.push({ t: due, act: () => act(due) }) }
    if (to.usesBegin) push(0, (x) => round.begin(x))
    else if (!round.kiteOpen) { push(0, (x) => round.press('out', x)); push(RUN_IN, (x) => round.release('out', x)) }
    push(rest, (x) => round.press('in', x)); push(i + long, (x) => round.release('in', x))
    push(pause, (x) => round.press('out', x)); push(out, (x) => round.release('out', x))
    if (to.usesBegin) push(900, () => {})
  }

  return {
    // Call on every frame with the round on screen, or null.
    tick(target) {
      if (target?.round !== to?.round) { todo = []; wait = null }
      to = target
      if (!to || to.paused?.()) { todo = []; wait = null; return }
      const t = clock.frame()
      for (; todo.length && todo[0].t <= t;) { const { t: due, act } = todo.shift(); to.round.advance(due); act() }
      if (todo.length) return
      const view = to.round.view(t)
      if (view.state === 'call') { wait ??= t + 700; if (t >= wait && to.call(1 + Math.floor(rng.next() * 6)) !== false) wait = null; return }
      if (view.state === 'over' || view.state === 'ask') return
      if (view.state === 'kite' && view.phase !== 'rest') return   // someone else is flying it
      wait ??= t + (to.round.kiteOpen ? 0 : 500)
      if (t >= wait && to.ready?.() !== false) { wait = null; plan(view, t) }
    },
  }
}
