// Six kites on one line, and a finger that may lead it. Pure: the caller passes time.

export const createTrain = () => ({ lead: null, ctrl: null, held: null, trace: [], traced: -1 })

// Keeps a point within the line's reach of the peg, and off the ground.
export function withinReach(p, peg, reach) {
  const floor = -0.25 * reach
  let dx = p.x - peg.x, dy = Math.min(p.y - peg.y, floor)
  const d = Math.hypot(dx, dy) || 1
  const to = Math.max(0.5 * reach, Math.min(reach, d))
  dx *= to / d; dy *= to / d
  if (dy > floor) { dy = floor; dx = Math.sign(dx) * Math.sqrt(Math.max(0, to * to - dy * dy)) }
  return { x: peg.x + dx, y: peg.y + dy }
}

// One step of dt seconds toward the finger if it is down, else toward `auto`.
export function stepTrain(s, { peg, auto, reach, dt, t }) {
  const target = withinReach(s.held ?? auto, peg, reach)
  const want = (lead) => ({ x: (peg.x + lead.x) / 2 + (lead.x - peg.x) * 0.16, y: (peg.y + lead.y) / 2 + reach * 0.09 })
  if (!s.lead) { s.lead = { ...target }; s.ctrl = want(target) }
  const k1 = 1 - Math.exp(-dt / (s.held ? 0.35 : 0.9))
  const k2 = 1 - Math.exp(-dt / 1.3)
  s.lead.x += (target.x - s.lead.x) * k1
  s.lead.y += (target.y - s.lead.y) * k1
  const c = want(s.lead)
  s.ctrl.x += (c.x - s.ctrl.x) * k2
  s.ctrl.y += (c.y - s.ctrl.y) * k2
  if (t - s.traced >= 0.1) {
    s.traced = t
    s.trace.push([s.lead.x, s.lead.y])
    if (s.trace.length > 90) s.trace.shift()
  }
  return s
}

// A point u of the way up the line (0 at the peg, 1 at the lead), and the line's lean there.
export function onLine(peg, ctrl, lead, u) {
  const v = 1 - u
  const x = v * v * peg.x + 2 * u * v * ctrl.x + u * u * lead.x
  const y = v * v * peg.y + 2 * u * v * ctrl.y + u * u * lead.y
  const tx = 2 * v * (ctrl.x - peg.x) + 2 * u * (lead.x - ctrl.x)
  const ty = 2 * v * (ctrl.y - peg.y) + 2 * u * (lead.y - ctrl.y)
  return { x, y, rot: Math.atan2(tx, -ty) }
}

export const placeOnLine = (i) => 1 - i * 0.16        // the first kite made leads
