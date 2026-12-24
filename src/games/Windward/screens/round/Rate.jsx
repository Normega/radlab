import { useState } from 'react'
import { Card, InkButton, RatingLine } from '../../look'
import { useArrive, useGame } from '../shell/useGame'
import { useHold } from '../shell/useHold'

const ENDS = { calm: ['tense', 'relaxed'], energy: ['drowsy', 'alert'] }

// One 0 to 100 line, with no mark on it until the player makes one. value: undefined, a
// number, or null for "prefer not to answer".
export function Line({ line, value, onChange, optional = false }) {
  const { say } = useGame()
  const [low, high] = ENDS[line].map((w) => say(`rate.${w}`))
  return (
    <div className="wwr-rate" data-line={line}>
      <RatingLine label={<span className={optional ? undefined : 'ww-sr'}>{say('rate.ask')}</span>} low={low} high={high} value={value ?? null} onChange={onChange} unmarked={say('rate.line.aria', { low, high })} />
      {!optional && <InkButton quiet aria-pressed={value === null} data-decline={line} onClick={() => onChange(value === null ? undefined : null)}>{say('rate.skip')}</InkButton>}
    </div>
  )
}

// The lines asked before or after a round. Nothing is said about the answers.
export default function Rate({ lines, onDone }) {
  const { say } = useGame()
  const title = useArrive()
  const [given, setGiven] = useState({})
  const hold = useHold('rate')
  const ready = lines.every((l) => given[l] !== undefined)
  return (
    <Card className="wwr-sheet" lift {...hold}>
      <h1 className="ww-name" ref={title} tabIndex={-1}>{say('rate.ask')}</h1>
      <p className="ww-small ww-quiet">{say('rate.how')}</p>
      {lines.map((l) => <Line key={l} line={l} value={given[l]} onChange={(v) => setGiven((g) => ({ ...g, [l]: v }))} />)}
      <div className="wwg-stack"><InkButton wide data-main disabled={!ready} onClick={() => onDone(given)}>{say('app.next')}</InkButton></div>
    </Card>
  )
}
