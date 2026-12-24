import { PARTS } from '../core'

// Four spars from one point: in goes up, pause right, out down, rest left. Pauses are
// drawn 1.5 times wider per second than breaths.
const W = 340, H = 372, X = W / 2, Y = H / 2
const PX = { in: 28, out: 28, pause: 42, rest: 42 }  // per second
const DIR = { in: [0, -1], out: [0, 1], pause: [1, 0], rest: [-1, 0] }

function tip(part, ms) {
  const px = ((ms ?? 0) / 1000) * PX[part]
  return [X + DIR[part][0] * Math.min(px, X - 8), Y + DIR[part][1] * Math.min(px, Y - 8)]
}
const outline = (parts) => ['in', 'pause', 'out', 'rest'].map((p) => tip(p, parts[p]).join(',')).join(' ')

function Spars({ of, now, className }) {
  return (
    <g className={className}>
      {PARTS.map((p) => {
        const [x, y] = tip(p, of[p])
        return <line key={p} className={p === now ? 'is-now' : ''} x1={X} y1={Y} x2={x} y2={y} />
      })}
    </g>
  )
}

export default function Kite({ parts, whole, plan, bead, parked, active, label }) {
  const at = bead ? tip(bead.part, bead.through * plan[bead.part]) : [X, Y]
  return (
    <svg className="wwl-kite" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {parts && <polygon className={`wwl-sail${whole ? ' is-whole' : ''}`} points={outline(parts)} />}
      {plan && <><polygon className="wwl-plan" points={outline(plan)} /><Spars className="wwl-plan" of={plan} /></>}
      {parts && <Spars className="wwl-spars" of={parts} now={active} />}
      {(bead || parked) && <circle className="wwl-bead" cx={at[0]} cy={at[1]} r="10" />}
    </svg>
  )
}
