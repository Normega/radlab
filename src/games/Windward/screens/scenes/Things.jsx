import { useEffect, useState } from 'react'
import { paper, KiteStage, KiteStill, SheetBack, kiteShape, tokens, useStep, prefersStill } from '../../look'
import { planOf, PARTS, wholeOf } from '../../core'
import Baked from './Baked.jsx'
import { COLOURS } from './facts.js'
import { isDrawn, pictureOf, shapeOf } from './drawings.js'

const { ink: INK, cream: CREAM, pencil: PENCIL } = tokens
const pts = (list) => list.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')

// ── the drawn ones ──────────────────────────────────────────────────────────

function Picture({ name, hour }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let live = true
    pictureOf(name, hour).then((u) => { if (live) setUrl(u) })
    return () => { live = false }
  }, [name, hour])
  return <span className="sc-picture" style={{ aspectRatio: shapeOf(name) }}>{url && <img src={url} alt="" draggable="false" />}</span>
}

// ── the cutting of the kite ─────────────────────────────────────────────────

const LEAD = 5, SIDE = 13, FALL = 7
const HEIGHT = 300, WIDTH = 150, U = 25              // drawing units a second of breath: the largest plan is 10 s tall
const frame = { u: U, cx: WIDTH / 2, cy: HEIGHT / 2 }
const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

// Three pencil kites on one sheet, one inside another. The scissors go up one side of the
// player's size and down the other, and the rest of the sheet falls away.
function Cutting({ plan, sizes, still, onSound }) {
  const n = useStep(!still)
  const at = still || prefersStill() ? 999 : n
  useEffect(() => {
    if (at === LEAD || at === LEAD + SIDE) onSound?.('cut')
    if (at === LEAD + SIDE * 2) onSound?.('slide')
  }, [at, onSound])
  const [top, right, foot, left] = ['in', 'pause', 'out', 'rest'].map((p) => kiteShape.tip(p, plan[p], frame))
  const up = Math.max(0, Math.min(1, (at - LEAD) / SIDE)), down = Math.max(0, Math.min(1, (at - LEAD - SIDE) / SIDE))
  const fallen = Math.max(0, at - LEAD - SIDE * 2)
  const along = (a, b, c, t) => (t < 0.5 ? [a, between(a, b, t * 2)] : [a, b, between(b, c, t * 2 - 1)])
  const line = [...along(foot, right, top, up), ...(down ? along(top, left, foot, down) : [])]
  const blade = line.at(-1)
  const open = at % 4 < 2 ? 15 : 4
  const m = 8
  const offcut = (side) => (side > 0
    ? [[top[0], m], [WIDTH - m, m], [WIDTH - m, HEIGHT - m], [foot[0], HEIGHT - m], foot, right, top]
    : [[top[0], m], [m, m], [m, HEIGHT - m], [foot[0], HEIGHT - m], foot, left, top])
  const drop = (side) => (fallen ? `translate(${side * fallen * 5} ${fallen * fallen * 5}) rotate(${side * fallen * 5} ${WIDTH / 2} ${HEIGHT})` : undefined)
  const whole = fallen === 0
  const quarters = kiteShape.facets(plan, frame)
  const way = { deep: '#e77fa3', pale: '#f4bccd' }
  return (
    <svg className="sc-cutting" viewBox={`-10 -6 ${WIDTH + 34} ${HEIGHT + 12}`} aria-hidden="true">
      {fallen < FALL && [1, -1].map((side) => (
        <g key={side} transform={drop(side)}>
          <polygon points={pts(offcut(side))} fill={INK} opacity="0.16" transform="translate(2 4)" />
          <polygon points={pts(offcut(side))} fill={CREAM} />
        </g>
      ))}
      {!whole && <polygon points={pts([top, right, foot, left])} fill={INK} opacity="0.2" transform="translate(3 5)" />}
      <polygon points={pts([top, right, foot, left])} fill={CREAM} />
      {!whole && quarters.map((q) => <polygon key={q.a} points={pts(q.pts)} fill={q.deep ? way.deep : way.pale} />)}
      {whole && sizes.map((p, i) => (
        <polygon key={i} points={pts(['in', 'pause', 'out', 'rest'].map((k) => kiteShape.tip(k, p[k], frame)))} fill="none" stroke={PENCIL} strokeWidth="1.6" strokeDasharray="5 4" />
      ))}
      {whole ? <polyline points={pts(line)} fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /> : (
        <g stroke={INK} strokeWidth="2.2" strokeLinejoin="round" fill="none">
          <polygon points={pts([top, right, foot, left])} /><path d={`M${top} L${foot} M${left} L${right}`} strokeWidth="1.4" />
        </g>
      )}
      {whole && <Scissors x={blade[0]} y={blade[1]} turn={down ? 180 : 0} open={open} />}
    </svg>
  )
}

function Scissors({ x, y, turn, open }) {
  const half = (side) => (
    <g transform={`rotate(${side * open})`}>
      <path d="M-3.4 6 L3.4 6 L1.4 -34 L-1.4 -32 Z" fill="#b7bec8" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      <ellipse cx={side * -7} cy="24" rx="8.5" ry="13" fill="none" stroke={INK} strokeWidth="6.4" />
      <ellipse cx={side * -7} cy="24" rx="8.5" ry="13" fill="none" stroke="#c9527f" strokeWidth="3.4" />
      <path d={`M0 4 L${side * -4} 13`} stroke={INK} strokeWidth="5" strokeLinecap="round" />
    </g>
  )
  return <g transform={`translate(${x} ${y}) rotate(${turn}) translate(0 8)`}>{half(1)}{half(-1)}<circle r="2.6" cy="2" fill={INK} /></g>
}

// ── kites on a line, kites in the air ───────────────────────────────────────

const PER_LINE = 13                                  // at most; the strings share the kites evenly
const hash = (n) => { const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s) }

// Today's kites, pegged to string between two posts. They go up one after another.
function Line({ kites }) {
  const lines = Math.max(1, Math.ceil(kites.length / PER_LINE)), per = Math.max(8, Math.ceil(kites.length / lines))
  const rows = Array.from({ length: lines }, (_, r) => kites.slice(r * per, (r + 1) * per))
  const depth = Math.max(2, rows.length)
  const sag = (t) => 4 * t * (1 - t)
  return (
    <div className="sc-line">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {rows.map((_, r) => <path key={r} d={`M2 ${(r / depth) * 88 + 3} Q50 ${(r / depth) * 88 + 15} 98 ${(r / depth) * 88 + 3}`} fill="none" stroke={INK} strokeWidth="1.4" vectorEffect="non-scaling-stroke" />)}
        {[2, 98].map((x) => <path key={x} d={`M${x} 0 V${100 + 100 * (0.55 - 0.35) / 0.25}`} stroke="#8a5f40" strokeWidth="5" vectorEffect="non-scaling-stroke" />)}
      </svg>
      {rows.flatMap((row, r) => row.map((parts, i) => {
        const t = (i + 0.5 + (per - row.length) * 0.5) / per
        const n = r * per + i
        return (
          <span key={n} className="sc-peg" style={{ left: `${2 + t * 96}%`, top: `${(r / depth) * 88 + 3 + sag(t) * 6}%`, height: `${78 / depth}%`, animationDelay: `${n * 70}ms` }}>
            <span className="sc-sway" style={{ animationDelay: `${-(n % 5) * 400}ms` }}><KiteStill parts={parts} colour={COLOURS[n % COLOURS.length]} size={72} core /></span>
          </span>
        )
      }))}
    </div>
  )
}

// Every earned kite in the air at once, each on its own string from a teacher's hand.
// wide: the card takes the right of the picture, so the kites keep to the left of it.
function Sky({ kites, hands, wide, low = 0.5 }) {
  const cols = Math.max(3, Math.min(wide ? 12 : 9, Math.ceil(Math.sqrt(kites.length * 2.2))))
  const lines = Math.ceil(kites.length / cols)
  const [left, across] = wide ? [6, 88] : [4, 92]
  const spots = kites.map((k, i) => {
    const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, kites.length - r * cols)
    return {
      ...k,
      x: left + across * ((c + 0.5 + (cols - inRow) / 2 + (kites.length > 1 ? (r % 2 ? 0.2 : -0.2) + (hash(i + 3) - 0.5) * 0.3 : 0)) / cols),
      y: 2 + low * 100 * ((r + 0.12 + hash(i + 40) * 0.26) / lines),
    }
  })
  const from = hands?.length ? hands : [[30, 74]]
  const h = Math.min(17, (low * 104) / lines)
  return (
    <div className="sc-sky">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {spots.map((k, i) => {
          const hand = from.reduce((a, b) => (Math.abs(b[0] - k.x) < Math.abs(a[0] - k.x) ? b : a))
          return <path key={k.key} className="sc-string" style={{ animationDelay: `${i * 110}ms` }} d={`M${hand[0]} ${hand[1]} Q${(hand[0] + k.x) / 2 + 3} ${(hand[1] + k.y) / 2 + 9} ${k.x} ${k.y + h * 0.4}`} fill="none" stroke={INK} strokeOpacity="0.5" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        })}
      </svg>
      {spots.map((k, i) => (
        <span key={k.key} className="sc-aloft" style={{ left: `${k.x}%`, top: `${k.y}%`, height: `${h}%`, animationDelay: `${i * 110}ms` }}>
          <span className="sc-sway" style={{ animationDelay: `${-Math.round(hash(i) * 3000)}ms`, '--turn': `${Math.round((hash(i + 9) - 0.3) * 24)}deg` }}><KiteStill parts={k.parts ?? planOf('even', 'medium')} colour={k.colour} size={72} tail core /></span>
        </span>
      ))}
    </div>
  )
}

// ── the rest ────────────────────────────────────────────────────────────────

function Plan({ plan, seed = 'plan' }) {
  return <div className="sc-plan"><SheetBack edge="cut" seed={seed} pinned /><KiteStill plan={plan} size={120} /></div>
}

// The wall on the ridge that plans are pinned to: four boards on two posts.
function wall(ctx, w, h, grain) {
  const { wood } = tokens.stocks.dusk
  const tones = ['#c49a80', '#b88e76', '#bf957b', '#b38a73']
  const tall = h * 0.58, one = tall / 4
  for (const x of [w * 0.1, w * 0.86]) paper.drawSheet(ctx, paper.sheet(12, h + 10, { x, y: 2, edge: 'cut', seed: `post${x}` }), { fill: wood, grain, seed: 'post' })
  for (let i = 0; i < 4; i++) paper.drawSheet(ctx, paper.sheet(w * 0.94 - (i % 2) * 6, one - 5, { x: w * 0.03 + (i % 2) * 4, y: 10 + i * one, edge: 'cut', seed: `board${i}` }), { fill: tones[i], grain, shadow: tokens.shadows.flat, seed: `board${i}` })
}

function NineBoard() {
  return (
    <div className="sc-nine"><SheetBack edge="cut" seed="nine" pinned />
      {['even', 'longTail', 'tallTop'].flatMap((row) => ['small', 'medium', 'full'].map((size) => <span key={row + size}><KiteStill plan={planOf(row, size)} unit={9} /></span>))}
    </div>
  )
}

function beadAt(plan, ms) {
  let left = ms % (wholeOf(plan) + 900)
  for (const part of PARTS) {
    if (left < plan[part]) return { part, through: left / plan[part] }
    left -= plan[part]
  }
  return { part: 'out', through: 1 }
}
function Beaded({ plan, still }) {
  const [t0] = useState(() => performance.now())
  return <KiteStage plan={plan} parts={null} bead={{ part: 'in', through: 0.6 }} live={still ? undefined : (now) => ({ bead: beadAt(plan, Math.max(0, now - t0)) })} />
}

// A thing by its name. `still`: less motion. onSound(name): a noise it makes itself.
export function Thing({ name, still, onSound, ...p }) {
  if (isDrawn(name)) return <Picture name={name} hour={p.hour} />
  switch (name) {
    case 'cutting': return <Cutting plan={p.plan} sizes={p.sizes} still={still} onSound={onSound} />
    case 'line': return <Line kites={p.kites} />
    case 'sky': return <Sky kites={p.kites} hands={p.hands} wide={p.wide} low={p.low} />
    case 'plan': return <Plan plan={p.plan} />
    case 'wall': return <Baked paint={wall} />
    case 'nine': return <NineBoard />
    case 'sheeted': return <div className="sc-sheeted"><KiteStage parts={p.parts} hidden={p.covered} /></div>
    case 'beaded': return <div className="sc-sheeted"><Beaded plan={p.plan} still={still} /></div>
    default: return null
  }
}
