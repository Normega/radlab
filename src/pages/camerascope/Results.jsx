import { useEffect, useRef } from 'react'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Chip from '../../components/ui/Chip'
import { stepById, pacerAt } from '../../games/shared/breath/cameraScopeSession.js'

const titleOf = (id) => stepById(id)?.title ?? id
const SENT = {
  sending: 'Saving to the lab’s database. Keep this page open.',
  done: 'Saved to the lab’s database.',
  failed: 'Not saved to the lab’s database. Check the connection and try again, or save the file.',
}
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`

export default function Results({ score, problem, pacer, blocks, video, saveError, file, saved, sent, onSend, onSave, onShare, canShare, onAgain }) {
  const checks = [...(pacer?.checks ?? []), ...(score?.checks ?? []).filter(c => !pacer?.checks.length || !['hold', 'empty'].includes(c.id))]
  const missed = checks.filter(c => !c.pass).length
  const hasTag = !!score?.tag
  return (
    <>
      <Card as="section" title={problem ? 'No result this time' : pacer ? (missed === 0 ? 'The camera kept up with you' : 'What the camera saw') : missed === 0 && hasTag ? 'The camera kept up with the tag' : 'What the camera saw'}>
        <div style={S.col}>
          {problem && <p style={S.p}>{problem}</p>}
          {!problem && !hasTag && !pacer && <p style={S.p}>There was no usable tag signal, so breaths could not be compared. The traces below show the camera alone.</p>}
          {checks.length > 0 && (
            <ul style={S.list}>
              {checks.map(c => (
                <li key={c.label} style={S.item}>
                  <span style={S.itemWords}>
                    <span style={S.itemLabel}>{c.label}</span>
                    <span style={S.hint}>{c.value} (target: {c.target})</span>
                  </span>
                  <Chip tone={c.pass ? 'success' : 'warning'}>{c.pass ? 'Met' : 'Not met'}</Chip>
                </li>
              ))}
            </ul>
          )}
          {pacer && <p style={S.hint}>A miss can be yours or the camera’s. Shaded parts were left out because the camera could not tell. The targets are proposals.</p>}
          {saveError && <p style={S.err} role="alert">{saveError}</p>}
          {hasTag && <p style={S.hint}>The tag is the comparison here, not proof. The targets are the plan’s proposals for a person sitting still.</p>}
          {sent && <p style={sent === 'failed' ? S.err : S.p} role="status">{SENT[sent]}</p>}
          {file && (
            <div style={S.row}>
              {onSend && (!sent || sent === 'failed') && <Button onClick={onSend}>{sent ? 'Try again' : 'Save to the lab'}</Button>}
              <Button variant={onSend ? 'secondary' : 'primary'} onClick={onSave}>{saved ? 'Save file again' : 'Save file'}</Button>
              {canShare && <Button variant="secondary" onClick={onShare}>Share file</Button>}
              <Button variant="quiet" onClick={onAgain}>Run again</Button>
            </div>
          )}
          {file && <p style={S.hint}>{saved ? `Saved ${file.name}. ` : ''}{video ? `Video: ${video.file}, ${video.frames} frames, no sound. Both files are in the folder you chose.` : `The file holds movement numbers and tag readings, with no picture or sound (${(file.size / 1e6).toFixed(1)} MB).`}</p>}
        </div>
      </Card>

      {score?.blocks.map((b, i) => (
        <Card as="section" key={b.id} title={titleOf(b.id)}>
          <div style={S.col}>
            <Trace block={b} camDepth={score.camera.depthPx} tagDepth={score.tag?.depthMg} hasTag={hasTag && b.kind !== 'empty'} cues={blocks?.[i]?.cues} row={pacer?.rows[i]} />
            <p style={S.p}>{describe(b, pacer?.rows[i])}</p>
            {pacer?.rows[i].moves?.length > 0 && (
              <ul style={S.moves}>
                {pacer.rows[i].moves.map((m, k) => <li key={k}>{m.text}: {moveWords(m)}</li>)}
              </ul>
            )}
          </div>
        </Card>
      ))}

      {score && (
        <p style={S.hint}>
          A normal breath moved the picture {score.camera.depthPx.toFixed(1)} px
          {score.tag ? ` and the tag ${Math.round(score.tag.depthMg)} mg` : ''}.
          {score.camera.pacerR < 0 ? ' The camera trace ran upside down against the pacer, which usually means it followed something other than the shoulders.' : ''}
        </p>
      )}
    </>
  )
}

function moveWords(m) {
  const back = m.backS === 0 ? 'the camera kept track' : m.backS == null ? 'the camera did not recover before the next one' : `the camera could tell again after ${m.backS} s`
  return `${back}. ${m.judged ? `${m.found} of ${m.judged} breaths found` : 'No breath could be judged'}${m.asked > m.judged && m.judged ? `, ${m.asked - m.judged} not judged` : ''}.`
}

function describe(b, row) {
  const unknown = b.unknownPct >= 1 ? ` The camera could not tell for ${Math.round(b.unknownPct)}% of this step.` : ''
  if (b.kind === 'empty') return `Camera: ${plural(b.camCount, 'breath')}.${unknown}`
  if (row?.asked) {
    const out = row.asked - row.judged
    return `${row.found} of ${row.judged} matched the line, ${row.missed.length} missed, ${row.extra} extra.`
      + `${out ? ` ${plural(out, 'more breath')} not judged, because the camera could not tell.` : ''}`
      + `${row.found ? ` Breaths began ${(row.lagMs / 1000).toFixed(1)} s after the line.` : ''} As it happened: ${row.live.found} of ${row.live.judged} found, ${row.live.extra} extra.${unknown}`
  }
  const hold = b.kind === 'hold' ? ` During the holds, the camera saw ${b.holdBreathsCam}${b.holdBreathsTag != null ? ` and the tag ${b.holdBreathsTag}` : ''}.` : ''
  if (b.tagCount == null) return `Camera: ${plural(b.camCount, 'breath')}.${hold}${unknown}`
  const timing = Number.isFinite(b.onsetMs)
    ? ` The camera marked inhales ${Math.abs(Math.round(b.onsetMs))} ms ${b.onsetMs >= 0 ? 'after' : 'before'} the tag (median).` : ''
  return `Tag: ${plural(b.tagCount, 'breath')}. Camera: ${b.matched} found, ${b.missed} missed, ${b.extra} extra.${timing}${hold}${unknown}`
}

// Camera and tag, each scaled by its own normal breath, on one time axis.
// The line that was followed is drawn behind the camera's trace; a red mark under
// it is a paced breath the camera missed. Shaded = left out, the camera could not tell.
function Trace({ block, camDepth, tagDepth, hasTag, cues, row }) {
  const ref = useRef(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const draw = () => {
      const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = 160
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
      const cs = getComputedStyle(cv), col = (n) => cs.getPropertyValue(n).trim()
      const ctx = cv.getContext('2d')
      ctx.scale(dpr, dpr)
      ctx.fillStyle = col('--bgc'); ctx.fillRect(0, 0, W, H)
      const { t, cam, tag, bad } = block.trace
      if (t.length < 2) return
      const x = (ms) => (ms - block.t0Ms) / (block.t1Ms - block.t0Ms) * W
      ctx.fillStyle = col('--bg')
      for (let i = 0; i < t.length; i++) if (bad[i]) ctx.fillRect(x(t[i]), 0, W / t.length + 1, H)
      const lane = hasTag ? 72 : 144
      if (cues?.length) {
        ctx.strokeStyle = col('--pkbs'); ctx.lineWidth = 4
        ctx.beginPath()
        for (let q = 0; q <= W; q += 2) { const y = 4 + (lane - 8) * (1 - 0.9 * pacerAt(cues, block.t0Ms + q / W * (block.t1Ms - block.t0Ms)).size); if (q) ctx.lineTo(q, y); else ctx.moveTo(q, y) }
        ctx.stroke()
        ctx.fillStyle = col('--err-tx')
        if (block.kind === 'paced') for (const m of row?.missed ?? []) ctx.fillRect(x(m.t), lane - 4, 12, 4)
      }
      const line = (v, depth, top, name, color, onsets) => {
        const s = Float64Array.from(v).sort(), lo = s[Math.floor(s.length * 0.01)], hi = s[Math.floor(s.length * 0.99)], mid = (lo + hi) / 2
        const range = Math.max(1.5 * depth, 1.1 * (hi - lo))
        const y = (q) => top + lane / 2 - Math.max(-0.5, Math.min(0.5, (q - mid) / range)) * (lane - 8)
        ctx.strokeStyle = col('--bds'); ctx.lineWidth = 1
        ctx.beginPath()
        for (const o of onsets) { ctx.moveTo(x(o), top + 4); ctx.lineTo(x(o), top + lane - 4) }
        ctx.stroke()
        ctx.strokeStyle = color; ctx.lineWidth = 2
        ctx.beginPath()
        v.forEach((q, i) => (i ? ctx.lineTo(x(t[i]), y(q)) : ctx.moveTo(x(t[i]), y(q))))
        ctx.stroke()
        ctx.font = '600 12px "DM Sans", system-ui, sans-serif'
        const w = ctx.measureText(name).width
        ctx.fillStyle = col('--bgc'); ctx.fillRect(0, top, w + 12, 16)
        ctx.fillStyle = color; ctx.fillText(name, 4, top + 12)
      }
      line(cam, camDepth, 4, 'Camera', col('--pkd'), block.camOnsets)
      if (hasTag && tag) line(tag, tagDepth, 84, 'Tag', col('--info-tx'), block.tagOnsets)
    }
    draw()
    window.addEventListener('resize', draw)
    return () => window.removeEventListener('resize', draw)
  }, [block, camDepth, tagDepth, hasTag, cues, row])
  return <canvas ref={ref} style={S.canvas} role="img" aria-label={`Breathing traces for ${titleOf(block.id)}, inhale upwards, with a line at each inhale`} />
}

const S = {
  col: { display: 'flex', flexDirection: 'column', gap: 16 },
  row: { display: 'flex', gap: 8, flexWrap: 'wrap' },
  p: { fontSize: 16, lineHeight: 1.5, color: 'var(--tx)', margin: 0 },
  hint: { fontSize: 14, lineHeight: 1.5, color: 'var(--tx2)', margin: 0, overflowWrap: 'anywhere' },
  err: { fontSize: 14, lineHeight: 1.5, color: 'var(--err-tx)', margin: 0 },
  moves: { margin: 0, paddingLeft: 24, fontSize: 16, lineHeight: 1.5, color: 'var(--tx)' },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' },
  item: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '8px 0', borderBottom: '1px solid var(--bd)' },
  itemWords: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  itemLabel: { fontSize: 16, color: 'var(--tx)' },
  canvas: { width: '100%', height: 160, display: 'block' },
}
