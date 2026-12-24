// /dev/windward-bench: the first prototype of the making chapter. Draw a kite inside the
// proposed table, name it, fly one plan round of it. A workshop page, not part of the
// game: Norm has not ruled on the table. Nothing is stored or sent. Lines are placeholders.

import { useMemo, useRef, useState } from 'react'
import { Paper, Card, InkButton, Label } from '../../look'
import RoundPlay from '../RoundPlay.jsx'
import { createLetGo } from '../scenes/letgo.js'
import { BENCH, START, move, rangeOf, roomFor, tidyName, wholeOf } from './limits.js'
import './bench.css'

const W = 320, H = 400, CX = 160, CY = 196, U = 26        // px per second of breath on the sheet
const AXIS = {
  in: { dir: [0, -1], wide: 1, name: 'in-breath' },
  pause: { dir: [1, 0], wide: 1.5, name: 'pause' },
  out: { dir: [0, 1], wide: 1, name: 'out-breath' },
  rest: { dir: [-1, 0], wide: 1.5, name: 'rest' },
}
const ORDER = ['in', 'pause', 'out', 'rest']
const tip = (part, ms) => { const a = AXIS[part]; const d = (ms / 1000) * U * a.wide; return [CX + a.dir[0] * d, CY + a.dir[1] * d] }
const secs = (ms) => (ms / 1000).toFixed(1)
const WIND = { dir: 1, strength: 0.7, gust: 0.3, phase: 2.1 }
const SKY = { id: 'letgo', name: 'your kite', round: createLetGo, over: 'six of them up. drag across the sky to lean them.' }

function Sheet({ kite, onChange }) {
  const svg = useRef(null)
  const drag = (part) => (e) => {
    if (!e.buttons && e.pointerType === 'mouse') return
    const box = svg.current.getBoundingClientRect()
    const x = ((e.clientX - box.left) / box.width) * W, y = ((e.clientY - box.top) / box.height) * H
    const a = AXIS[part]
    const along = (x - CX) * a.dir[0] + (y - CY) * a.dir[1]
    onChange(move(kite, part, (along / (U * a.wide)) * 1000))
  }
  const key = (part) => (e) => {
    const [least, most] = roomFor(kite, part)
    const to = { ArrowUp: kite[part] + BENCH.step, ArrowRight: kite[part] + BENCH.step, ArrowDown: kite[part] - BENCH.step, ArrowLeft: kite[part] - BENCH.step, Home: least, End: most }[e.key]
    if (to === undefined) return
    e.preventDefault()
    onChange(move(kite, part, to))
  }
  const tips = Object.fromEntries(ORDER.map((p) => [p, tip(p, kite[p])]))
  return (
    <svg ref={svg} className="wwb-sheet" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="your kite, in pencil. four handles, one at the end of each spar.">
      {ORDER.map((p) => {
        const r = rangeOf(p), [a, b] = [tip(p, r.min), tip(p, r.max)]
        const n = AXIS[p].dir, t = [n[1] * 5, n[0] * 5]
        return (
          <g key={p} className="wwb-rule">
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
            {[a, b].map(([x, y], i) => <line key={i} x1={x - t[0]} y1={y - t[1]} x2={x + t[0]} y2={y + t[1]} />)}
          </g>
        )
      })}
      <polygon className="wwb-plan" points={ORDER.map((p) => tips[p].join(',')).join(' ')} />
      {ORDER.map((p) => <line key={p} className="wwb-spar" x1={CX} y1={CY} x2={tips[p][0]} y2={tips[p][1]} />)}
      {ORDER.map((p) => {
        const [x, y] = tips[p], d = AXIS[p].dir
        const [least, most] = roomFor(kite, p)
        const lx = x + d[0] * 22 + (d[1] ? 34 : 0), ly = y + d[1] * 22 + (d[0] ? -22 : 5)
        return (
          <g key={p}>
            <text className="wwb-secs" x={lx} y={ly} textAnchor="middle" aria-hidden="true">{secs(kite[p])}</text>
            <g
              className="wwb-handle" role="slider" tabIndex={0}
              aria-label={AXIS[p].name} aria-orientation={d[0] ? 'horizontal' : 'vertical'}
              aria-valuemin={least} aria-valuemax={most} aria-valuenow={kite[p]} aria-valuetext={`${secs(kite[p])} seconds`}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); drag(p)(e) }}
              onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture?.(e.pointerId)) drag(p)(e) }}
              onKeyDown={key(p)}
            >
              <circle cx={x} cy={y} r="24" className="wwb-hit" />
              <circle cx={x} cy={y} r="9" className="wwb-knob" />
            </g>
          </g>
        )
      })}
    </svg>
  )
}

export default function Bench() {
  const [kite, setKite] = useState(START)
  const [name, setName] = useState('')
  const [flying, setFlying] = useState(null)             // null | { auto, go }
  const shape = useMemo(() => ({ spec: { kind: 'wind', plans: Array(6).fill(kite) }, own: [kite], plan: kite }), [kite])
  const called = name.trim() || 'a kite with no name yet'

  return (
    <Paper as="main" hour="morning" className="wwb" data-screen="bench">
      <header>
        <h1 className="ww-title">the bench</h1>
        <Label>a workshop page. the limits here are a proposal. nothing is stored or sent.</Label>
      </header>
      {!flying ? (
        <>
          <Card className="wwb-card">
            <Sheet kite={kite} onChange={setKite} />
            <p className="ww-small wwb-sum" aria-live="polite">
              in {secs(kite.in)} · pause {secs(kite.pause)} · out {secs(kite.out)} · rest {secs(kite.rest)} · a breath of {secs(wholeOf(kite))} seconds
            </p>
          </Card>
          <p className="ww-body wwb-how">drag the end of a spar, or use the arrow keys. each one stops where the kite must stop.</p>
          <label className="wwb-name">
            <span className="ww-label">its name</span>
            <input type="text" value={name} maxLength={BENCH.nameMax} autoComplete="off" spellCheck="false" onChange={(e) => setName(tidyName(e.target.value))} />
          </label>
          <div className="wwb-row">
            <InkButton onClick={() => setFlying({ auto: false, go: Date.now() })}>fly it</InkButton>
            <InkButton quiet onClick={() => setFlying({ auto: true, go: Date.now() })}>play it for me</InkButton>
            <InkButton quiet onClick={() => setKite(START)}>a fresh sheet</InkButton>
          </div>
        </>
      ) : (
        <>
          <p className="ww-name wwb-called">{called}</p>
          <RoundPlay key={flying.go} proto={SKY} shape={shape} auto={flying.auto} speed={1} wind={WIND} still={window.matchMedia('(prefers-reduced-motion: reduce)').matches} hour="morning" />
          <div className="wwb-row">
            <InkButton quiet onClick={() => setFlying(null)}>back to the bench</InkButton>
          </div>
        </>
      )}
    </Paper>
  )
}
