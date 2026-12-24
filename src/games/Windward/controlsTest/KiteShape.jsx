import { PARTS } from '../core'

// The kite as four spars from one point: in goes up, pause right, out down, rest left.
// Pauses are drawn 1.5 times wider per second than breaths (W11).
const W = 340, H = 372, X = W / 2, Y = H / 2
const PX = { in: 28, out: 28, pause: 42, rest: 42 }  // per second
const DIR = { in: [0, -1], out: [0, 1], pause: [1, 0], rest: [-1, 0] }

function tip(part, ms) {
  const [dx, dy] = DIR[part]
  const px = ((ms ?? 0) / 1000) * PX[part]             // the longest breaths stop at the edge
  return [X + dx * Math.min(px, X - 8), Y + dy * Math.min(px, Y - 8)]
}
const outline = (parts) => ['in', 'pause', 'out', 'rest'].map((p) => tip(p, parts[p]).join(',')).join(' ')

export default function KiteShape({ parts, whole, plan, bead, parked, label }) {
  const at = bead ? tip(bead.part, bead.through * plan[bead.part]) : [X, Y]
  return (
    <svg className="wct-kite" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {plan && (
        <g className="wct-plan">
          <polygon points={outline(plan)} />
          {PARTS.map((p) => <line key={p} x1={X} y1={Y} x2={tip(p, plan[p])[0]} y2={tip(p, plan[p])[1]} />)}
        </g>
      )}
      {parts && whole && <polygon className="wct-sail" points={outline(parts)} />}
      {parts && (
        <g className="wct-spars">
          {PARTS.map((p) => <line key={p} x1={X} y1={Y} x2={tip(p, parts[p])[0]} y2={tip(p, parts[p])[1]} />)}
        </g>
      )}
      {(bead || parked) && <circle className="wct-bead" cx={at[0]} cy={at[1]} r="10" />}
    </svg>
  )
}
