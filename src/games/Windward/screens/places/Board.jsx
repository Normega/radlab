import { Card, InkButton, RankBadge, tokens, kiteShape } from '../../look'
import { homeView, roundFor } from '../../career'
import { useGame } from '../shell/useGame'
import Wall from './parts/Wall'
import { Ways, useHeading } from './parts/Place'
import { rankShown, shapeOf, whyNot } from './parts/model'

// The slate on the weather hut: six kites chalked up for today, or one to fly by heart.
export default function Board() {
  const { state, start, say } = useGame()
  const { board } = homeView(state)
  const title = useHeading('board')
  const heart = board.kind === 'heartDay'
  const seed = state.day.number
  const why = board.open ? whyNot(state, board.blocked) : ['blocked.dailyClosed', {}]
  const flown = board.begun
  const { rank } = rankShown(board.count ?? 0)
  return (
    <Wall kind="hut" data-screen="board">
      <Ways />
      <section className="wwh-slate" aria-labelledby="wwh-board">
        <h1 className="ww-title" id="wwh-board" ref={title} tabIndex={-1}>{say(heart ? 'wind.heart.title' : 'wind.title')}</h1>
        {board.open && (
          <>
            <ol className={`wwh-chalks ${heart ? 'is-one' : ''}`}>
              {board.plans.map((row, i) => (
                <li key={i}><Chalk row={row} size={heart ? 168 : 92} /><span>{say(`name.row.${row}`)}</span></li>
              ))}
            </ol>
          </>
        )}
      </section>
      <Card pin tilt="r" className="wwh-sheet wwh-note" seed="board">
        <p className="ww-label ww-label--plum">{say('name.who.forecaster')}</p>
        <p className="ww-name wwh-quote">{board.open ? say('wind.fc', { seed }) : say('nine.open.1')}</p>
        {board.open && <p className="ww-body">{heart ? say('wind.heart.card', { row: board.plans[0] }) : say('wind.card')}</p>}
        {board.count > 0 && (
          <p className="wwh-row wwh-had-count">
            {rank && <RankBadge rank={rank}>{say(`name.rank.${rank}`)}</RankBadge>}
            <span className="ww-count">{say('list.count', { count: board.count })}</span>
          </p>
        )}
        <div className="wwh-go">
          {flown ? <p className="ww-body wwh-why">{say('wind.flown')}</p>
            : why ? <p className="ww-body wwh-why">{say(...why)}</p>
              : <><p className="ww-body">{say('wind.once')}</p><InkButton wide data-main onClick={() => start(roundFor(state, board.key))}>{say('card.fly')}</InkButton></>}
        </div>
      </Card>
    </Wall>
  )
}

const PAD = 7
// A plan in chalk: two passes of a dry line, so it is plainly drawn by hand.
function Chalk({ row, size }) {
  const parts = shapeOf(row)
  const frame = kiteShape.frameFor(parts, size, size, PAD)
  const tips = kiteShape.ORDER.map((p) => kiteShape.tip(p, parts[p], frame))
  const pts = (off) => tips.map(([x, y], i) => `${(x + off * Math.sin(i * 2.3 + 1)).toFixed(1)},${(y + off * Math.cos(i * 1.7)).toFixed(1)}`).join(' ')
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <g fill="none" stroke={tokens.cream} strokeLinejoin="round" strokeLinecap="round">
        <polygon points={pts(0)} strokeWidth="2.4" opacity="0.9" strokeDasharray="17 0.8 6 0.6" fill="rgba(246, 239, 224, 0.1)" />
        <polygon points={pts(1.3)} strokeWidth="1.2" opacity="0.5" strokeDasharray="4 2.2 11 1.4" />
        {tips.map(([x, y], i) => <line key={i} x1={frame.cx} y1={frame.cy} x2={x} y2={y} strokeWidth="1.3" opacity="0.6" strokeDasharray="7 1.2" />)}
      </g>
    </svg>
  )
}
