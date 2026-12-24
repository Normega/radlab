import { Card, InkButton, KiteStill, Label, Mark, tokens } from '../../look'
import { chartView, PACES, SHAPES } from '../../career'
import { useGame } from '../shell/useGame'
import Wall from './parts/Wall'
import { Numbers, Two, Ways, useHeading, useSheet } from './parts/Place'
import { ENDS, RECENT, colourOf, dateWords, linesOf, paceName, passWait, shapeOf, todayOf } from './parts/model'

const ACROSS = ['slower', 'yours', 'quicker'].filter((p) => PACES.includes(p))
const MARK = { notFlown: 'todo', flown: 'miss', earned: 'hit', aside: 'free' }
const WORD = { notFlown: 'chart.notFlown', flown: 'chart.flown', earned: 'chart.earned', aside: 'chart.aside' }

// The sheet on the weather hut's wall (R64): the player's own marks, before and after. It
// draws no average, arrow, ranking or highlight, and says nothing about what they mean.
export default function Chart() {
  const { state, args, go, say } = useGame()
  const chart = chartView(state)
  const asked = args.cell === 'own' ? 'own' : chart.cells.find((c) => c.cell === args.cell)?.cell ?? null
  const title = useSheet('chart', asked, (cell) => `[data-cell="${cell}"]`)
  const find = (shape, pace) => chart.cells.find((c) => c.shape === shape && c.pace === pace)
  const open = (cell) => go('chart', { cell }, { replace: !!asked })
  const marked = chart.own.length > 0 || chart.cells.some((c) => c.rated)

  return (
    <Wall kind="hut" data-screen="chart">
      <Ways shut={asked && (() => go('chart', {}, { replace: true }))} />
      <Two open={!!asked}
        first={(
          <Card pin className="wwh-sheet" seed="chart">
            <h1 className="ww-title" ref={title} tabIndex={-1}>{say('chart.title')}</h1>
            <p className="ww-body ww-quiet wwh-under">{say(!chart.open ? 'level.why.nine' : marked ? 'chart.what' : 'chart.empty')}</p>
            {chart.open && (
              <div className="wwh-names">
                <p className="ww-body">{say('chart.lines')}</p>
                {['calm', 'energy'].map((line) => { const [low, high] = ENDS[line].map((id) => say(id)); return <div key={line} className="wwh-reading" data-line={line}><span>{low}</span><span className="wwh-track" /><span>{high}</span></div> })}
              </div>
            )}
            <table className="wwh-chart">
              <thead><tr><td />{ACROSS.map((p) => <th key={p} scope="col">{say(`name.pace.${paceName(state, p)}`)}</th>)}</tr></thead>
              <tbody>
                {SHAPES.map((shape) => (
                  <tr key={shape}>
                    <th scope="row"><KiteStill plan={shapeOf(shape)} size={40} /><span>{say(`name.row.${shape}`)}</span></th>
                    {ACROSS.map((pace) => { const c = find(shape, pace); return <td key={pace}><Cell c={c} shut={!chart.open} here={asked === c.cell} onPress={() => open(c.cell)} /></td> })}
                  </tr>
                ))}
              </tbody>
            </table>
            {chart.own.length > 0 && (
              <button type="button" data-cell="own" className="ww-btn wwh-ownrow" onClick={() => open('own')} aria-current={asked === 'own' || undefined}>
                <span>{say('chart.ownRow')}</span><span className="wwh-cell-marks"><Pairs marks={chart.own} last={RECENT} /></span>
              </button>
            )}
            <ul className="wwh-key">
              {Object.keys(MARK).map((k) => <li key={k}><Mark kind={MARK[k]} />{say(WORD[k])}</li>)}
              {marked && <><li><Ring />{say('rate.before')}</li><li><Dart />{say('rate.after')}</li></>}
            </ul>
            <Pass chart={chart} />
          </Card>
        )}
        second={asked && <Slip key={asked} chart={chart} which={asked} />} />
    </Wall>
  )
}

function Cell({ c, shut, here, onPress }) {
  const { say } = useGame()
  const Tag = shut ? 'div' : 'button'
  return (
    <Tag type={shut ? undefined : 'button'} className={`wwh-cell ${shut ? '' : 'ww-btn'}`} onClick={shut ? undefined : onPress} data-cell={c.cell} aria-current={here || undefined}
      aria-label={shut ? undefined : [say('chart.cell.aria', { shape: c.shape, pace: c.said?.name ?? c.pace, state: say(WORD[c.state]), n: c.rated }), c.calm && say('chart.calmMark'), c.lively && say('chart.livelyMark')].filter(Boolean).join(', ')}>
      <Mark kind={MARK[c.state]} />
      {c.rated > 0 && <span className="wwh-cell-marks"><Pairs marks={c.marks} last={RECENT} /></span>}
      {(c.calm || c.lively) && (
        <span className="wwh-ties">
          {c.calm && <Tie colour="teal" text={say('chart.calmMark')} />}
          {c.lively && <Tie colour="ochre" text={say('chart.livelyMark')} />}
        </span>
      )}
    </Tag>
  )
}
// A pick is a kite tied to the cell, with its name beside it where there is room.
const Tie = ({ colour, text }) => <span className="wwh-tie"><KiteStill parts={{ rest: 1600, in: 1800, pause: 1600, out: 2800 }} colour={colour} size={24} /><span>{text}</span></span>

const Ring = () => <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="3.8" fill={tokens.cream} stroke={tokens.ink} strokeWidth="1.6" /></svg>
const Dart = () => <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 0.5 L10 6 L6 11.5 L2 6 Z" fill={tokens.ink} /></svg>

// Pairs of marks, oldest at the top, one line for each question.
function Pairs({ marks, last }) {
  return linesOf(marks, last).map(({ line, pairs }) => (
    <span key={line} className="wwh-pairs" data-line={line}>{pairs.map(([a, b], i) => <Track key={i} a={a} b={b} />)}</span>
  ))
}
function Track({ a, b, label }) {
  return (
    <span className="wwh-track" role={label ? 'img' : undefined} aria-label={label}>
      <i style={{ left: `${Math.min(a, b)}%`, width: `${Math.abs(a - b)}%` }} />
      <b style={{ left: `${a}%` }}><Ring /></b><b style={{ left: `${b}%` }}><Dart /></b>
    </span>
  )
}

// One cell, taken down to read: every pair in it with its day, and the two picks.
function Slip({ chart, which }) {
  const { state, add, say } = useGame()
  const own = which === 'own'
  const c = own ? null : chart.cells.find((x) => x.cell === which)
  const title = useHeading(which)
  const marks = own ? chart.own : c.marks
  const today = todayOf(state)
  const tie = (pick, cell) => add('pick', { which: pick, cell })
  return (
    <Card pin tilt="r" lift className="wwh-sheet wwh-slip" seed={`cell${which}`} as="section" aria-labelledby="wwh-cell">
      <div className="wwh-slip-head">
        <span className="wwh-slip-kite"><KiteStill size={104} {...(own ? { parts: shapeOf('own') } : c.state === 'notFlown' || c.state === 'aside' ? { plan: c.plan ?? shapeOf(c.shape) } : { parts: c.plan ?? shapeOf(c.shape), colour: colourOf(c.shape) })} /></span>
        <div>
          <h2 className="ww-say" id="wwh-cell" ref={title} tabIndex={-1}>{own ? say('chart.ownRow') : say('nine.cell', { shape: c.shape, pace: c.said?.name ?? c.pace })}</h2>
          {c?.plan && <Numbers>{say('nine.numbers', { plan: c.plan })}</Numbers>}
          {c && <p className="wwh-key wwh-under"><span className="wwh-state"><Mark kind={MARK[c.state]} />{say(WORD[c.state])}</span></p>}
        </div>
      </div>
      {c && chart.mayPick && c.plan && (
        <div className="wwh-stack">
          {[['calm', 'chart.calmMark', 'chart.setCalm'], ['lively', 'chart.livelyMark', 'chart.setLively']].map(([pick, tied, set]) => (c[pick]
            ? <div key={pick} className="wwh-row wwh-between"><Tie colour={pick === 'calm' ? 'teal' : 'ochre'} text={say(tied)} /><InkButton quiet onClick={() => tie(pick, null)}>{say('chart.unset')}</InkButton></div>
            : <InkButton key={pick} quiet wide onClick={() => tie(pick, c.cell)}>{say(set)}</InkButton>))}
        </div>
      )}
      <Label className="wwh-group">{say('chart.rated', { n: marks.length })}</Label>
      <ol className="wwh-readings">
        {marks.map((m) => (
          <li key={m.round}>
            <p className="ww-small ww-quiet">{say('chart.pair', { date: dateWords(m.date, today), part: m.part, source: m.source === 'pass' ? say('chart.pass', { k: m.pass }) : say('chart.flight'), rounds: m.rounds })}</p>
            {m.pairs.map((p) => {
              const [low, high] = ENDS[p.line].map((id) => say(id))
              return <div key={p.line} className="wwh-reading" data-line={p.line}><span>{low}</span><Track a={p.before} b={p.after} label={say('rate.both.aria', { low, high, before: p.before, after: p.after })} /><span>{high}</span></div>
            })}
          </li>
        ))}
      </ol>
    </Card>
  )
}

// Starting the nine, going on with them, and flying them once more. Only the player starts a pass.
function Pass({ chart }) {
  const { state, add, fly, say } = useGame()
  if (!chart.may) return null
  const wait = passWait(state)
  const begin = () => { add('pass', { list: anyOfNine() }); fly() }
  const [word, go] = { start: ['offer.nine.go', begin], again: ['chart.more', begin], goOn: ['chart.goOn', fly] }[chart.may]
  return (
    <div className="wwh-go">
      {chart.may === 'start' && <p className="ww-body">{say('nine.card.1')}</p>}
      {chart.may === 'goOn' && <p className="ww-body">{say('nine.halfDone', { left: chart.pass.left })}</p>}
      {wait ? <p className="ww-body wwh-why">{say(wait)}</p> : <InkButton wide quiet={chart.may === 'again'} onClick={go}>{say(word)}</InkButton>}
      {chart.may === 'again' && <p className="ww-small ww-quiet">{say('chart.moreNote')}</p>}
    </div>
  )
}
// The order the first pass is flown in, for a guest (R34). Later passes follow from it.
function anyOfNine() { return Math.floor(Math.random() * 9) }
