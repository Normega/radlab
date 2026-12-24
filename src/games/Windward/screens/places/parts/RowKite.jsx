import { KiteStill, tokens } from '../../../look'
import { colourOf, shapeOf } from './model'

const EVEN = { rest: 900, in: 3000, pause: 900, out: 3000 }

// A row's kite, small: ink once it has been earned, pencil until then. Changing wind and
// today's wind are three kites; the last flight is a kite under the tracing sheet.
export default function RowKite({ row, earned, size = 56, parts, label }) {
  const colour = colourOf(row)
  if (row === 'changing' || row === 'wind') {
    const s = size * 0.62
    return (
      <span className="wwh-fan" style={{ width: size, height: size }} role={label ? 'img' : undefined} aria-label={label}>
        {['longTail', 'square', 'even'].map((r, i) => {
          const shape = r === 'even' ? EVEN : shapeOf(r)
          return <KiteStill key={r} size={s} colour={['teal', 'moss', 'indigo'][i]} {...(earned ? { parts: shape, core: true } : { plan: shape })} />
        })}
      </span>
    )
  }
  if (row === 'lastFlight') {
    return (
      <svg width={size} height={size} viewBox="0 0 56 56" className="ww-kitestill" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
        <path d="M28 5 L43 27 L28 51 L13 27 Z" fill={earned ? '#e9c6cf' : 'none'} stroke={tokens.pencil} strokeWidth="1.4" strokeDasharray={earned ? undefined : '3.5 3'} />
        <path d="M6 9 L49 6 L51 48 L8 50 Z" fill={tokens.tracing} opacity="0.82" stroke={earned ? tokens.ink : tokens.pencil} strokeWidth="1.5" strokeDasharray={earned ? undefined : '3.5 3'} />
      </svg>
    )
  }
  const shape = parts ?? shapeOf(row) ?? EVEN
  return <KiteStill size={size} colour={colour} label={label} {...(earned ? { parts: shape } : { plan: shape })} />
}
