import { INK, PENCIL, RANKS } from '../paper/index.js'
import KiteStill from '../kite/KiteStill.jsx'

const KIND = (m) => (m === true ? 'hit' : m === false ? 'miss' : m === null ? 'free' : m ?? 'todo')

// One mark, 20 by 24. Four shapes, so none of them needs colour:
// a dot (not yet flown), a filled kite (succeeded), an outline kite (did not), a dash (unscored).
export function Mark({ kind = 'todo', held = false, fresh = false }) {
  const k = KIND(kind)
  return (
    <svg width="20" height="24" viewBox="0 0 20 24" aria-hidden="true" className={fresh && k !== 'todo' ? 'ww-mark--new' : undefined}>
      {k === 'todo' && <circle cx="10" cy="12" r="2.6" fill={INK} />}
      {k === 'hit' && <path d="M10 2.5 L16.5 11 L10 21.5 L3.5 11 Z" fill={INK} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />}
      {k === 'miss' && <path d="M10 2.5 L16.5 11 L10 21.5 L3.5 11 Z" fill="none" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />}
      {k === 'free' && <path d="M5 12 H15" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />}
      {held && <circle cx="10" cy="12" r="10.5" fill="none" stroke={INK} strokeWidth="1.2" strokeDasharray="2.5 2.5" />}
    </svg>
  )
}

// The six marks of a round (R68). marks: up to six of 'hit' | 'miss' | 'free' | 'todo'
// (true, false and null from the engine work too). `held` lists places waiting on a question.
// `label` is the whole row in words, from words/.
export function Marks({ marks = [], count = 6, held = [], animate = false, label, className = '' }) {
  const all = Array.from({ length: count }, (_, i) => KIND(marks[i]))
  return (
    <span className={`ww-marks ${className}`} role="img" aria-label={label}>
      {all.map((k, i) => <Mark key={`${i}${k}`} kind={k} held={held.includes(i)} fresh={animate} />)}
    </span>
  )
}

// An earning, stamped in plum. `sub` is the second line: a date, a size.
export function Stamp({ children, sub, round = false, fresh = false, className = '' }) {
  return (
    <span className={`ww-stamp ${round ? 'ww-stamp--round' : ''} ${fresh ? 'ww-stamp--new' : ''} ${className}`}>
      <span>{children}</span>
      {sub && <small>{sub}</small>}
    </span>
  )
}

// A ribbon with the rank's name written on it. No rank: a pencil outline ("not yet").
export function RankBadge({ rank, children, className = '' }) {
  const r = RANKS[rank]
  const shape = 'M0 1 H100 L94 16 L100 31 H0 L6 16 Z'
  return (
    <span className={`ww-rank ${r ? '' : 'ww-rank--none'} ${className}`} style={r ? { color: r.text } : undefined}>
      <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
        {r && <path d={shape} fill={INK} opacity="0.2" transform="translate(1.5 2.5)" />}
        <path d={shape} fill={r ? r.fill : 'none'} stroke={r ? r.edge : PENCIL} strokeWidth={r ? 2 : 1.5} strokeDasharray={r ? undefined : '4 3'} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <span>{children ?? rank}</span>
    </span>
  )
}

// The knot that marks a core row.
export function Knot({ label }) {
  return (
    <svg className="ww-knot" width="26" height="14" viewBox="0 0 26 14" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d="M13 7 C9 0.5 2 0.5 2 7 C2 13.5 9 13.5 13 7 C17 0.5 24 0.5 24 7 C24 13.5 17 13.5 13 7 Z" fill="none" stroke={INK} strokeWidth="2" />
    </svg>
  )
}

const DAY_KITE = { rest: 900, in: 2600, pause: 900, out: 2600 }

// The last seven days. days: [{ name, flown, today, label }]. Nothing here counts a missed day.
export function DayStrip({ days = [], colour = 'rose' }) {
  return (
    <ol className="ww-days">
      {days.map((d, i) => (
        <li key={i} aria-current={d.today ? 'date' : undefined} aria-label={d.label}>
          {d.flown
            ? <KiteStill parts={DAY_KITE} colour={colour} size={36} />
            : <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="10" fill="none" stroke={PENCIL} strokeWidth="1.5" strokeDasharray="3 3.5" /></svg>}
          <span aria-hidden={d.label ? true : undefined}>{d.name}</span>
        </li>
      ))}
    </ol>
  )
}
