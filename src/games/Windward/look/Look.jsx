import { useEffect, useRef, useState } from 'react'
import {
  Paper, Card, Speech, InkButton, Label, Dialog, Picker, RatingLine, Marks, Stamp, RankBadge, DayStrip,
  Rows, ListRow, ChartCell, KiteStage, KiteStill, COLOURS, tokens, paper,
} from './index.js'
import './look.css'

// The style sheet: every part of the look on one page, at phone and desktop width.
// The words here are samples for layout. The game's words come from words/.

const SHAPES = {
  'square sail': { rest: 2500, in: 2500, pause: 2500, out: 2500 },
  'even kite': { rest: 500, in: 4000, pause: 500, out: 4000 },
  'long tail': { rest: 500, in: 3200, pause: 500, out: 4800 },
  'tall top': { rest: 500, in: 4800, pause: 500, out: 3200 },
  'right wing': { rest: 500, in: 3200, pause: 2000, out: 3200 },
  'left wing': { rest: 2000, in: 3200, pause: 500, out: 3200 },
  'a quick breath': { rest: 300, in: 1500, pause: 300, out: 1900 },
}
const SEQ = ['rest', 'in', 'pause', 'out']
const DRIFT = { rest: 0.9, in: 0.94, pause: 1.9, out: 1.07 }   // the sample breath: near the plan, with a pause that runs over
const FITS = ['rest', 'in', 'out']
const HOLD = 2200

// A made-up breath against a plan, for showing the stage. at: ms since the start.
function sampleBreath(plan, at, { hide = false } = {}) {
  const mine = Object.fromEntries(SEQ.map((p) => [p, Math.round(plan[p] * DRIFT[p])]))
  const whole = SEQ.reduce((s, p) => s + mine[p], 0)
  const t = at % (whole + HOLD)
  if (t >= whole) return { parts: mine, bead: null, stitched: FITS, hidden: false }
  const parts = {}
  let left = t
  for (const p of SEQ) { parts[p] = Math.max(0, Math.min(mine[p], left)); left -= mine[p] }
  let lead = t, bead = null
  for (const p of SEQ) {
    if (lead < plan[p]) { bead = { part: p, through: lead / plan[p] }; break }
    lead -= plan[p]
  }
  return { parts, bead: bead ?? { part: 'out', through: 1 }, stitched: [], hidden: hide }
}

function Baked({ w = 320, h = 200, draw, deps = [], density, label, className = '' }) {
  const ref = useRef(null)
  useEffect(() => {
    paper.bake(w, h, draw, { canvas: ref.current, dpr: density ?? paper.deviceDensity() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h, density, ...deps])
  return <canvas ref={ref} className={`lk-baked ${className}`} style={{ aspectRatio: `${w} / ${h}` }} role="img" aria-label={label} />
}

function drawTools(ctx, { w, h, dpr }) {
  const grain = paper.grainTile({ dpr })
  ctx.fillStyle = tokens.stocks.morning.sky[1]
  ctx.fillRect(0, 0, w, h)
  paper.grainOver(ctx, null, grain)
  // torn: a cream core shows along the tear
  paper.drawSheet(ctx, paper.band({ x1: w, top: (x) => 70 + Math.sin(x / 50) * 8, bottom: h + 20, seed: 'demo-a', rough: 6, lip: 7 }), { fill: tokens.stocks.morning.land[1], grain, seed: 'a' })
  paper.drawSheet(ctx, paper.band({ x1: w, top: (x) => 128 - Math.sin(x / 70) * 6, bottom: h + 20, seed: 'demo-b', rough: 5, lip: 6 }), { fill: tokens.stocks.morning.land[3], grain, seed: 'b' })
  // misregistered print
  paper.printed(ctx, paper.circle(62, 44, 24), { fill: tokens.stocks.morning.sun, grain, seed: 'sun' })
  // cut: something made
  paper.drawSheet(ctx, paper.sheet(96, 60, { seed: 'note', edge: 'cut', x: w - 128, y: 22 }), { fill: tokens.cream, grain: paper.readGrain({ dpr }), shadow: tokens.shadows.lifted, seed: 'note' })
  paper.pin(ctx, w - 80, 30)
  // pencil is a plan, ink is what happened, stitches are a side that fit
  paper.strokePencil(ctx, [[w - 118, 50], [w - 44, 50]])
  paper.strokeInk(ctx, [[w - 118, 62], [w - 44, 62]], { seed: 'l' })
  paper.strokeInk(ctx, [[w - 118, 73], [w - 44, 73]], { seed: 'm', width: 1.6 })
  paper.strokeStitches(ctx, paper.stitches([w - 118, 73], [w - 44, 73], { gap: 9, len: 8 }))
}

function Section({ title, note, children }) {
  return (
    <section className="lk-section">
      <h2 className="ww-name lk-h">{title}</h2>
      {note && <p className="ww-small lk-note">{note}</p>}
      {children}
    </section>
  )
}

function StageDemo({ shape, colour, hide, plan = true, freeze }) {
  const target = SHAPES[shape]
  const start = useRef(null)
  const live = (now) => {
    start.current ??= now
    return sampleBreath(target, freeze ?? now - start.current, { hide })
  }
  return <KiteStage live={live} plan={plan ? target : null} colour={colour} label={`a sample ${shape}, drawn as it is breathed`} />
}

export default function Look() {
  const query = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
  const freeze = query.has('freeze') ? Number(query.get('freeze')) : undefined
  const [colour, setColour] = useState('rose')
  const [shape, setShape] = useState('even kite')
  const [hide, setHide] = useState(false)
  const [plan, setPlan] = useState(true)
  const [six, setSix] = useState(null)
  const [calm, setCalm] = useState(null)
  const [open, setOpen] = useState(false)
  const [held, setHeld] = useState(false)

  return (
    <Paper as="main" hour="morning" className="lk">
      <header className="lk-head">
        <Label>paper hill press · style sheet</Label>
        <h1 className="ww-title">windward</h1>
        <Card className="lk-rules" tilt="l">
          <ul className="lk-list">
            <li><b>torn edge</b> means land.</li>
            <li><b>cut edge</b> means something made.</li>
            <li><b>pencil</b> is a plan.</li>
            <li><b>ink</b> is what happened.</li>
            <li><b>stitches</b> are a side that fit.</li>
            <li>only the kite moves smoothly. everything else moves in steps, about 12 a second.</li>
            <li>panels stay cream, so the ink always reads.</li>
          </ul>
        </Card>
      </header>

      <Section title="papers by hour" note="an hour is a different set of papers, never a lighting effect. each scene is baked once at the device's size.">
        <div className="lk-grid lk-grid--hours">
          {tokens.hours.map((hour) => (
            <Paper key={hour} hour={hour} className="lk-hour">
              <Baked w={360} h={230} draw={(ctx, box) => paper.drawHour(ctx, box, hour)} deps={[hour]} label={`sample hill, ${hour}`} />
              <div className="lk-hour-foot">
                <Label>{hour}</Label>
                <KiteStill parts={SHAPES['right wing']} colour="ochre" size={44} core />
                <Card snug edge="cut"><span className="ww-small">cream at every hour</span></Card>
              </div>
            </Paper>
          ))}
        </div>
      </Section>

      <Section title="the tools" note="torn with a cream core, cut, printed off register, pencil, ink, stitches. below: the same grain at one pixel per point and dimmed, where it has to read as paper and not as dirt.">
        <div className="lk-grid lk-grid--two">
          <Baked w={360} h={200} draw={drawTools} label="torn and cut paper, pencil, ink and stitches" />
          <div className="lk-dim-wrap">
            <Baked w={360} h={200} density={1} draw={drawTools} label="the same, at low density" />
            <div className="lk-dim" aria-hidden="true" />
            <span className="lk-dim-tag ww-small">1× density, screen dimmed</span>
          </div>
        </div>
        <div className="lk-grid lk-grid--three" style={{ marginTop: 24 }}>
          <Card edge="torn"><Label>torn</Label><p className="ww-body">a scrap of land. the core shows along the tear.</p></Card>
          <Card edge="deckle"><Label>deckle</Label><p className="ww-body">a sheet. the usual panel.</p></Card>
          <Card edge="cut"><Label>cut</Label><p className="ww-body">trimmed with scissors. something made.</p></Card>
        </div>
      </Section>

      <Section title="type">
        <Card>
          <Label plum>the kite-maker</Label>
          <p className="ww-say" style={{ margin: '8px 0 16px' }}>a smaller kite is the same kite.</p>
          <hr className="ww-rule" />
          <h3 className="ww-name">square sail</h3>
          <p className="ww-body">atkinson hyperlegible, 16 px, for everything read in a sentence.</p>
          <p className="ww-small ww-quiet">14 px, the smallest text there is. pencil grey, 5.6 to 1 on cream.</p>
          <p className="ww-count" style={{ marginTop: 8 }}>3 rounds · 2.5 / 2.5 / 2.5 / 2.5</p>
        </Card>
      </Section>

      <Section title="buttons" note="the ink frame means it can be pressed. of two choices, the one not suggested is greyer.">
        <Card>
          <div className="lk-row">
            <InkButton>fly today&rsquo;s kites</InkButton>
            <InkButton quiet>finish for today</InkButton>
            <InkButton disabled>not open yet</InkButton>
            <InkButton hint="esc">stop</InkButton>
          </div>
          <div className="lk-pads">
            <InkButton big hint="↑ or i">breathe in</InkButton>
            <InkButton big held={held} aria-pressed={held} onClick={() => setHeld((v) => !v)} hint={held ? 'holding' : '↓ or o'}>breathe out</InkButton>
          </div>
        </Card>
        <div className="lk-row" style={{ marginTop: 16 }}>
          <InkButton>on the page itself</InkButton>
          <InkButton quiet>dizzy or short of air</InkButton>
        </div>
      </Section>

      <Section title="marks, stamp and ranks" note="six marks for six kites: a dot, a filled kite, an outline kite, a dash. a ring means held until the question is answered.">
        <Card>
          <div className="lk-stack">
            <div className="lk-pair"><Marks marks={['hit', 'hit', 'miss', 'hit']} label="sample: kites one, two and four succeeded, three did not, two to fly" /><span className="ww-small ww-quiet">in a round</span></div>
            <div className="lk-pair"><Marks marks={[true, false, null, true, true, true]} held={[5]} label="sample: a finished round" /><span className="ww-small ww-quiet">finished, the last held</span></div>
            <div className="lk-pair"><Marks marks={['hit', 'hit', 'free', 'hit', 'hit']} label="sample: an own round" /><span className="ww-small ww-quiet">own round</span></div>
          </div>
          <hr className="ww-rule" />
          <div className="lk-row" style={{ alignItems: 'center', gap: 24 }}>
            <Stamp sub="dec 23 · medium">earned</Stamp>
            <Stamp round sub="dec 23">earned</Stamp>
          </div>
          <hr className="ww-rule" />
          <div className="lk-ranks">
            <RankBadge>not yet</RankBadge>
            {Object.keys(tokens.ranks).map((r) => <RankBadge key={r} rank={r} />)}
          </div>
          <hr className="ww-rule" />
          <DayStrip days={['m', 't', 'w', 't', 'f', 's'].map((name, i) => ({ name, flown: i === 1 || i === 3 })).concat({ name: 'today', flown: true, today: true })} />
        </Card>
      </Section>

      <Section title="asking" note="a 1 to 6 picker with no midpoint, and a line with no mark on it until one is made.">
        <div className="lk-grid lk-grid--two">
          <Card>
            <Picker legend="how close was that kite to the plan?" value={six} onChange={setSix} low="not close" high="very close" />
          </Card>
          <Card>
            <RatingLine label="right now i feel" low="tense" high="relaxed" value={calm} onChange={setCalm} decline="prefer not to answer" onDecline={() => setCalm(null)} unmarked="not marked" />
            <hr className="ww-rule" />
            <RatingLine low="tense" high="relaxed" readOnly marks={[{ at: 38, kind: 'before' }, { at: 64, kind: 'after' }]} />
          </Card>
        </div>
        <div className="lk-row" style={{ marginTop: 16 }}>
          <InkButton onClick={() => setOpen(true)}>open a dialog</InkButton>
        </div>
        <Dialog open={open} onClose={() => setOpen(false)} title="end this round?"
          actions={<><InkButton onClick={() => setOpen(false)}>keep flying</InkButton><InkButton quiet onClick={() => setOpen(false)}>end this round</InkButton></>}>
          <p className="ww-body">the kites you have flown are kept.</p>
        </Dialog>
      </Section>

      <Section title="a list" note="0 rounds: not yet. 1: the stamp, its date and size. 2 or more: the count and the rank. a row that opens something takes the ink frame.">
        <Card edge="deckle">
          <div className="lk-pair" style={{ marginBottom: 4 }}><Label>earn these to open level 2</Label></div>
          <Rows>
            <ListRow core kite={<KiteStill parts={SHAPES['even kite']} colour="ochre" />} name="even kite" line="in and out the same length"
              side={<><RankBadge rank="adept" /><span className="ww-count">12 rounds</span></>} />
            <ListRow core kite={<KiteStill parts={SHAPES['square sail']} colour="teal" />} name="square sail" line="all four parts the same"
              side={<Stamp sub="dec 23 · medium">earned</Stamp>} />
            <ListRow kite={<KiteStill plan={SHAPES['left wing']} />} name="left wing" line="a long rest at the bottom" side={<RankBadge>not yet</RankBadge>} />
            <ListRow onPress={() => {}} kite={<KiteStill parts={SHAPES['long tail']} colour="indigo" />} name="long tail" line="out-breath longer than in"
              side={<><RankBadge rank="novice" /><span className="ww-count">2 rounds</span></>} />
          </Rows>
        </Card>
      </Section>

      <Section title="the wind chart" note="a ring is before, a kite is after. no average, arrow or highlight.">
        <Card edge="cut">
          <div className="lk-chart">
            <ChartCell name="even, slower" kite={<KiteStill parts={SHAPES['even kite']} colour="teal" size={40} />} state="earned" stateLabel="earned" count="2 rated"
              lines={[{ name: 'tense to relaxed', pairs: [[35, 62], [48, 70]] }, { name: 'drowsy to alert', pairs: [[55, 50], [40, 58]] }]} pick="calm kite" />
            <ChartCell name="long tail, your pace" kite={<KiteStill parts={SHAPES['long tail']} colour="indigo" size={40} />} state="flown" stateLabel="flown" count="1 rated"
              lines={[{ name: 'tense to relaxed', pairs: [[50, 44]] }, { name: 'drowsy to alert', pairs: [[30, 61]] }]} />
            <ChartCell name="tall top, quicker" kite={<KiteStill plan={SHAPES['tall top']} size={40} />} state="todo" stateLabel="not yet" />
            <ChartCell name="square, slower" kite={<KiteStill plan={SHAPES['square sail']} size={40} />} state="aside" stateLabel="set aside" />
            <ChartCell onPress={() => {}} name="even, your pace" kite={<KiteStill parts={SHAPES['even kite']} colour="rose" size={40} />} state="flown" stateLabel="flown" count="1 rated"
              lines={[{ name: 'tense to relaxed', pairs: [[42, 66]] }]} />
          </div>
        </Card>
      </Section>

      <Section title="the live kite" note="in is up, pause is right, out is down, rest is left. it is made flat on a pinned pattern sheet, so nothing stands behind it. pencil is the plan, the bead shows where the spar should end, and a spar that fit is stitched.">
        <div className="lk-stage-controls">
          <div className="lk-row" role="group" aria-label="shape">
            {['square sail', 'even kite', 'long tail', 'right wing', 'a quick breath'].map((s) => <InkButton key={s} quiet={shape !== s} aria-pressed={shape === s} onClick={() => setShape(s)}>{s}</InkButton>)}
          </div>
          <div className="lk-row" role="group" aria-label="colourway">
            {COLOURS.map((c) => <InkButton key={c} quiet={colour !== c} aria-pressed={colour === c} onClick={() => setColour(c)}>{c}</InkButton>)}
          </div>
          <div className="lk-row">
            <InkButton aria-pressed={plan} onClick={() => setPlan((v) => !v)}>plan and bead</InkButton>
            <InkButton aria-pressed={hide} onClick={() => setHide((v) => !v)}>hidden under tracing paper</InkButton>
          </div>
        </div>
        <div className="lk-grid lk-grid--stages">
          <div><StageDemo key={`${shape}${plan}`} shape={shape} colour={colour} hide={hide} plan={plan} freeze={freeze} /><p className="ww-small lk-note">{shape}, as it is breathed</p></div>
          <div><KiteStage parts={{ rest: 450, in: 4100, pause: 900, out: 4300 }} plan={SHAPES['even kite']} stitched={['rest', 'in', 'out']} colour="teal" label="a finished sliver over its plan" /><p className="ww-small lk-note">a finished sliver over its plan: three spars stitched</p></div>
          <div><KiteStage hidden plan={SHAPES['right wing']} bead={{ part: 'pause', through: 0.6 }} parts={{ rest: 600, in: 3000, pause: 900 }} colour="indigo" label="a hidden kite" /><p className="ww-small lk-note">hidden: the sheet is opaque and the kite is not drawn at all</p></div>
        </div>
      </Section>

      <Section title="finished kites" note="each colourway has its own print on the deeper quarters, so they can be told apart with no colour. the last row is the same kites in grey.">
        <Card>
          <div className="lk-kites">
            {Object.entries(SHAPES).map(([name, parts], i) => (
              <figure key={name} className="lk-fig">
                <KiteStill parts={parts} colour={COLOURS[i % COLOURS.length]} size={72} label={name} />
                <figcaption className="ww-small">{name}</figcaption>
              </figure>
            ))}
          </div>
          <hr className="ww-rule" />
          <div className="lk-kites lk-grey">
            {COLOURS.map((c) => (
              <figure key={c} className="lk-fig">
                <KiteStill parts={SHAPES['right wing']} colour={c} size={72} label={`${c}, in grey`} />
                <figcaption className="ww-small">{c}</figcaption>
              </figure>
            ))}
          </div>
          <hr className="ww-rule" />
          <div className="lk-kites">
            <figure className="lk-fig"><KiteStill plan={SHAPES['long tail']} size={72} label="a pencil kite" /><figcaption className="ww-small">not yet: pencil</figcaption></figure>
            <figure className="lk-fig"><KiteStill parts={{ rest: 400, in: 3900, pause: 1100, out: 5200 }} plan={SHAPES['long tail']} stitched={['in', 'rest', 'out']} colour="rose" size={96} label="a kite over its plan" /><figcaption className="ww-small">over its plan</figcaption></figure>
            <figure className="lk-fig"><KiteStill parts={{ rest: 300, in: 2100, pause: 300, out: 2600 }} colour="moss" size={72} label="a very thin kite" /><figcaption className="ww-small">0.3 s rest and pause</figcaption></figure>
          </div>
        </Card>
        <div className="lk-grid lk-grid--hours" style={{ marginTop: 16 }}>
          {tokens.hours.map((hour, i) => (
            <div key={hour} className="lk-sky" style={{ background: tokens.stocks[hour].sky[1] }}>
              <KiteStill parts={SHAPES['even kite']} colour={COLOURS[i]} unit={9} tail core />
              <KiteStill parts={SHAPES['right wing']} colour={COLOURS[(i + 2) % 5]} unit={9} tail core />
              <KiteStill parts={SHAPES['square sail']} colour={COLOURS[(i + 3) % 5]} unit={9} tail core />
            </div>
          ))}
        </div>
      </Section>

      <Section title="a teacher speaking">
        <div className="lk-speech">
          <Speech who="the kite-maker">
            <p className="ww-say">you already have a feel for the wind.</p>
            <hr className="ww-rule" />
            <div className="lk-pair"><span className="ww-small">your first round</span><Marks marks={['hit', 'hit', 'hit', 'hit', 'free', 'hit']} label="sample marks" /></div>
            <div style={{ marginTop: 16 }}><InkButton>go on</InkButton></div>
          </Speech>
        </div>
      </Section>
    </Paper>
  )
}
