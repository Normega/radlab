import { useId } from 'react'
import { INK, PENCIL, CREAM, stitches } from '../paper/index.js'
import { ORDER, boxOf, facets, frameFor, inkIn, outline, tip } from './geometry.js'
import { colourway, PRINTS, PRINT_SIZE, PRINT_ALPHA } from './colourways.js'

const pts = (list) => list.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')

// A finished kite, for lists and skies. SVG, so it is sharp at any size and costs nothing to keep.
//   parts   the kite in ink; leave it out and give `plan` for a pencil kite ("not yet")
//   size    the box in px. The kite is scaled to fill it, so a sliver stands tall.
//   unit    px per second instead of `size`, when several kites must share one scale
//   tail    a ribbon with bows, for kites in the air
//   core    a cream edge round the kite, for dark or busy skies
export default function KiteStill({ parts, plan, colour = 'rose', size = 56, unit, tail = false, core = false, stitched, label, className = '' }) {
  const id = useId()
  const way = colourway(colour)
  const shape = parts ?? plan
  if (!shape) return null
  const reach = Object.fromEntries(ORDER.map((p) => [p, Math.max(parts?.[p] ?? 0, plan?.[p] ?? 0, 1)]))
  const pad = Math.max(4, size * 0.07)
  let w = size, h = size, frame
  if (unit) {
    const b = boxOf(reach)
    w = (b.left + b.right) * unit + pad * 2; h = (b.up + b.down) * unit + pad * 2
    frame = { u: unit, cx: pad + b.left * unit, cy: pad + b.up * unit }
  } else frame = frameFor(reach, w, h, pad)
  const k = Math.sqrt(Math.max(0.6, Math.min(w, h) / 56))
  const hub = [frame.cx, frame.cy]
  const quarters = parts ? facets(parts, frame) : []
  const edge = parts ? outline(parts, frame) : []
  const ink = parts ? inkIn(parts, frame, 11 * k) : 1
  const low = tip('out', shape.out, frame)
  const tailLen = tail ? Math.max(26, h * 0.55) : 0
  const print = PRINTS[way.print] ?? []
  const bows = tail ? [0.3, 0.58, 0.86].map((f, i) => [low[0] + Math.sin(f * 5 + 1) * tailLen * 0.09, low[1] + f * tailLen, i]) : []

  return (
    <svg className={`ww-kitestill ${className}`} width={w} height={h + tailLen} viewBox={`0 0 ${w} ${h + tailLen}`}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      {print.length > 0 && (
        <defs>
          <pattern id={id} width={PRINT_SIZE} height={PRINT_SIZE} patternUnits="userSpaceOnUse" patternTransform={`scale(${Math.max(0.6, k * 0.8)})`}>
            {print.map(([kind, a, b, c, d], i) => kind === 'line'
              ? <line key={i} x1={a} y1={b} x2={c} y2={d} stroke={INK} strokeWidth="1.1" opacity={PRINT_ALPHA.line} />
              : kind === 'dot' ? <circle key={i} cx={a} cy={b} r={c} fill={INK} opacity={PRINT_ALPHA.dot} />
                : <rect key={i} x={a} y={b} width={c} height={d} fill={INK} opacity={PRINT_ALPHA.rect} />)}
          </pattern>
        </defs>
      )}
      {tail && (
        <g>
          <path d={`M${low[0]} ${low[1]} C ${low[0] + tailLen * 0.18} ${low[1] + tailLen * 0.3}, ${low[0] - tailLen * 0.16} ${low[1] + tailLen * 0.6}, ${low[0] + tailLen * 0.06} ${low[1] + tailLen * 0.96}`}
            fill="none" stroke={core ? CREAM : INK} strokeWidth={1 * k} strokeLinecap="round" />
          {bows.map(([x, y, i]) => (
            <g key={i} transform={`translate(${x} ${y}) rotate(${i % 2 ? 14 : -12})`}>
              <path d={`M0 0 L${-5 * k} ${-3 * k} L${-5 * k} ${3 * k} Z M0 0 L${5 * k} ${-3 * k} L${5 * k} ${3 * k} Z`} fill={i % 2 ? way.deep : way.bow} stroke={INK} strokeWidth={0.9 * k} strokeLinejoin="round" />
            </g>
          ))}
        </g>
      )}
      {quarters.length > 0 && <g fill={INK} opacity="0.16" transform={`translate(${1.5 * k} ${2.5 * k})`}>{quarters.map((q) => <polygon key={q.a} points={pts(q.pts)} />)}</g>}
      {core && edge.length > 2 && <polygon points={pts(edge)} fill={CREAM} stroke={CREAM} strokeWidth={5 * k} strokeLinejoin="round" />}
      {ink < 1 && edge.length > 2 && <polygon points={pts(edge)} fill="none" stroke={INK} strokeWidth={1.7 * k} strokeLinejoin="round" />}
      {quarters.map((q) => (
        <g key={q.a}>
          <polygon points={pts(q.pts)} fill={q.deep ? way.deep : way.pale} />
          {q.deep && print.length > 0 && <polygon points={pts(q.pts)} fill={`url(#${id})`} />}
        </g>
      ))}
      {parts && (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round" fill="none">
          {ORDER.filter((p) => parts[p] > 0).map((p) => { const t = tip(p, parts[p], frame); return <line key={p} x1={hub[0]} y1={hub[1]} x2={t[0]} y2={t[1]} strokeWidth={1.1 * k * ink} /> })}
          {edge.length > 2 && <polygon points={pts(edge)} strokeWidth={1.7 * k * ink} />}
          {(stitched ?? []).flatMap((p) => stitches(hub, tip(p, parts[p], frame), { gap: 7 * k, len: 6 * k, inset: 4 * k }).map(([x1, y1, x2, y2], i) => <line key={p + i} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={1.4 * k} />))}
        </g>
      )}
      {plan && (
        <g stroke={PENCIL} strokeLinecap="round" fill="none">
          <polygon points={pts(ORDER.map((p) => tip(p, plan[p], frame)))} strokeWidth={1.3 * k} strokeDasharray={`${3.5 * k} ${3 * k}`} />
          {!parts && ORDER.map((p) => { const t = tip(p, plan[p], frame); return <line key={p} x1={hub[0]} y1={hub[1]} x2={t[0]} y2={t[1]} strokeWidth={1.1 * k} strokeDasharray={`${1 * k} ${3.5 * k}`} /> })}
        </g>
      )}
    </svg>
  )
}
