import { useEffect, useMemo } from 'react'
import { recapView } from '../../career'
import { planFor } from '../../core'
import { cueFor, episodeOf, whereItFell } from '../../listen'
import { Card, InkButton, Label, Marks, RankBadge, RatingLine, Stamp } from '../../look'
import Backdrop from '../shell/Backdrop'
import { useArrive, useGame } from '../shell/useGame'
import { useHold } from '../shell/useHold'
import Aloft from './Aloft'
import { Exits, SixKites, SixMarks } from './parts'
import { stitchesOf } from './session'
import { earnLine, fellOf, placeOf, recapOf, sceneOf, teacherOf } from './model'

const ENDS = { calm: ['tense', 'relaxed'], energy: ['drowsy', 'alert'] }

// The round, seen whole: six kites in the air, what the round added, and one way on.
export default function Recap({ id, step, onDizzy }) {
  const { state, say, next, finish, picked, sound, saveProblem } = useGame()
  const title = useArrive()
  const hold = useHold(id)
  const view = recapView(state, id)
  const { spec } = step
  const whole = useMemo(() => (view?.kites ?? []).slice(-6), [view?.kites])
  const stamped = !!view && view.stamp !== null && spec.kind !== 'cell' && step.script !== 'F2' && view.earned
  const newRank = view?.newRank && (view.count ?? 0) >= 2 && step.script !== 'F2'
  useEffect(() => { if (stamped) sound.play('stamp') }, [stamped, sound])
  if (!view) return null
  const more = voicedParts(state, id, step, view)
  const { shape, lines, chips, small, answers } = recapOf(view, step, { ...more, saved: !saveProblem })
  const who = teacherOf(step)
  const heard = stamped && view.count === 1 && earnLine(step)
  const six = view.kites.slice(-6)
  const from = view.kites.length - six.length
  const plans = six.map((k, i) => (spec.kind === 'own' || spec.kind === 'rule' ? null : planFor(spec, k.size, from + i)))

  return (
    <Backdrop place={placeOf(step)} scene={sceneOf(state, step, 6)} className="wwr-page wwr-recap" data-state="recap">
      {whole.length > 0 && <Aloft key={id} kites={whole} place={placeOf(step)} label={say('play.sky.lean.aria')} />}
      <Exits onDizzy={onDizzy} />
      <div className="wwr-air">
        {stamped && <span className="wwr-stamp"><Stamp fresh sub={view.size && spec.kind !== 'own' ? say(`name.size.${view.size}`) : undefined}>{say(`name.row.${step.row}`)}</Stamp></span>}
      </div>
      <Card className="wwr-sheet" lift seed="recap">
        <div className="wwr-recap-head">
          <h1 className="ww-name" ref={title} tabIndex={-1}>{say('recap.title')}</h1>
          <SixMarks slots={view.slots} spec={spec} />
        </div>
        {spec.kind !== 'own' && <SixKites kites={six} spec={spec} plans={plans} stitches={six.map((k) => stitchesOf(spec, k))} />}
        {heard && <div className="wwr-says"><p className="ww-name">{say(heard, { row: step.row, seed: state.rounds.length })}</p><Label plum>{say(`name.who.${who}`)}</Label></div>}
        {answers && (
          <div className="wwr-answers">
            <p className="ww-body">{say('relay.answers', { k: answers.k, n: answers.n })}</p>
            <Marks marks={answers.each.map((a) => ({ right: 'hit', missed: 'miss', waiting: 'todo' })[a] ?? 'free')} />
          </div>
        )}
        {shape.length > 0 && <div className="wwr-says">{shape.map(([line, data]) => <p key={line} className="ww-body" data-line={line}>{say(line, data)}</p>)}<Label plum>{say('name.who.kitemaker')}</Label></div>}
        {lines.map(([line, data]) => <p key={line} className="ww-body">{say(line, data)}</p>)}
        {view.marks.flatMap((m) => m.pairs).map((p) => (
          <RatingLine key={p.line} readOnly low={say(`rate.${ENDS[p.line][0]}`)} high={say(`rate.${ENDS[p.line][1]}`)} marks={[{ at: p.before, kind: 'before' }, { at: p.after, kind: 'after' }]} />
        ))}
        {(chips.length > 0 || newRank) && (
          <p className="wwr-chips">
            {newRank && spec.kind !== 'own' && <RankBadge rank={view.newRank}>{say(`name.rank.${view.newRank}`)}</RankBadge>}
            {chips.map(([chip, data]) => <span key={chip} className="ww-count">{say(chip, data)}</span>)}
          </p>
        )}
        {small.map(([line, data]) => <p key={line} className="ww-small ww-quiet">{say(line, data)}</p>)}
        <div className="wwr-ways" {...hold}>
          <InkButton wide data-main onClick={next}>{say('recap.next')}</InkButton>
          {state.met && !picked && <InkButton wide quiet onClick={finish}>{say('recap.finish')}</InkButton>}
        </div>
      </Card>
    </Backdrop>
  )
}

// Levels 4 and 5: where the voice fell, the answers, the line in the log.
function voicedParts(state, id, step, view) {
  const { spec } = step
  if (!spec.passages) return {}
  const round = state.rounds.find((r) => r.id === id)
  if (spec.kind === 'through') {
    const fact = round.kiteFacts.findLast((f) => f.voice && f.kite.scored)
    if (!fact) return {}
    const kite = view.kites[fact.slot]
    const { voice } = fact
    const cue = cueFor(planFor(spec, kite.size, fact.slot), { ...spec.passages[fact.slot], tone: voice.tone }, { voice: voice.voice, seed: spec.seed, slot: fact.slot })
    return { fell: fellOf(whereItFell(cue, kite), voice.how) }
  }
  return spec.programme === 'serial' ? { logLine: view.completed ? episodeOf(spec.passages[0]).log ?? null : null } : {}
}
