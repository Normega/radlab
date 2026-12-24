import { useState } from 'react'
import { Card, InkButton, ListRow, RankBadge, Rows } from '../../look'
import { levelOf, roundFor } from '../../career'
import { useGame } from '../shell/useGame'
import Wall from './parts/Wall'
import Earned from './parts/Earned'
import RowKite from './parts/RowKite'
import RoundCard from './parts/RoundCard'
import { cardFor } from './parts/card'
import { Two, Ways, useSheet } from './parts/Place'
import { knotLine, levelFor, listOf, rowFor, slowSeconds, suggested, whyNot } from './parts/model'

const WALL = { shed: 'shed', fence: 'shed', hut: 'hut', ridge: 'hut', relay: 'relay' }

// The kites of one level, on a sheet pinned to the wall, and the card of the one picked.
export default function List() {
  const { state, args, go, add, say } = useGame()
  const level = levelFor(state, args.level)
  const list = listOf(state, level)
  const asked = rowFor(list, args.row)
  const shown = asked ?? suggested(list)
  const { place } = levelOf(level)
  const title = useSheet(level, asked?.key ?? null, (key) => `[data-row="${key}"]`)
  const knots = knotLine(level)
  const row = (r) => <Row key={r.key} r={r} here={shown.key === r.key} onPress={() => go('list', { level, row: r.row }, { replace: !!asked })} />

  return (
    <Wall kind={WALL[place]} data-screen="list">
      <Ways shut={asked && (() => go('list', { level }, { replace: true }))} shutWord="card.back">
        <InkButton onClick={() => go('levels')}>{say('list.levels')}</InkButton>
      </Ways>
      <Two open={!!asked}
        first={(
          <Card pin className="wwh-sheet" seed={`list${level}`}>
            <h1 className="ww-title" ref={title} tabIndex={-1}>{say(`name.level.${level}`)}</h1>
            <p className="ww-body ww-quiet wwh-under">{say(`name.place.${place}`)} · {say(`level.new.${level}`)}</p>
            {list.opens !== null && (
              <InkButton wide onClick={() => { add('open', { level: list.opens }); go('list', { level: list.opens }) }}>{say('offer.ready')}</InkButton>
            )}
            {list.allEarned ? <p className="ww-body wwh-group">{say('list.allEarned')}</p>
              : knots && <p className="ww-body wwh-group">{say(...knots)}</p>}
            <Rows aria-label={knots ? say(...knots) : say(`name.level.${level}`)}>{list.core.map(row)}</Rows>
            <hr className="ww-rule ww-rule--solid" />
            {!list.allEarned && <p className="ww-body wwh-group">{say('list.optional')}</p>}
            <Rows aria-label={say('list.optional')}>{list.more.map(row)}</Rows>
          </Card>
        )}
        second={<Slip key={shown.key} row={shown} asked={!!asked} />} />
    </Wall>
  )
}

function Row({ r, here, onPress }) {
  const { state, say } = useGame()
  return (
    <ListRow core={r.core} locked={r.state === 'locked'}
      kite={<RowKite row={r.row} earned={r.state === 'earned'} />}
      name={say(`name.row.${r.row}`)}
      line={r.state === 'locked' ? say(...whyNot(state, r.blocked === 'level' ? 'level' : 'row', r.key)) : say(`row.${r.row}.skill`, { seconds: slowSeconds(state.size) })}
      side={<Side r={r} />}
      onPress={r.state === 'locked' ? undefined : onPress} aria-current={here || undefined} data-row={r.key} />
  )
}

// What a row has to show (R69): nothing yet; a stamp with its date; or a count and a rank.
export function Side({ r }) {
  const { say } = useGame()
  const next = r.next && <span className="wwh-next">{say('list.next')}</span>
  if (r.state === 'locked') return <span className="ww-small ww-quiet">{say('list.lockedRow')}</span>
  if (r.shown === 'notYet') return next || <span className="ww-small ww-quiet">{say('list.notYet')}</span>
  const stamp = <Earned date={r.earnedDate} size={r.size} />
  if (r.shown === 'stamp') return <>{stamp}{next}</>
  return <><RankBadge rank={r.rank}>{say(`name.rank.${r.rank}`)}</RankBadge><span className="ww-count">{say('list.count', { count: r.count })}</span>{next}</>
}

// The card of the row picked. The step is worked out afresh each time, so a new size, dial or
// voice is in it, with what was chosen on the card kept.
function Slip({ row, asked }) {
  const { state, start, say } = useGame()
  const [chosen, setChosen] = useState({})
  const step = roundFor(state, row.key, chosen)
  const { why } = cardFor(state, step)
  return (
    <RoundCard step={step} focus={asked ? row.key : null} heading="h2"
      onStep={({ spec }) => setChosen({ row: spec.row, programme: spec.programme })}
      foot={why ? <p className="ww-body wwh-why">{say(...why)}</p> : <InkButton wide data-main onClick={() => start(step, { carded: true })}>{say('card.fly')}</InkButton>} />
  )
}
