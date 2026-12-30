import { OVER, UNDER } from './flight.js'

// The line that was flown, one row for each stretch of five gates.
const ROWS = 5, W = 1000, H = 150
export default function FlightLine({ path, record }) {
  if (record.length < 2) return null
  const rows = []
  for (let i = 0; i < record.length; i += ROWS) {
    const g = record.slice(i, i + ROWS), a = g[0].x - 0.3, b = g[g.length - 1].x + 0.3
    rows.push({ g, a, b: Math.max(b, a + 1.2) })
  }
  const Y = (h) => H - 14 - (H - 28) * Math.max(0, Math.min(1.05, h))
  const cleared = record.filter(g => g.ok).length
  return (
    <div role="img" aria-label={`Your flight: ${cleared} of ${record.length} gates cleared.`} style={{ display: 'grid', gap: 8 }}>
      {rows.map(({ g, a, b }, r) => {
        const X = (x) => (x - a) / (b - a) * W
        const pts = path.filter(p => p.x >= a && p.x <= b).map(p => `${X(p.x).toFixed(1)},${Y(p.air < 0.9 ? 0 : p.h).toFixed(1)}`).join(' ')
        return (
          <svg key={r} viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block', background: 'var(--bgp)', borderRadius: 12 }} aria-hidden="true">
            {g.map((q, i) => (
              <rect key={i} x={X(q.x) - 7} width={14} y={q.side > 0 ? Y(OVER) : 0} height={q.side > 0 ? H - Y(OVER) : Y(UNDER)} rx={4}
                fill={q.ok ? 'var(--pkd)' : 'none'} stroke="var(--pkd)" strokeWidth={2.5} strokeDasharray={q.ok ? undefined : '6 5'} />
            ))}
            <polyline points={pts} fill="none" stroke="var(--tx)" strokeWidth={4} strokeLinejoin="round" />
          </svg>
        )
      })}
    </div>
  )
}
