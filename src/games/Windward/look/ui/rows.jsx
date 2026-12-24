import { INK } from '../paper/index.js'
import { Knot, Mark } from './marks.jsx'

export function Rows({ children, className = '', ...rest }) {
  return <ul className={`ww-rows ${className}`} {...rest}>{children}</ul>
}

// One row of a list: a kite, a name, one line, and whatever belongs on the right
// (a stamp, a count, a rank badge). With onPress it is a button and gets the ink frame.
export function ListRow({ kite, name, line, side, core = false, coreLabel, locked = false, onPress, ...rest }) {
  const Tag = onPress ? 'button' : 'div'
  return (
    <li>
      <Tag className={`ww-row ${locked ? 'ww-row--locked' : ''}`} type={onPress ? 'button' : undefined} onClick={onPress} {...rest}>
        <span className="ww-row-kite">{kite}</span>
        <span className="ww-row-text">
          <span className="ww-name" style={{ display: 'block' }}>{core && <Knot label={coreLabel} />}{name}</span>
          {line && <span className="ww-row-line" style={{ display: 'block' }}>{line}</span>}
        </span>
        {side && <span className="ww-row-side">{side}</span>}
      </Tag>
    </li>
  )
}

const STATE_MARK = { todo: 'todo', flown: 'miss', earned: 'hit', aside: 'free' }

// One cell of the wind chart (R64).
//   state   'todo' | 'flown' | 'earned' | 'aside', shown as one of the four marks and in `stateLabel`
//   lines   [{ name, pairs: [[before, after], ...] }], 0 to 100, oldest first. A ring, then a kite.
//           No average, arrow or highlight is ever drawn.
//   count   the words for the number of rated flights
//   pick    the words for a pick ("calm kite"), if this cell is one
export function ChartCell({ name, kite, state = 'todo', stateLabel, lines = [], count, pick, onPress, ...rest }) {
  const Tag = onPress ? 'button' : 'div'
  return (
    <Tag className={`ww-cell ww-cell--${state} ${onPress ? 'ww-btn ww-cell--press' : ''}`} type={onPress ? 'button' : undefined} onClick={onPress} {...rest}>
      <span className="ww-cell-top">
        {kite}
        <span className="ww-cell-name">{name}</span>
      </span>
      {lines.map((ln) => (
        <span key={ln.name} className="ww-cell-lines">
          <span className="ww-small ww-quiet">{ln.name}</span>
          {ln.pairs.map(([before, after], i) => (
            <span key={i} className="ww-cell-line">
              <svg viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
                <line x1={before} y1="6" x2={after} y2="6" stroke={INK} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
              </svg>
              <svg viewBox="0 0 12 12" aria-hidden="true" style={{ left: `calc(${before}% - 6px)`, width: 12 }}><circle cx="6" cy="6" r="3.6" fill="#f6efe0" stroke={INK} strokeWidth="1.5" /></svg>
              <svg viewBox="0 0 12 12" aria-hidden="true" style={{ left: `calc(${after}% - 6px)`, width: 12 }}><path d="M6 0.5 L10 6 L6 11.5 L2 6 Z" fill={INK} /></svg>
            </span>
          ))}
        </span>
      ))}
      <span className="ww-cell-foot">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Mark kind={STATE_MARK[state]} />{stateLabel}</span>
        {count && <span>{count}</span>}
      </span>
      {pick && <span className="ww-cell-pick">{pick}</span>}
    </Tag>
  )
}
