import { useState } from 'react'
import Button from '../../../components/ui/Button'
import { INPUT_RULES, PARTS } from '../core'
import { CONTROL, END, FIT, PREFER, roundCard, secs } from './copy'
import { deviceNow, summarize, toCopy } from './results'

const row = (label, value) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>

function RoundResult({ round }) {
  const r = summarize(round)
  const ended = END.ended[r.endedBy]
  return (
    <section className="wct-card">
      <h2>{roundCard(r.spec, r.size).name} · {CONTROL[r.control]}</h2>
      <p className="wct-note">{[r.spec.kind === 'own' ? null : END.size[r.size], ended].filter(Boolean).join(' · ')}</p>
      <dl>
        {r.own && [
          row(END.whole, `${secs(r.own.medianWhole)} s`),
          row(END.under4, END.outOf(r.own.underFloor, r.own.kites)),
          row(END.under3, END.outOf(r.own.underOwnMin, r.own.kites)),
        ]}
        {r.succeeded !== null && row(END.succeeded, END.outOf(r.succeeded, r.kites))}
        {r.shortStillOnly > 0 && row(END.shortStill, r.shortStillOnly)}
        {r.unscored > 0 && row(END.unscored, r.unscored)}
        {INPUT_RULES.map((rule) => row(`${END.lost}: ${END.rule[rule]}`, r.pausesLost[rule] ?? END.unknown))}
        {row(END.split, r.split)}
        {r.unsure > 0 && row(END.unsure, r.unsure)}
        {r.noBegin > 0 && row(END.noBegin, r.noBegin)}
        {r.cancelled > 0 && row(END.cancelled, r.cancelled)}
      </dl>
      <p className="wct-note">{END.medians}</p>
      <dl className="wct-parts">{PARTS.map((p) => row(END.parts[p], secs(r.medians[p])))}</dl>
    </section>
  )
}

const fitWords = (n) => (n === 'skip' ? FIT.skip : FIT.labels[n - 1])
const preferWords = (id) => PREFER.options.find(([o]) => o === id)[1]

export default function EndScreen({ run, early, onClear }) {
  const [copied, setCopied] = useState(null)           // null | 'yes' | 'byHand'
  const [device] = useState(() => deviceNow())
  const text = toCopy(run, device)
  const { answers } = run
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied('yes') } catch { setCopied('byHand') }
  }
  return (
    <>
      {early && <p>{END.stopped}</p>}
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
      {run.rounds.map((r, i) => <RoundResult key={i} round={r} />)}
      {Object.keys(answers).length > 0 && (
        <section className="wct-card">
          <h2>{END.answers}</h2>
          <dl>
            {['two', 'one'].filter((c) => answers[c]).map((c) => row(END.fit(c), fitWords(answers[c])))}
            {answers.prefer && row(END.prefer, preferWords(answers.prefer))}
          </dl>
        </section>
      )}
    </>
  )
}
