import { useEffect, useRef, useState } from 'react'
import { Paper, paper, tokens } from '../../../look'
import { useGame } from '../../shell/useGame'

// What the papers are pinned to. Each place has its own: the shed's upright planks, the
// weather hut's grey boards, the relay hut at night, the top of the workbench, the open sky.
// Baked once for a width and tiled down the page, so scrolling costs nothing.
const KINDS = {
  shed: { hour: 'morning', dir: 'up', tones: ['#c99a6a', '#d2a878', '#bf8c5c', '#d8b184', '#c69465'], roof: '#9a4a3c' },
  hut: { hour: 'overcast', dir: 'across', tones: ['#a9998a', '#b5a696', '#9d8c7c', '#bcae9f'], roof: '#6d5a55' },
  relay: { hour: 'night', dir: 'across', tones: ['#3d3a57', '#444161', '#373450', '#484565'], roof: '#2b2743' },
  bench: { hour: 'morning', dir: 'across', tones: ['#c39468', '#cda176', '#ba8a5e'], roof: null },
}
const TILE = 576                                       // three grain tiles

function drawBoards(ctx, w, { dir, tones, hour }) {
  const st = tokens.stocks[hour]
  const r = paper.rng(`boards:${hour}:${dir}`)
  const across = dir === 'across'
  const [long, wide] = across ? [w, TILE] : [TILE, w]
  const n = Math.max(3, Math.round(wide / (across ? 72 : 64)))
  const at = (a, b) => (across ? [a, b] : [b, a])
  let from = 0
  for (let i = 0; i < n; i++) {
    const to = i === n - 1 ? wide : (wide * (i + 1)) / n + (r() - 0.5) * 12
    ctx.fillStyle = tones[(i * 2 + (i % 3)) % tones.length]
    ctx.fillRect(...at(0, from), ...at(long, to - from))
    ctx.fillStyle = 'rgba(38, 42, 61, 0.5)'            // the gap, with a light lip under it
    ctx.fillRect(...at(0, to - 1.5), ...at(long, 1.5))
    ctx.fillStyle = st.dark ? 'rgba(246, 239, 224, 0.07)' : 'rgba(255, 250, 240, 0.28)'
    ctx.fillRect(...at(0, from), ...at(long, 1.5))
    ctx.strokeStyle = st.dark ? 'rgba(20, 22, 40, 0.28)' : 'rgba(80, 50, 30, 0.17)'
    ctx.lineWidth = 1.1
    for (let k = 0; k < long / 60; k++) {              // figure in the wood, kept off the seam of the tile
      const len = 30 + r() * 70, a = r() * Math.max(1, long - len - 8) + 4, b = from + 8 + r() * (to - from - 16), up = (r() - 0.5) * 5
      ctx.beginPath(); ctx.moveTo(...at(a, b)); ctx.quadraticCurveTo(...at(a + len / 2, b + up), ...at(a + len, b)); ctx.stroke()
    }
    ctx.fillStyle = 'rgba(38, 42, 61, 0.55)'
    for (const s of [0.12, 0.62]) { ctx.beginPath(); ctx.arc(...at(long * s + r() * 6, from + 9), 1.6, 0, 7); ctx.fill() }
    from = to
  }
  paper.grainOver(ctx, null, paper.grainTile({ tone: st.dark ? 'dark' : 'light' }))
}

// The strip over the wall: a little sky, the far hill, and the roof's edge.
function drawEaves(ctx, { w, h, dpr }, { hour, roof }) {
  const st = tokens.stocks[hour]
  const grain = paper.grainTile({ dpr, tone: st.dark ? 'dark' : 'light' })
  const core = st.dark ? '#c9c6c0' : tokens.cream
  const eave = h - 34
  ctx.fillStyle = st.sky[1]; ctx.fillRect(0, 0, w, h)
  paper.grainOver(ctx, null, grain)
  if (st.dark) {
    const r = paper.rng('stars')
    ctx.fillStyle = tokens.cream
    for (let i = 0; i < w / 26; i++) { const x = r() * w, y = r() * eave * 0.6, d = 1 + r() * 1.4; ctx.beginPath(); ctx.moveTo(x, y - d); ctx.lineTo(x + d, y); ctx.lineTo(x, y + d); ctx.lineTo(x - d, y); ctx.fill() }
  } else {
    for (const [x, y, s] of [[0.52, 0.24, 78], [0.9, 0.46, 60]]) {
      paper.drawSheet(ctx, paper.loop(paper.cloud(w * x, eave * y, s, s * 0.32, { seed: `c${x}` }), { seed: `c${x}`, rough: 1.4, lip: 0 }), { fill: st.cloud, grain, shadow: tokens.shadows.near })
    }
  }
  ;[[0.72, 0.09, 1], [0.86, 0.07, 2.4]].forEach(([y, by, p], i) => paper.drawSheet(ctx,
    paper.band({ x1: w, top: (x) => eave * (y + by * Math.sin(x / 150 + p)), bottom: h, seed: `far${i}`, rough: 3, lip: 3 }), { fill: st.land[i + 1], core, grain, shadow: tokens.shadows.flat }))
  const roofTop = [[-20, eave - 10], [w + 20, eave - 15], [w + 20, h - 10], [-20, h - 6]]
  paper.drawSheet(ctx, { outer: roofTop, inner: roofTop }, { fill: roof, grain, shadow: tokens.shadows.lifted })
  paper.strokeInk(ctx, [[-20, h - 14], [w + 20, h - 18]], { width: 1.4, alpha: 0.5, seed: 'eave' })
  for (let x = 14; x < w; x += 34) paper.strokeInk(ctx, [[x, eave - 9], [x - 3, h - 12]], { width: 1.1, alpha: 0.35, seed: `tile${x}` })
}

export default function Wall({ kind = 'shed', className = '', children, ...rest }) {
  const k = KINDS[kind]
  const { sound } = useGame()
  useEffect(() => { sound.bed(kind === 'bench' ? 'shed' : kind) }, [sound, kind])
  const host = useRef(null)
  const eaves = useRef(null)
  const [w, setW] = useState(() => Math.min(1920, window.innerWidth))
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setW(Math.min(1920, Math.round(e.contentRect.width))))
    watch.observe(host.current)
    return () => watch.disconnect()
  }, [])
  useEffect(() => {
    let live = true
    paper.bakedURL(`wall|${kind}|${w}|${paper.deviceDensity()}`, () => paper.bake(w, TILE, (ctx) => drawBoards(ctx, w, k)))
      .then((url) => { if (live && host.current) host.current.style.backgroundImage = `url(${url})` })
    if (k.roof) { const h = eaves.current.clientHeight; paper.bake(w, h, (ctx, box) => drawEaves(ctx, box, k), { canvas: eaves.current }) }
    return () => { live = false }
  }, [kind, k, w])
  return (
    <Paper as="main" hour={k.hour} className={`wwh-page ${className}`} data-wall={kind} {...rest}>
      <div className="wwh-wall" ref={host} style={{ backgroundColor: k.tones[0], backgroundSize: `${w}px ${TILE}px` }}>
        {k.roof && <canvas className="wwh-eaves" ref={eaves} aria-hidden="true" />}
        <div className="wwh-in">{children}</div>
      </div>
    </Paper>
  )
}
