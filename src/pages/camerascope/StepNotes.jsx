import { useState } from 'react'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Checkbox from '../../components/ui/Checkbox'
import Field from '../../components/ui/Field'
import { stepById } from '../../games/shared/breath/cameraScopeSession.js'

// What happened in each step, asked before the result is shown so the result
// cannot colour the answer. Flagged steps stay in the file and in the score;
// nothing is dropped.
const FLAGS = [
  ['lost', 'Lost the line, or breathed differently', ['paced']],
  ['followed', 'Followed the line anyway', ['sham']],
  ['released', 'Let go of a hold early', ['hold']],
  ['moved', 'Moved', null],
  ['spoke', 'Talked, coughed, sighed or swallowed', null],
  ['room', 'Something in the room changed (light, a person, the camera)', null],
]

export default function StepNotes({ blocks, onDone }) {
  const [steps, setSteps] = useState({}), [overall, setOverall] = useState('')
  const of = (id) => steps[id] ?? { flags: [], note: '' }
  const set = (id, patch) => setSteps(s => ({ ...s, [id]: { ...(s[id] ?? { flags: [], note: '' }), ...patch } }))
  return (
    <>
      <Card as="section" title="Before you see the result">
        <p style={S.p}>Mark anything that could have affected the signal. Leave a step blank if nothing happened.</p>
      </Card>
      {blocks.map(b => {
        const v = of(b.id)
        return (
          <Card as="section" key={b.id} title={stepById(b.id)?.title ?? b.id}>
            <div style={S.col}>
              <div>
                {FLAGS.filter(f => (b.kind === 'empty' ? f[0] === 'room' : !f[2] || f[2].includes(b.kind))).map(([id, words]) => (
                  <Checkbox key={id} checked={v.flags.includes(id)}
                    onChange={e => set(b.id, { flags: e.target.checked ? [...v.flags, id] : v.flags.filter(x => x !== id) })}>{words}</Checkbox>
                ))}
              </div>
              <Field label="What happened, and about when (optional)" value={v.note} onChange={e => set(b.id, { note: e.target.value })} />
            </div>
          </Card>
        )
      })}
      <Card as="section">
        <div style={S.col}>
          <Field as="textarea" rows={3} label="Anything else about this session (optional)" value={overall} onChange={e => setOverall(e.target.value)} />
          <div><Button onClick={() => onDone({ before_result: true, steps, overall: overall.trim() || null })}>Show the result</Button></div>
        </div>
      </Card>
    </>
  )
}

const S = {
  col: { display: 'flex', flexDirection: 'column', gap: 16 },
  p: { fontSize: 16, lineHeight: 1.5, color: 'var(--tx)', margin: 0 },
}
