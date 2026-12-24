import { useEffect, useRef, useState } from 'react'
import { Card, KiteStill, Paper, RankBadge } from '../../look'
import { homeView } from '../../career'
import { useGame } from '../shell/useGame'
import Strip from './parts/Strip'
import { Baked, drawSky } from './parts/Land'
import { Ways, useHeading } from './parts/Place'
import { colourOf, dateWords, hillKites, rankShown, strings, todayOf } from './parts/model'

const STRINGS = 12                                     // strung at first, and each time the end comes near

// The line of kites: every round the hill counts, strung up by the day it was flown.
export default function Line() {
  const { state, say, sound } = useGame()
  useEffect(() => { sound.bed('home') }, [sound])
  const { count } = homeView(state).hill
  const all = strings(hillKites(state))
  const [shown, setShown] = useState(STRINGS)
  const { rank, next } = rankShown(count)
  const title = useHeading('line')
  const end = useRef(null)
  useEffect(() => {
    if (shown >= all.length) return undefined
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) setShown((n) => n + STRINGS) }, { rootMargin: '800px' })
    watch.observe(end.current)
    return () => watch.disconnect()
  }, [shown, all.length])

  return (
    <Paper as="main" hour="morning" className="wwh-page wwh-skypage" data-screen="line">
      <Baked draw={drawSky('morning')} className="wwh-back wwh-back--still" />
      <div className="wwh-in">
        <Ways />
        <Card pin className="wwh-sheet wwh-plaque" seed="line">
          <h1 className="ww-title" ref={title} tabIndex={-1}>{say('home.line')}</h1>
          <div className="wwh-row wwh-had-count">
            {rank && <RankBadge rank={rank}>{say(`name.rank.${rank}`)}</RankBadge>}
            <span className="ww-count">{say('home.hill', { count })}</span>
          </div>
          {next && <p className="ww-body wwh-under">{say('card.nextRank', { more: next.more.toLocaleString('en-CA'), rank: next.id })}</p>}
          <Strip />
        </Card>
        {all.length === 0 && <div className="wwh-string is-bare"><String /></div>}
        <ol className="wwh-strings">
          {all.slice(0, shown).map((s) => (
            <li key={s.date} className="wwh-string">
              <String />
              <span className="wwh-date ww-count">{dateWords(s.date, todayOf(state))}</span>
              <ul>
                {s.kites.map((k) => (
                  <li key={k.id}><KiteStill parts={k.parts} colour={colourOf(k.row)} unit={7} tail core label={say(`name.row.${k.row}`)} /></li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <div ref={end} aria-hidden="true" />
      </div>
    </Paper>
  )
}
const String = () => <svg className="wwh-cord" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path d="M0 1 Q50 11 100 2" fill="none" stroke="#262a3d" strokeWidth="1.5" vectorEffect="non-scaling-stroke" /></svg>
