import { Card, InkButton, Mark, RankBadge } from '../../look'
import { profileView, cellOf } from '../../career'
import { useGame } from '../shell/useGame'
import Wall from './parts/Wall'
import Strip from './parts/Strip'
import RowKite from './parts/RowKite'
import { Fold, Ways, useHeading } from './parts/Place'
import { levelWhy, paceName, rankShown } from './parts/model'

const MARK = { notFlown: 'todo', flown: 'miss', earned: 'hit', aside: 'free' }
const WORD = { notFlown: 'chart.notFlown', flown: 'chart.flown', earned: 'chart.earned', aside: 'chart.aside' }

// Everything flown, on sheets laid out on the workbench: every kite with its number, noughts
// too, so a gap is easy to see.
export default function Profile() {
  const { state, go, say } = useGame()
  const p = profileView(state)
  const title = useHeading('profile')
  const daily = p.daily.filter((r) => r.count > 0 || state.daily.open)
  return (
    <Wall kind="bench" data-screen="profile">
      <Ways back={state.met ? undefined : () => go('play')}><InkButton onClick={() => go('settings')}>{say('set.title')}</InkButton></Ways>
      <div className="wwh-two is-open is-even">
        <div className="wwh-first is-shown">
          <Card pin className="wwh-sheet" seed="you">
            <h1 className="ww-title" ref={title} tabIndex={-1}>{say('profile.title')}</h1>
            <Strip />
            <Total id="name.row.own" n={p.explore} rankWord={(rank) => say('recap.exploreRank', { rank })} />
            <Total id="name.place.home" n={p.hill} rankWord={(rank) => say(`name.rank.${rank}`)} />
            <p className="ww-small ww-quiet wwh-group">{say('profile.ranks')}</p>
          </Card>
          {!p.account && (
            <Card tilt="l" className="wwh-sheet wwh-warn" seed="guest" edge="torn">
              <p className="ww-body">{say('profile.guest')}</p>
              <p className="ww-body wwh-under">{say('profile.guestWarn')}</p>
              <div className="wwh-row wwh-play"><InkButton onClick={() => go('keep')}>{say('profile.keep')}</InkButton></div>
            </Card>
          )}
        </div>
        <Card pin className="wwh-sheet wwh-second" seed="every">
          <h2 className="ww-say">{say('profile.achievements')}</h2>
          {p.levels.filter((l) => l.open).map((l) => <Table key={l.id} name={say(`name.level.${l.id}`)} rows={l.rows} />)}
          {daily.length > 0 && <Table name={say('home.board')} rows={daily} />}
          {p.nine.length > 0 && (
            <section className="wwh-group">
              <h3 className="ww-name">{say('name.level.nine')}</h3>
              <ul className="wwh-nine">{p.nine.map((c) => <li key={c.cell}><Mark kind={MARK[c.state]} /><span>{say('nine.cell', { ...cellOf(c.cell), pace: paceName(state, cellOf(c.cell).pace) })}</span><span className="ww-quiet">{say(WORD[c.state])}</span></li>)}</ul>
              <p className="ww-small ww-quiet wwh-under">{say('profile.nineRow')}</p>
            </section>
          )}
          {p.levels.some((l) => !l.open) && (
            <div className="wwh-folds">
              {p.levels.filter((l) => !l.open).map((l) => <Fold key={l.id} name={say(`name.level.${l.id}`)} now={say('level.locked')}><p className="ww-small ww-quiet">{say(...levelWhy(l.id))}</p><Table name={say(`name.level.${l.id}`)} rows={l.rows} hideName /></Fold>)}
            </div>
          )}
        </Card>
      </div>
    </Wall>
  )
}

function Total({ id, n, rankWord }) {
  const { say } = useGame()
  const { rank } = rankShown(n.count)
  return (
    <div className="wwh-total">
      <span className="ww-name">{say(id)}</span>
      <span className="ww-count">{say('profile.row', { count: n.count })}</span>
      {rank && <RankBadge rank={rank}>{rankWord(rank)}</RankBadge>}
    </div>
  )
}

function Table({ name, rows, hideName = false }) {
  const { say } = useGame()
  return (
    <table className="wwh-every">
      <caption className={hideName ? 'ww-sr' : 'ww-name'}>{name}</caption>
      <thead className="ww-sr"><tr><th scope="col">{say('profile.col.kite')}</th><th scope="col">{say('profile.col.rounds')}, {say('profile.col.rank')}</th></tr></thead>
      <tbody>
        {rows.map((r) => {
          const { rank } = rankShown(r.count)
          return (
            <tr key={r.key}>
              <th scope="row"><span className="wwh-named"><RowKite row={r.row} earned={r.earned} size={32} />{say(`name.row.${r.row}`)}</span></th>
              <td><span className={`ww-count ${r.count ? '' : 'is-none'}`}>{say('profile.row', { count: r.count })}</span>{rank && <RankBadge rank={rank}>{say(`name.rank.${rank}`)}</RankBadge>}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
