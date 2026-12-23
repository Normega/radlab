import { useState } from 'react'
import Button from '../../../components/ui/Button'
import { CONTROL, DIZZY_DAY, END, FIT, PREFER, roundCard } from './copy'
import { deviceNow, toCopy } from './results'
import { mediansOf, rowsOf } from './rows'

const Rows = ({ list, className }) => (
  <dl className={className}>{list.map(([label, words]) => <div key={label}><dt>{label}</dt><dd>{words}</dd></div>)}</dl>
)

function RoundResult({ round }) {
  const { spec, size, control, endedBy } = round
  const note = [spec.kind === 'own' ? null : END.size[size], END.ended[endedBy]].filter(Boolean).join(' · ')
  return (
    <section className="wct-card" data-round>
      <h2>{roundCard(spec, size).name} · {CONTROL[control]}</h2>
      {note && <p className="wct-note">{note}</p>}
      <Rows list={rowsOf(round)} />
      <p className="wct-note">{END.medians}</p>
      <Rows list={mediansOf(round)} className="wct-parts" />
    </section>
  )
}

const fitWords = (n) => (n === 'skip' ? FIT.skip : FIT.labels[n - 1])
const preferWords = (id) => PREFER.options.find(([o]) => o === id)[1]

export default function EndScreen({ run, dizzy, onClear }) {
  const [copied, setCopied] = useState(null)           // null | 'yes' | 'byHand'
  const [device] = useState(() => deviceNow())
  const text = toCopy(run, device)
  const { answers } = run
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied('yes') } catch { setCopied('byHand') }
  }
  const answered = [
    ...['two', 'one'].filter((c) => answers[c]).map((c) => [END.fit(c), fitWords(answers[c])]),
    ...(answers.prefer ? [[END.prefer, preferWords(answers.prefer)]] : []),
  ]
  return (
    <>
      {dizzy && <p>{DIZZY_DAY.line}</p>}
      {run.ended && <p>{END.stopped}</p>}
      {run.rounds.length === 0 && <p>{END.none}</p>}
      <p>{END.privacy}</p>
      <div className="wct-actions">
        <Button onClick={copy}>{END.copy}</Button>
        <Button variant="secondary" onClick={onClear}>{END.clear}</Button>
      </div>
      <p role="status">{copied === 'yes' ? END.copied : copied ? END.byHand : ''}</p>
      {copied === 'byHand' && (
        <textarea className="wct-text" readOnly aria-label={END.text} value={text} onFocus={(e) => e.target.select()} />
      )}
      {run.rounds.some((r) => r.control === 'one') && <p className="wct-note">{END.bounds}</p>}
      {run.rounds.map((r, i) => <RoundResult key={i} round={r} />)}
      {answered.length > 0 && <section className="wct-card"><h2>{END.answers}</h2><Rows list={answered} /></section>}
    </>
  )
}
