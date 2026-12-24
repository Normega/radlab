// The kite as four spars from one point: in goes up, pause right, out down, rest left.
// Pauses and rests are drawn 1.5 times wider per second than breaths (W11).
// Pure: parts in whole milliseconds in, points out.

export const ORDER = ['in', 'pause', 'out', 'rest']
export const DIR = { in: [0, -1], pause: [1, 0], out: [0, 1], rest: [-1, 0] }
export const WIDE = { in: 1, out: 1, pause: 1.5, rest: 1.5 }

const sec = (ms) => Math.max(0, ms ?? 0) / 1000
// How far a spar reaches, in drawing units (seconds of breath).
export const reachOf = (part, ms) => sec(ms) * WIDE[part]

// The room a stage keeps: the plan and half as much again, or an ordinary breath when there is no plan.
export function reachFor({ plan, parts } = {}) {
  const out = {}
  for (const p of ORDER) {
    const floor = WIDE[p] > 1 ? 1500 : 4500
    const want = plan ? Math.max((plan[p] ?? 0) * 1.22, floor * 0.6) : floor
    out[p] = Math.max(want, (parts?.[p] ?? 0) * 1.08)
  }
  return out
}

// Where the hub sits and how many px one unit is, so that `reach` fits a w by h box.
export function frameFor(reach, w, h, margin = 16) {
  const up = reachOf('in', reach.in), down = reachOf('out', reach.out)
  const right = reachOf('pause', reach.pause), left = reachOf('rest', reach.rest)
  const u = Math.min((w - margin * 2) / (left + right || 1), (h - margin * 2) / (up + down || 1))
  return {
    u,
    cx: margin + left * u + (w - margin * 2 - (left + right) * u) / 2,
    cy: margin + up * u + (h - margin * 2 - (up + down) * u) / 2,
  }
}

export function tip(part, ms, frame) {
  const d = reachOf(part, ms) * frame.u
  return [frame.cx + DIR[part][0] * d, frame.cy + DIR[part][1] * d]
}

// The four quarters of the sail. A quarter exists once both of its spars do.
export function facets(parts, frame) {
  const hub = [frame.cx, frame.cy]
  const out = []
  ORDER.forEach((a, i) => {
    const b = ORDER[(i + 1) % 4]
    if (sec(parts[a]) > 0 && sec(parts[b]) > 0) out.push({ a, b, deep: i % 2 === 0, pts: [hub, tip(a, parts[a], frame), tip(b, parts[b], frame)] })
  })
  return out
}

// The edge of the sail. A missing spar brings the edge back to the hub.
export function outline(parts, frame) {
  const pts = []
  let atHub = false
  for (const p of ORDER) {
    if (sec(parts[p]) > 0) { pts.push(tip(p, parts[p], frame)); atHub = false }
    else if (!atHub) { pts.push([frame.cx, frame.cy]); atHub = true }
  }
  if (pts.length > 1 && atHub && sec(parts[ORDER[0]]) <= 0) pts.pop()
  return pts
}

// Width over height of the finished kite: 1 is the square sail, 0.2 a sliver.
export function slimness(parts) {
  const w = reachOf('pause', parts.pause) + reachOf('rest', parts.rest)
  const h = reachOf('in', parts.in) + reachOf('out', parts.out)
  return h ? w / h : Infinity
}

// How heavy the ink inside a sail may be, from 0 to 1. A turn of 0.1 s is a sail a few px
// across, and full lines would cover all of its paper.
export function inkIn(parts, frame, roomy = 14) {
  const across = (reachOf('pause', parts.pause) + reachOf('rest', parts.rest)) * frame.u
  return across > 0 ? Math.min(1, across / roomy) : 1
}

// The box a kite fills, in units, with the hub at 0,0.
export function boxOf(parts) {
  return { left: reachOf('rest', parts.rest), right: reachOf('pause', parts.pause), up: reachOf('in', parts.in), down: reachOf('out', parts.out) }
}

export const isWhole = (parts) => !!parts && ORDER.every((p) => sec(parts[p]) > 0)
