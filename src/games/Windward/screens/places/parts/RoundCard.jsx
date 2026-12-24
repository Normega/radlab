import { Card, KiteStill, Label, RankBadge } from '../../../look'
import { roundFor } from '../../../career'
import { useGame } from '../../shell/useGame'
import Earned from './Earned'
import RowKite from './RowKite'
import SizeChoice from './SizeChoice'
import { DialChoice, WordsChoice } from './RelayChoices'
import { Choice, Fold, Numbers, useHeading } from './Place'
import { cardFor } from './card'
import { colourOf, wordsNow } from './model'
import './places.css'

// The one card in the game: a round before it is flown, whoever opened it. On the list it
// is a slip beside the rows; in a round it is the first thing shown.
//   step          any round step, or lastKite
//   onStep(step)  the player changed the last flight's plan, or level 5's programme. The size,
//                 the words and the dial are facts, and are written here.
//   foot          everything pressable at the bottom, from the caller. When the card is the whole
//                 screen it stays in sight, whatever the card's length
//   focus         the heading takes focus when this changes; null leaves focus alone
//   heading       'h1' when the card is the whole screen
export default function RoundCard({ step, onStep, foot, focus = step.key ?? step.type, heading: H = 'h1', className = '' }) {
  const { state, say, settings } = useGame()
  const card = cardFor(state, step)
  const title = useHeading(focus)
  const { record } = card
  const listening = step.level === 4 || step.level === 5
  const size = card.sizes.find((s) => s.yours)

  return (
    <Card pin lift className={`wwh-sheet wwh-slip ${className}`} seed={`card${step.key ?? step.type}`} as="section" aria-labelledby="wwh-card" data-card={step.key ?? step.type}>
      <div className="wwh-slip-head">
        <span className="wwh-slip-kite">
          {card.shape ? <KiteStill size={96} {...(record || step.spec.kind === 'own' ? { parts: card.shape, colour: colourOf(step.row ?? 'own') } : { plan: card.shape })} />
            : <RowKite row={step.row} earned={!!record} size={96} />}
        </span>
        <div>
          <H className="ww-say" id="wwh-card" ref={title} tabIndex={-1}>{say(...card.title)}</H>
          {card.chip && <Label className="wwh-under">{say(...card.chip)}</Label>}
          {card.numbers && <Numbers>{say(...card.numbers)}</Numbers>}
        </div>
      </div>
      {card.speech.length > 0 && (
        <div className="wwh-said"><Label plum>{say('name.who.kitemaker')}</Label>{card.speech.map(([id, data]) => <p key={id} className="ww-name wwh-skill">{say(id, data)}</p>)}</div>
      )}
      {card.skill && <p className="ww-name wwh-skill">{say(...card.skill)}</p>}
      {card.lines.length > 0 && <div className="wwh-lines">{card.lines.map(([id, data]) => <p key={id} className="ww-body">{say(id, data)}</p>)}</div>}
      {record && (
        <div className="wwh-had">
          <Earned date={record.earnedDate} size={record.size} />
          {record.shown === 'count' && <span className="wwh-had-count"><RankBadge rank={record.rank}>{say(`name.rank.${record.rank}`)}</RankBadge><span className="ww-count">{say('list.count', { count: record.count })}</span></span>}
          {record.nextRank && <span className="ww-body">{say('card.nextRank', { more: record.nextRank.more.toLocaleString('en-CA'), rank: record.nextRank.id })}</span>}
        </div>
      )}
      {step.choose && (
        <Choice legend={say('row.lastFlight.choose')} name="wwh-plan" value={step.spec.row} onChange={(row) => onStep({ ...step, ...roundFor(state, step.key, { row }) })}
          options={step.choose.map((r) => ({ value: r, label: say(`name.row.${r}`) }))} />
      )}
      {step.programmes && (
        <Choice legend={say(`relay.programme.${step.spec.programme}Note`)} name="wwh-programme" value={step.spec.programme} onChange={(programme) => onStep({ ...step, ...roundFor(state, step.key, { programme }) })}
          options={step.programmes.map((p) => ({ value: p, label: say(`relay.programme.${p}`) }))} />
      )}
      {(size || listening || (card.fold.length > 0 && !card.why)) && (
        <div className="wwh-folds">
          {size && <Fold name={say('size.label')} now={say('size.option', size)}><SizeChoice sizes={card.sizes} cut={card.cut} /></Fold>}
          {listening && <Fold name={say('relay.words.label')} now={say(`relay.words.${wordsNow(settings)}`)}><WordsChoice /></Fold>}
          {card.fold.length > 0 && !card.why && <Fold name={say('card.inNumbers')} now={card.newcomer ? null : say('card.rule')}><div className="wwh-lines">{card.fold.map(([id, data]) => <p key={id} className="ww-body">{say(id, data)}</p>)}</div></Fold>}
          {listening && step.spec.programme === 'frames' && <Fold name={say('relay.dial.label')} now={say(`relay.dial.${settings.dial}`)}><DialChoice /></Fold>}
        </div>
      )}
      {!card.why && (card.uses || card.small.length > 0) && (
        <div className="wwh-smalls">{[card.uses, ...card.small].filter(Boolean).map(([id, data]) => <p key={id} className="ww-body">{say(id, data)}</p>)}</div>
      )}
      {foot && <div className={`wwh-go ${H === 'h1' ? 'is-near' : ''}`}>{foot}</div>}
    </Card>
  )
}
