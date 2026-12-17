import { useEffect, useRef, useState } from 'react'
import { createAwayTracker } from './awayTracker'
import { PASSAGES } from './readingPassages'
import { useScrollToTopOn } from '../../../lib/scrollToTop'

// The reading arm of PracticeTaskStep: a neutral passage, then three
// multiple-choice questions. As in Sandy's prototype, no answers and no score are
// ever shown (performance feedback could raise stress); the answers are saved as
// an attention check. Time away from the page is counted from the passage to the
// last question.
//
// Config `reading_min_seconds` (Study 4: 120; Norm and Sandy, 2026-12-17) keeps
// "I have finished reading" greyed out until the passage has been on screen that
// long. Only visible time counts, so switching tabs doesn't run it down.

export default function ReadingTask({ config, onDone }) {
  const key     = config?.passage ?? 'mail_sorting_centre'
  const passage = PASSAGES[key]

  const [stage, setStage]     = useState('intro')   // intro → passage → questions
  const [answers, setAnswers] = useState({})
  const awayRef  = useRef(null)
  const timesRef = useRef({})
  const [shownAt] = useState(() => performance.now())
  useScrollToTopOn(stage)

  const minMs = Math.max(0, Number(config?.reading_min_seconds) || 0) * 1000
  const [mayFinish, setMayFinish] = useState(minMs === 0)

  useEffect(() => () => awayRef.current?.stop(), [])

  useEffect(() => {
    if (stage !== 'passage' || mayFinish) return
    const timer = setInterval(() => {
      const onPage = performance.now() - timesRef.current.readStart - awayRef.current.read().hidden_ms
      if (onPage >= minMs) setMayFinish(true)
    }, 250)
    return () => clearInterval(timer)
  }, [stage, mayFinish, minMs])

  if (!passage) return <div className="pt-note">Unknown reading passage “{key}”.</div>

  function begin() {
    awayRef.current = createAwayTracker()
    timesRef.current.readStart = performance.now()
    timesRef.current.startedAt = new Date().toISOString()
    setStage('passage')
  }

  function finishedReading() {
    const now = performance.now()
    timesRef.current.readMs = Math.round(now - timesRef.current.readStart)
    timesRef.current.qStart = now
    setStage('questions')
  }

  function submit() {
    const away = awayRef.current.stop()
    const list = passage.questions.map((q, i) => ({
      question:    i + 1,
      answer:      answers[i],
      answer_text: q.o[answers[i]],
      correct:     answers[i] === q.correct,
    }))
    onDone({
      passage:         key,
      // the wait before Start, for screening long gaps (nothing waits after the last answer)
      started_at:           timesRef.current.startedAt,
      wait_before_start_ms: Math.round(timesRef.current.readStart - shownAt),
      finished_at:          new Date().toISOString(),
      min_read_ms:     minMs,
      read_ms:         timesRef.current.readMs,
      questions_ms:    Math.round(performance.now() - timesRef.current.qStart),
      hidden_ms:       away.hidden_ms,
      left_page_count: away.left_page_count,
      answers:         list,
      total_correct:   list.filter(a => a.correct).length,
    })
  }

  if (stage === 'intro') {
    return (
      <div className="pt-card">
        <h2>Next: a short reading task</h2>
        <p>It takes about {passage.minutes} minutes. You will read a short passage, then answer three questions about it. Please stay on this page during the task, and do not switch tabs. Press Start to begin the task.</p>
        <div className="pt-actions"><button type="button" className="pt-btn" onClick={begin}>Start</button></div>
      </div>
    )
  }

  if (stage === 'passage') {
    return (
      <div className="pt-card pt-passage">
        <h2>{passage.title}</h2>
        {passage.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
        <div className="pt-actions">
          <button type="button" className="pt-btn" disabled={!mayFinish} onClick={finishedReading}>I have finished reading</button>
          {!mayFinish && <span className="pt-muted">You can press this after {minMs < 60000 ? `${minMs / 1000} seconds` : minMs === 60000 ? '1 minute' : `${Math.round(minMs / 6000) / 10} minutes`}. Please read the whole passage.</span>}
        </div>
      </div>
    )
  }

  const complete = passage.questions.every((_, i) => answers[i] !== undefined)
  return (
    <div className="pt-card">
      <h3>Three questions about the passage</h3>
      {passage.questions.map((q, i) => (
        <div key={i} role="radiogroup" aria-labelledby={`pt-q${i}`}>
          <div className="pt-q" id={`pt-q${i}`}>{i + 1}. {q.q}</div>
          {q.o.map((o, j) => (
            <button
              key={j}
              type="button"
              role="radio"
              aria-checked={answers[i] === j}
              className="pt-opt"
              onClick={() => setAnswers(a => ({ ...a, [i]: j }))}
            >
              {o}
            </button>
          ))}
        </div>
      ))}
      <div className="pt-actions">
        <button type="button" className="pt-btn" disabled={!complete} onClick={submit}>Continue</button>
      </div>
    </div>
  )
}
