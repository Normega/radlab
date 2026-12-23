import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase as globalSupabase } from '../../lib/supabase'
import { dbWrite } from '../../lib/dbWrite'
import { useSubmitLock } from '../../lib/useSubmitLock'
import StudyVideoPlayer from '../video/StudyVideoPlayer'
import NoDefaultSlider from './NoDefaultSlider'
import BreathPracticeBlock from './BreathPracticeBlock'
import GuidedTextBlock from './GuidedTextBlock'
import ShowBackBlock from './ShowBackBlock'
import { useScrollToTopOn } from '../../lib/scrollToTop'

// ── Constants ─────────────────────────────────────────────────────────────────

const CONDITION_LABELS = {
  non_reactivity:  'Non-Reactivity Practice',
  reappraisal:     'Reappraisal Practice',
  self_compassion: 'Self-Compassion Practice',
}

const SESSION_STEPS = [
  { label: 'Welcome',  state: 'done'     },
  { label: 'Check-in', state: 'done'     },
  { label: 'Practice', state: 'active'   },
  { label: 'Check-in', state: 'upcoming' },
  { label: 'Farewell', state: 'upcoming' },
]

// Types always enabled (no gating needed). 'slider' is deliberately NOT here:
// it is gated on having been moved (see the 'slider' case in the gate effect),
// because an untouched handle is a non-response, not a choice of whatever value
// it happens to rest on. This set short-circuits ahead of the switch, so
// listing a type here silently makes its case below dead code.
const ALWAYS_ENABLED = new Set(['lead_in', 'lead_out', 'text', 'closing', 'show_back'])

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildScreens(module) {
  return [
    { type: 'lead_in',  owl: module.lead_in.owl,  text: module.lead_in.text  },
    ...module.steps.map((s, i) => ({ ...s, _stepIndex: i })),
    { type: 'lead_out', owl: module.lead_out.owl, text: module.lead_out.text, invite: module.lead_out.invite },
  ]
}

// ── Conditional steps (show_if) ───────────────────────────────────────────────
//
// A step may declare `show_if: { key, equals | not_equals | min }`, naming an
// EARLIER step's `key`. Unmet condition → the screen is never rendered, never
// gated on, and saves no `intervention_responses` row: a skipped follow-up is
// absent from the data rather than present-and-blank, so "did not qualify" and
// "left it empty" stay distinguishable at analysis.
//
// Before this existed, the Graduation Day follow-ups carried a `_note` field
// saying they were conditional on the likelihood item. `_note` is inert prose —
// nothing read it — so every participant answered "When will you practice?"
// including those who had just said they never would (found 2026-08-12).
function evalShowIf(cond, answer) {
  if (!cond) return true
  if (cond.equals     !== undefined) return answer === cond.equals
  if (cond.not_equals !== undefined) return answer !== cond.not_equals
  if (cond.min        !== undefined) return answer != null && Number(answer) >= cond.min
  return true
}

function initialNextEnabled(screen, demoMode) {
  if (ALWAYS_ENABLED.has(screen.type)) return true
  if (screen.type === 'video') return demoMode
  return false  // all gated types start disabled; handlers enable them
}

// ── InterventionPage ──────────────────────────────────────────────────────────

export default function InterventionPage({
  module,
  participantId,
  dayDataId,
  scheduleId,
  studyDay,
  onComplete,
  demoMode = false,
  supabaseClient = null,
}) {
  // In a participant session the caller passes the participant-authenticated
  // client; the global client (anon on a link, lab in admin demo) is the
  // fallback. Shadows the old module-level import so every write below uses it.
  const supabase = supabaseClient ?? globalSupabase

  const screens = buildScreens(module)

  // Session context: multi_response → thought_rating / thought_choice
  const sessionCtxRef = useRef({})

  // Core navigation state
  const [screenIndex, setScreenIndex] = useState(0)
  // Each screen starts at the top of the page (see scrollToTop.js).
  useScrollToTopOn(screenIndex)
  const [nextEnabled, setNextEnabled] = useState(() => initialNextEnabled(screens[0], demoMode))
  const [saveError,   setSaveError]   = useState(null)
  // Ref lock keyed by screen (CLAUDE.md rule 2): a `saving` state flag let two
  // taps in one tick both insert. Rekeying on the next screen releases it.
  const { submit, busy: saving } = useSubmitLock(screenIndex)
  // Screens whose block already saved. If the day's completion stamp fails
  // after the last block saved, the retry must not insert that block again.
  const savedScreensRef = useRef(new Set())

  // ── Per-block state (keyed by _stepIndex) ──────────────────────────────────

  // prompt_response
  const [responses,     setResponses]     = useState({})

  // slider (existing)
  // No companion "touched" map: a slider is answered iff sliderValues has an
  // entry for it. A parallel flag is what drifted out of sync before.
  const [sliderValues,  setSliderValues]  = useState({})

  // multi_response
  const [multiResponses, setMultiResponses] = useState({})  // {stepIdx: string[]}

  // timer
  const [timerDone, setTimerDone] = useState({})  // {stepIdx: bool}

  // training_response (single-select)
  const [trainingSelected, setTrainingSelected] = useState({})  // {stepIdx: {selected, other_text?}}

  // training_response_multi (multi-select)
  const [trainingMultiSel, setTrainingMultiSel] = useState({})  // {stepIdx: string[]}

  // word_select
  const [wordSelected, setWordSelected] = useState({})  // {stepIdx: string[]}

  // thought_rating: ratings + which-sliders-moved
  const [thoughtRatings,    setThoughtRatings]    = useState({})  // {stepIdx: {thought, value}[]}
  const [thoughtMovedMap,   setThoughtMovedMap]   = useState({})  // {stepIdx: {thoughtIdx: bool}}

  // thought_choice
  const [thoughtChoice, setThoughtChoice] = useState({})  // {stepIdx: string}

  // trigger_map
  const [triggerValues, setTriggerValues] = useState({})  // {stepIdx: {catId: text}}

  // body_diagram
  const [bodyValues, setBodyValues] = useState({})  // {stepIdx: {body,chest,head,behavior}}

  // quality_explorer
  const [qualityState, setQualityState] = useState({})  // {stepIdx: {quality, slider_value, sliderMoved, description}}

  // breath_practice: the block's own summary, present once the practice finished
  const [breathResults, setBreathResults] = useState({})  // {stepIdx: {anchor, holds_ms, …}}

  // guided_text: the block's summary, present once the last line has run
  const [guidedResults, setGuidedResults] = useState({})  // {stepIdx: {seconds, hidden_ms, paused_ms}}

  // ── show_if resolution ────────────────────────────────────────────────────
  // Conditions name a step by its authored `key`, not its position, so
  // inserting or reordering steps in a module definition can't silently
  // re-point a condition at the wrong question.
  const stepKeyIndex = {}
  ;(module.steps ?? []).forEach((s, i) => { if (s.key) stepKeyIndex[s.key] = i })

  function answerForKey(key) {
    const idx = stepKeyIndex[key]
    if (idx === undefined) return undefined
    switch (module.steps[idx]?.type) {
      case 'training_response': return trainingSelected[idx]?.selected
      case 'thought_choice':    return thoughtChoice[idx]
      case 'prompt_response':   return responses[idx]
      case 'slider':            return sliderValues[idx]
      default:                  return undefined
    }
  }

  const screenVisible = s => evalShowIf(s.show_if, s.show_if && answerForKey(s.show_if.key))

  /** Next screen the participant should actually see, or -1 if none remain. */
  function nextVisibleIndex(from) {
    for (let i = from + 1; i < screens.length; i++) if (screenVisible(screens[i])) return i
    return -1
  }

  const current = screens[screenIndex]
  // "Last" means no *visible* screen remains — not the end of the array. With a
  // skipped tail the array's final index is unreachable, and comparing against
  // it would leave the participant on a Next button that goes nowhere.
  const isLast  = nextVisibleIndex(screenIndex) === -1

  // ── Gate re-evaluation on screen change ───────────────────────────────────

  useEffect(() => {
    const s = screens[screenIndex]

    if (ALWAYS_ENABLED.has(s.type)) {
      setNextEnabled(true)
      return
    }

    switch (s.type) {
      case 'video':
        setNextEnabled(!!demoMode)
        break
      case 'audio':
        setNextEnabled(false)
        break
      case 'prompt_response':
        // `required: false` makes a box optional. It was authored into modules
        // from the start ("Optional: what shifted?", Graduation's "any
        // additional comments?") but read by nothing until 2026-09-28, so those
        // optional boxes demanded an answer like every other.
        setNextEnabled(s.required === false || (responses[s._stepIndex] ?? '').length > 0)
        break
      case 'slider':
        // A slider that has not been moved has no response — an untouched
        // handle must not count as choosing the value it happens to sit on.
        setNextEnabled(sliderValues[s._stepIndex] != null)
        break
      case 'multi_response': {
        const vals = multiResponses[s._stepIndex] ?? []
        setNextEnabled(vals.filter(v => v.trim()).length >= (s.min_required ?? 1))
        break
      }
      case 'timer':
        setNextEnabled(!!timerDone[s._stepIndex])
        break
      case 'training_response': {
        const sel = trainingSelected[s._stepIndex]
        if (!sel?.selected) { setNextEnabled(false); break }
        const opt = (s.options ?? []).find(o => (o.label ?? o) === sel.selected)
        const needsText = opt?.has_text_field
        setNextEnabled(!needsText || (sel.other_text ?? '').trim().length > 0)
        break
      }
      case 'training_response_multi': {
        const sel = trainingMultiSel[s._stepIndex] ?? []
        setNextEnabled(sel.length >= (s.min_required ?? 1))
        break
      }
      case 'word_select': {
        const sel = wordSelected[s._stepIndex] ?? []
        setNextEnabled(sel.length >= (s.min_required ?? 1))
        break
      }
      case 'thought_rating': {
        const thoughts = (sessionCtxRef.current['multi_response_values'] ?? []).filter(t => t.trim())
        const moved    = thoughtMovedMap[s._stepIndex] ?? {}
        setNextEnabled(thoughts.length > 0 && thoughts.every((_, i) => moved[i]))
        // Initialize ratings if not yet set
        if (!thoughtRatings[s._stepIndex] && thoughts.length > 0) {
          setThoughtRatings(prev => ({
            ...prev,
            [s._stepIndex]: thoughts.map(t => ({ thought: t, value: 50 })),
          }))
        }
        break
      }
      case 'thought_choice':
        setNextEnabled(!!thoughtChoice[s._stepIndex])
        break
      case 'trigger_map': {
        const vals   = triggerValues[s._stepIndex] ?? {}
        const filled = Object.values(vals).filter(v => v.trim()).length
        setNextEnabled(filled >= (s.min_required ?? 1))
        break
      }
      case 'body_diagram': {
        const vals = bodyValues[s._stepIndex] ?? {}
        setNextEnabled(['body','chest','head','behavior'].every(k => (vals[k] ?? '').trim()))
        break
      }
      case 'quality_explorer': {
        const qs = qualityState[s._stepIndex]
        setNextEnabled(!!(qs?.sliderMoved && (qs?.description ?? '').trim()))
        break
      }
      case 'breath_practice':
        // Like video: gated on finishing, except in an admin demo.
        setNextEnabled(!!demoMode || !!breathResults[s._stepIndex])
        break
      case 'guided_text':
        setNextEnabled(!!demoMode || !!guidedResults[s._stepIndex])
        break
      default:
        setNextEnabled(true)
    }
  }, [screenIndex]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleResponseChange = useCallback((stepIndex, text, optional = false) => {
    setResponses(prev => ({ ...prev, [stepIndex]: text }))
    setNextEnabled(optional || text.length > 0)
  }, [])

  const handleVideoComplete = useCallback(() => setNextEnabled(true), [])

  // Every write here used to ignore its result: supabase-js returns errors
  // rather than throwing, so a failed insert advanced the participant and the
  // answer was lost. Now a failure keeps them on this screen with a retry.
  async function handleNext() {
    if (!nextEnabled || saving) return
    setSaveError(null)
    await submit(async () => {
      if (participantId && !savedScreensRef.current.has(screenIndex)) {
        await saveCurrentBlock()
        savedScreensRef.current.add(screenIndex)
      }
      if (isLast) {
        if (dayDataId) {
          const res = await dbWrite(
            supabase.from('liliana_day_data')
              .update({ completed_at: new Date().toISOString() })
              .eq('id', dayDataId)
              .select('id'),
            'liliana_day_data.completed_at', { expectRows: true },
          )
          if (!res.ok) throw res.error ?? new Error('the day could not be marked complete')
        }
        onComplete()
      } else {
        setScreenIndex(nextVisibleIndex(screenIndex))
      }
    }).catch(err => {
      console.error('intervention save:', err)
      setSaveError(err?.message ?? 'unknown error')
    })
  }

  async function insertResponse(row) {
    const { error } = await supabase.from('intervention_responses').insert(row)
    if (error) throw error
  }

  async function saveCurrentBlock() {
    const s   = current
    const idx = s._stepIndex

    // Lead-in / lead-out / text / closing: no data to save
    if (idx === undefined) return

    const base = {
      participant_id: participantId,
      day_data_id:    dayDataId  ?? null,
      schedule_id:    scheduleId ?? null,
      module_id:      module.module_id,
      study_day:      studyDay,
      response_index: idx,
      block_type:     s.type,
    }

    {
      switch (s.type) {
        case 'prompt_response':
          await insertResponse({
            ...base,
            response_text: responses[idx] ?? '',
          })
          break

        case 'slider': {
          // null, never a coerced midpoint. The Next gate should make an
          // untouched slider unreachable, but if that ever regresses the data
          // must record "no answer" rather than invent one — a fabricated
          // midpoint is indistinguishable from a real response, and on the
          // day-7 pre/post pair two of them read as "reappraisal changed
          // nothing".
          await insertResponse({
            ...base,
            response_text: JSON.stringify({ value: sliderValues[idx] ?? null }),
          })
          break
        }

        case 'audio':
          await insertResponse({
            ...base,
            response_text: JSON.stringify({ completed: true }),
          })
          break

        case 'multi_response': {
          const vals = multiResponses[idx] ?? Array(s.count).fill('')
          await insertResponse({
            ...base,
            response_text: JSON.stringify({ responses: vals }),
          })
          break
        }

        case 'timer':
          await insertResponse({
            ...base,
            response_text: JSON.stringify({ completed: true, duration_seconds: s.duration_seconds }),
          })
          break

        case 'training_response': {
          const sel = trainingSelected[idx] ?? {}
          await insertResponse({
            ...base,
            response_text: JSON.stringify(sel),
          })
          break
        }

        case 'training_response_multi':
          await insertResponse({
            ...base,
            response_text: JSON.stringify({ selected: trainingMultiSel[idx] ?? [] }),
          })
          break

        case 'word_select':
          await insertResponse({
            ...base,
            response_text: JSON.stringify({ selected: wordSelected[idx] ?? [] }),
          })
          break

        case 'thought_rating': {
          const ratings = thoughtRatings[idx] ?? []
          await insertResponse({
            ...base,
            response_text: JSON.stringify({ ratings }),
          })
          break
        }

        case 'thought_choice':
          await insertResponse({
            ...base,
            response_text: JSON.stringify({ selected: thoughtChoice[idx] ?? '' }),
          })
          break

        case 'trigger_map': {
          const vals = triggerValues[idx] ?? {}
          const clean = Object.fromEntries(Object.entries(vals).filter(([, v]) => v.trim()))
          await insertResponse({
            ...base,
            response_text: JSON.stringify(clean),
          })
          break
        }

        case 'body_diagram': {
          const vals = bodyValues[idx] ?? {}
          await insertResponse({
            ...base,
            response_text: JSON.stringify(vals),
          })
          break
        }

        case 'quality_explorer': {
          const qs = qualityState[idx] ?? {}
          await insertResponse({
            ...base,
            response_text: JSON.stringify({
              quality:      qs.quality,
              slider_value: qs.slider_value,
              description:  qs.description,
            }),
          })
          break
        }

        case 'breath_practice':
          // Reached un-finished only via demo mode, which has no participant
          // and so never saves; recorded as-is rather than assumed complete.
          await insertResponse({
            ...base,
            response_text: JSON.stringify(breathResults[idx] ?? { completed: false }),
          })
          break

        case 'guided_text':
          // Through insertResponse like every other case: a bare insert()
          // drops its error, so a failed save would advance the participant
          // with nothing recorded (CLAUDE.md, participant data rule 2).
          await insertResponse({
            ...base,
            response_text: JSON.stringify(guidedResults[idx] ?? { completed: false }),
          })
          break

        default:
          break
      }
    }
  }

  const phaseLabel = module.phase === 'phase1' ? '1' : '2'

  return (
    <div style={S.bg}>
      <div style={S.page}>

        {/* 5-step session progress bar: the steps of Liliana's daily session.
            A module that names its own day (the class trial's calendar) runs in a
            session with no welcome or farewell, and its Sense Foraging arm shows
            no strip, so it shows none. */}
        {!module.day_label && (
          <div style={S.progressBar}>
            <div style={{ display: 'flex' }}>
              {SESSION_STEPS.map((step, i) => (
                <div key={i} style={S.stepCol}>
                  <span style={{ ...S.stepLabel, color: step.state === 'done' ? 'var(--pkd)' : step.state === 'active' ? 'var(--tx)' : 'var(--gy)' }}>
                    {step.label}
                  </span>
                  <div style={{ ...S.stepTrack, background: step.state === 'done' ? 'var(--pk)' : step.state === 'active' ? 'var(--tx)' : '#ddd' }}>
                    <div style={{ ...S.stepDot, background: step.state === 'done' ? 'var(--pk)' : step.state === 'active' ? 'var(--tx)' : '#ddd' }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Header */}
        <div style={S.header}>
          <div style={S.practiceBadge}>
            <div style={S.badgeDot} />
            {module.badge ?? CONDITION_LABELS[module.condition] ?? module.condition}
          </div>
          {/* day_label lets a module outside Liliana's two-phase design (the
              class RCT's 28-day calendar) name its own day. */}
          <div style={S.dayNumber}>{module.day_label ?? `Phase ${phaseLabel} · Day ${module.lesson}`}</div>
          <div style={S.dayTitle}>{module.title}</div>
          {module.subtitle && <div style={S.daySubtitle}>{module.subtitle}</div>}
        </div>

        {/* Step pips — only screens this participant will actually see, so a
            skipped branch doesn't leave dots that never fill. */}
        <div style={S.pips}>
          {screens.map((s, i) => ({ s, i })).filter(({ s, i }) => i === screenIndex || screenVisible(s)).map(({ i }) => (
            <div key={i} style={{
              ...S.pip,
              background: i < screenIndex ? 'var(--pk)' : i === screenIndex ? 'var(--tx)' : '#ddd',
            }} />
          ))}
        </div>

        {/* Content */}
        <div style={S.content}>
          {(current.type === 'lead_in' || current.type === 'lead_out') && (
            <OwlScreen owl={current.owl} text={current.text} invite={current.invite} />
          )}

          {current.type === 'video' && (
            <VideoBlock step={current} demoMode={demoMode} onComplete={handleVideoComplete} db={supabase} />
          )}

          {current.type === 'audio' && (
            <AudioBlock
              step={current}
              db={supabase}
              onComplete={() => setNextEnabled(true)}
            />
          )}

          {current.type === 'text' && (
            <TextBlock step={current} />
          )}

          {current.type === 'prompt_response' && (
            <PromptResponseBlock
              step={current}
              value={responses[current._stepIndex] ?? ''}
              onChange={text => handleResponseChange(current._stepIndex, text, current.required === false)}
            />
          )}

          {current.type === 'closing' && (
            <ClosingBlock step={current} />
          )}

          {current.type === 'slider' && (
            <SliderBlock
              step={current}
              value={sliderValues[current._stepIndex] ?? null}
              onChange={v => {
                setSliderValues(prev => ({ ...prev, [current._stepIndex]: v }))
                setNextEnabled(true)
              }}
            />
          )}

          {current.type === 'multi_response' && (
            <MultiResponseBlock
              step={current}
              values={multiResponses[current._stepIndex] ?? Array(current.count).fill('')}
              onChange={(idx, val) => {
                setMultiResponses(prev => {
                  const cur = prev[current._stepIndex] ?? Array(current.count).fill('')
                  const next = cur.map((v, i) => i === idx ? val : v)
                  sessionCtxRef.current['multi_response_values'] = next
                  setNextEnabled(next.filter(v => v.trim()).length >= (current.min_required ?? 1))
                  return { ...prev, [current._stepIndex]: next }
                })
              }}
            />
          )}

          {current.type === 'timer' && (
            <TimerBlock
              step={current}
              onComplete={() => {
                setTimerDone(prev => ({ ...prev, [current._stepIndex]: true }))
                setNextEnabled(true)
              }}
            />
          )}

          {current.type === 'training_response' && (
            <TrainingResponseBlock
              step={current}
              selected={trainingSelected[current._stepIndex] ?? {}}
              onSelect={(selected, otherText) => {
                const payload = { selected, other_text: otherText }
                setTrainingSelected(prev => ({ ...prev, [current._stepIndex]: payload }))
                const opt = (current.options ?? []).find(o => (o.label ?? o) === selected)
                const needsText = opt?.has_text_field
                setNextEnabled(!needsText || (otherText ?? '').trim().length > 0)
              }}
            />
          )}

          {current.type === 'training_response_multi' && (
            <TrainingResponseMultiBlock
              step={current}
              selected={trainingMultiSel[current._stepIndex] ?? []}
              onToggle={sel => {
                setTrainingMultiSel(prev => ({ ...prev, [current._stepIndex]: sel }))
                setNextEnabled(sel.length >= (current.min_required ?? 1))
              }}
            />
          )}

          {current.type === 'word_select' && (
            <WordSelectBlock
              step={current}
              selected={wordSelected[current._stepIndex] ?? []}
              onToggle={sel => {
                setWordSelected(prev => ({ ...prev, [current._stepIndex]: sel }))
                setNextEnabled(sel.length >= (current.min_required ?? 1))
              }}
            />
          )}

          {current.type === 'thought_rating' && (
            <ThoughtRatingBlock
              step={current}
              thoughts={(sessionCtxRef.current['multi_response_values'] ?? []).filter(t => t.trim())}
              ratings={thoughtRatings[current._stepIndex] ?? []}
              movedMap={thoughtMovedMap[current._stepIndex] ?? {}}
              onRatingChange={(thoughtIdx, value, allThoughts) => {
                setThoughtRatings(prev => {
                  const prev_r = prev[current._stepIndex] ?? allThoughts.map(t => ({ thought: t, value: 50 }))
                  return { ...prev, [current._stepIndex]: prev_r.map((r, i) => i === thoughtIdx ? { ...r, value } : r) }
                })
                setThoughtMovedMap(prev => {
                  const prevMoved = prev[current._stepIndex] ?? {}
                  const newMoved  = { ...prevMoved, [thoughtIdx]: true }
                  setNextEnabled(allThoughts.every((_, i) => newMoved[i]))
                  return { ...prev, [current._stepIndex]: newMoved }
                })
              }}
            />
          )}

          {current.type === 'thought_choice' && (
            <ThoughtChoiceBlock
              step={current}
              thoughts={(sessionCtxRef.current['multi_response_values'] ?? []).filter(t => t.trim())}
              selected={thoughtChoice[current._stepIndex] ?? ''}
              onSelect={label => {
                setThoughtChoice(prev => ({ ...prev, [current._stepIndex]: label }))
                setNextEnabled(true)
              }}
            />
          )}

          {current.type === 'trigger_map' && (
            <TriggerMapBlock
              step={current}
              values={triggerValues[current._stepIndex] ?? {}}
              onChange={(catId, text) => {
                setTriggerValues(prev => {
                  const next = { ...(prev[current._stepIndex] ?? {}), [catId]: text }
                  const filled = Object.values(next).filter(v => v.trim()).length
                  setNextEnabled(filled >= (current.min_required ?? 1))
                  return { ...prev, [current._stepIndex]: next }
                })
              }}
            />
          )}

          {current.type === 'body_diagram' && (
            <BodyDiagramBlock
              step={current}
              values={bodyValues[current._stepIndex] ?? {}}
              onChange={(field, text) => {
                setBodyValues(prev => {
                  const next = { ...(prev[current._stepIndex] ?? {}), [field]: text }
                  const allFilled = ['body','chest','head','behavior'].every(k => (next[k] ?? '').trim())
                  setNextEnabled(allFilled)
                  return { ...prev, [current._stepIndex]: next }
                })
              }}
            />
          )}

          {current.type === 'breath_practice' && (
            <BreathPracticeBlock
              key={current._stepIndex}
              step={current}
              demoMode={demoMode}
              onComplete={result => {
                setBreathResults(prev => ({ ...prev, [current._stepIndex]: result }))
                setNextEnabled(true)
              }}
            />
          )}

          {current.type === 'show_back' && (
            <ShowBackBlock key={current._stepIndex} step={current} participantId={participantId} db={supabase} />
          )}

          {current.type === 'guided_text' && (
            <GuidedTextBlock
              key={current._stepIndex}
              step={current}
              demoMode={demoMode}
              onComplete={result => {
                setGuidedResults(prev => ({ ...prev, [current._stepIndex]: result }))
                setNextEnabled(true)
              }}
            />
          )}

          {current.type === 'quality_explorer' && (
            <QualityExplorerBlock
              step={current}
              state={qualityState[current._stepIndex] ?? {}}
              onChange={st => {
                setQualityState(prev => ({ ...prev, [current._stepIndex]: st }))
                setNextEnabled(!!(st.sliderMoved && (st.description ?? '').trim()))
              }}
            />
          )}
        </div>

        {/* Footer */}
        {saveError && (
          <p role="alert" style={S.errMsg}>
            Your answer could not be saved ({saveError}). Please check your connection and try again.
          </p>
        )}
        <div style={S.footer}>
          <button
            onClick={handleNext}
            disabled={!nextEnabled || saving}
            style={
              isLast
                ? S.btnDone
                : (!nextEnabled || saving)
                  ? { ...S.btnNext, ...S.btnDisabled }
                  : S.btnNext
            }
          >
            {saving ? 'Saving…' : isLast ? 'Complete Practice' : 'Next'}
          </button>
        </div>

      </div>
    </div>
  )
}

// ── OwlScreen ─────────────────────────────────────────────────────────────────

// invite: an optional line carrying the day's practice into the rest of the
// day (the class trial's lead-out, Oct 2026), shown above the closing words.
export function OwlScreen({ owl, text, invite }) {
  // Support both bare key ("owl_happy") and filename ("Owl_graduation.png")
  const src = owl.endsWith('.png') ? `/assets/owls/${owl}` : `/assets/owls/${owl}.png`
  return (
    <div style={S.owlScreen}>
      <img src={src} alt="" style={S.owlImg} />
      <div style={S.speechBubble}>
        {invite && (
          <p style={S.invite}>
            <span style={S.inviteLabel}>For the rest of today</span>
            {invite}
          </p>
        )}
        {text}
      </div>
    </div>
  )
}

// ── VideoBlock ────────────────────────────────────────────────────────────────

function VideoBlock({ step, demoMode, onComplete, db = globalSupabase }) {
  return (
    <div>
      {step.label && <p style={S.videoLabel}>{step.label}</p>}
      <StudyVideoPlayer
        storagePath={`liliana/${step.video_id}`}
        preview
        requireEnd
        onComplete={onComplete}
        supabaseClient={db}
      />
      {!demoMode && (
        <p style={S.videoNote}>Next will unlock when the video finishes.</p>
      )}
    </div>
  )
}

// ── AudioBlock ────────────────────────────────────────────────────────────────

function AudioBlock({ step, onComplete, db = globalSupabase }) {
  const [url,        setUrl]        = useState(null)
  const [loading,    setLoading]    = useState(true)
  const [error,      setError]      = useState(null)
  const [progress,   setProgress]   = useState(0)   // 0–1
  const [complete,   setComplete]   = useState(false)
  const maxListened  = useRef(0)
  const audioRef     = useRef(null)

  useEffect(() => {
    // Strip bucket prefix from audio_path to get the key within the bucket
    const key = step.audio_path ? step.audio_path.replace(/^audios\//, '') : step.audio_id
    db.storage.from('audios').createSignedUrl(key, 3600).then(({ data, error: err }) => {
      if (err || !data?.signedUrl) { setError('Could not load audio.'); setLoading(false); return }
      setUrl(data.signedUrl)
      setLoading(false)
    })
  }, [step.audio_id, step.audio_path])

  function handleTimeUpdate(e) {
    const el = e.target
    if (!el.duration) return
    const pct = el.currentTime / el.duration
    if (el.currentTime > maxListened.current) maxListened.current = el.currentTime
    setProgress(pct)
  }

  // Completion on 'ended' only: every media player waits for the end
  // (Norm, 2026-10-01; it unlocked at 90% before).
  function handleEnded() {
    if (complete) return
    setComplete(true)
    onComplete()
  }

  // The native controls offer a speed menu in most browsers; playing at 2x
  // would reach 'ended' in half the time. Hold playback at normal speed.
  function handleRateChange(e) {
    if (e.target.playbackRate !== 1) e.target.playbackRate = 1
  }

  function handleSeeking(e) {
    // Prevent seeking ahead of max listened
    const el = e.target
    if (el.currentTime > maxListened.current + 1) {
      el.currentTime = maxListened.current
    }
  }

  if (loading) return <p style={S.audioNote}>Loading audio…</p>
  if (error)   return <p style={{ ...S.audioNote, color: 'var(--err-tx)' }}>{error}</p>

  const pct = Math.round(progress * 100)
  return (
    <div>
      {step.label && <p style={S.videoLabel}>{step.label}</p>}
      <div style={S.audioWrap}>
        <audio
          ref={audioRef}
          src={url}
          controls
          onTimeUpdate={handleTimeUpdate}
          onSeeking={handleSeeking}
          onEnded={handleEnded}
          onRateChange={handleRateChange}
          controlsList="noplaybackrate nodownload"
          style={{ width: '100%', outline: 'none' }}
        />
        <div style={S.audioProgressRow}>
          <div style={S.audioProgressTrack}>
            <div style={{ ...S.audioProgressFill, width: `${pct}%`, background: complete ? 'var(--pk)' : 'var(--tx)' }} />
          </div>
          <span style={{ ...S.audioProgressLabel, color: complete ? 'var(--pkd)' : 'var(--tx2)' }}>
            {complete ? '✓ Complete' : `${pct}% listened`}
          </span>
        </div>
      </div>
      {!complete && <p style={S.audioNote}>Next will unlock when the audio finishes.</p>}
    </div>
  )
}

// ── TextBlock ─────────────────────────────────────────────────────────────────

function TextBlock({ step }) {
  return (
    <div>
      {step.content.map((item, i) =>
        item.tag === 'h3'
          ? <h3 key={i} style={S.textH3}>{item.text}</h3>
          : <p  key={i} style={S.textP}>{item.text}</p>
      )}
    </div>
  )
}

// ── PromptResponseBlock (heading + preamble optional) ─────────────────────────

function PromptResponseBlock({ step, value, onChange }) {
  const rows = step.size === 'single_line' ? 1 : step.size === 'short' ? 3 : 5
  return (
    <div>
      {step.heading  && <h3 style={S.prHeading}>{step.heading}</h3>}
      {step.preamble && <p  style={S.prPreamble}>{step.preamble}</p>}
      <div style={S.promptBox}>{step.prompt}</div>
      {step.example && (
        <div style={S.exampleBox}>
          {step.example_label && <p style={S.exampleLabel}>{step.example_label}</p>}
          <p style={S.exampleText}>{step.example}</p>
        </div>
      )}
      <textarea
        rows={rows}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={step.placeholder ?? (step.required === false ? 'Optional — leave blank if nothing comes to mind…' : 'Type your response here…')}
        style={S.textarea}
      />
    </div>
  )
}

// ── ClosingBlock (optional owl) ───────────────────────────────────────────────

function ClosingBlock({ step }) {
  const hasOwl = !!step.owl
  const owlSrc = step.owl
    ? (step.owl.endsWith('.png') ? `/assets/owls/${step.owl}` : `/assets/owls/${step.owl}.png`)
    : null

  return (
    <div>
      {hasOwl && (
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <img src={owlSrc} alt="" style={{ width: 110, height: 110, objectFit: 'contain' }} />
        </div>
      )}
      {step.content.map((item, i) => (
        <p key={i} style={S.closingP}>{item.text}</p>
      ))}
    </div>
  )
}

// ── SliderBlock ───────────────────────────────────────────────────────────────

// `value` null means unanswered — there is no separate touched flag, because a
// parallel flag is exactly what drifted out of sync and let an untouched
// midpoint be saved as a real response. No handle is drawn until the
// participant chooses, and Next stays disabled until then (see the 'slider'
// case in the gate effect).
function SliderBlock({ step, value, onChange }) {
  const answered = value != null
  return (
    <div>
      <p style={S.promptLabel}>{step.prompt}</p>
      <div style={S.sliderWrap}>
        <NoDefaultSlider
          min={step.min}
          max={step.max}
          value={value}
          onChange={onChange}
          ariaLabel={step.prompt}
          pointLabels={step.point_labels ?? null}
        />
        {/* With point_labels the span is already worded under every tick, so
            repeating the ends here would print each twice. The numeric readout
            stays either way — it is the only confirmation of *which* point is
            selected once the labels are the anchors. */}
        <div style={step.point_labels ? { ...S.sliderLabels, justifyContent: 'center' } : S.sliderLabels}>
          {!step.point_labels && <span style={{ whiteSpace: 'pre-line' }}>{step.min_label}</span>}
          <span style={{ ...S.sliderVal, color: answered ? undefined : '#b0b0b8' }}>
            {answered ? value : '—'}
          </span>
          {!step.point_labels && (
            <span style={{ whiteSpace: 'pre-line', textAlign: 'right' }}>{step.max_label}</span>
          )}
        </div>
      </div>
      {!answered && (
        <p style={{ marginTop: 10, fontSize: 14, color: 'var(--tx2)', fontStyle: 'italic' }}>
          Tap or drag the slider to choose a value.
        </p>
      )}
    </div>
  )
}

// ── MultiResponseBlock ────────────────────────────────────────────────────────

function MultiResponseBlock({ step, values, onChange }) {
  return (
    <div>
      <p style={S.promptLabel}>{step.prompt}</p>
      {values.map((val, i) => (
        <div key={i} style={S.multiRow}>
          <div style={S.inputNum}>{i + 1}</div>
          <input
            type="text"
            value={val}
            onChange={e => onChange(i, e.target.value)}
            style={S.multiInput}
          />
        </div>
      ))}
    </div>
  )
}

// ── TimerBlock ────────────────────────────────────────────────────────────────

function TimerBlock({ step, onComplete }) {
  const total    = step.duration_seconds ?? 30
  const [rem, setRem] = useState(total)
  const done = rem === 0
  const intervalRef = useRef(null)
  const firedRef = useRef(false)

  useEffect(() => {
    intervalRef.current = setInterval(() => setRem(r => Math.max(0, r - 1)), 1000)
    return () => clearInterval(intervalRef.current)
  }, [])

  // Completion is reported from an effect, not from inside the state updater:
  // calling the parent's setState there is a setState-during-render (React
  // warned on every Sensory Scientist timer).
  useEffect(() => {
    if (!done || firedRef.current) return
    firedRef.current = true
    clearInterval(intervalRef.current)
    onComplete()
  }, [done]) // eslint-disable-line react-hooks/exhaustive-deps

  const mins = String(Math.floor(rem / 60)).padStart(1, '0')
  const secs = String(rem % 60).padStart(2, '0')
  const fillPct = ((total - rem) / total) * 100

  return (
    <div style={S.timerWrap}>
      {step.heading     && <h3 style={S.textH3}>{step.heading}</h3>}
      {step.instruction && <p  style={S.textP}>{step.instruction}</p>}
      <div style={{ ...S.timerDisplay, color: done ? 'var(--pkd)' : 'var(--tx)' }}>
        {mins}:{secs}
      </div>
      <p style={S.timerSublabel}>
        {done ? 'Done — you can continue' : 'Observing…'}
      </p>
      <div style={S.timerTrack}>
        <div style={{ ...S.timerFill, width: `${fillPct}%` }} />
      </div>
    </div>
  )
}

// ── TrainingResponseBlock (single-select, 3 variants) ────────────────────────

function TrainingResponseBlock({ step, selected, onSelect }) {
  const [otherText, setOtherText] = useState(selected.other_text ?? '')

  function pickOption(label) {
    if (label === selected.selected) return
    const newOther = label === 'Other' ? otherText : ''
    setOtherText(newOther)
    onSelect(label, newOther)
  }

  function handleOtherText(e) {
    const t = e.target.value
    setOtherText(t)
    onSelect(selected.selected, t)
  }

  const opts = (step.options ?? []).map(o =>
    typeof o === 'string' ? { label: o } : o
  )

  return (
    <div>
      {step.scenario && (
        <div style={S.scenarioBox}>{step.scenario}</div>
      )}
      <p style={S.promptLabel}>{step.prompt}</p>
      {opts.map(opt => {
        const isSelected = selected.selected === opt.label
        return (
          <div key={opt.label}>
            <div
              style={{ ...S.mcOption, ...(isSelected ? S.mcOptionSelected : {}) }}
              onClick={() => pickOption(opt.label)}
            >
              <div style={{ ...S.mcRadio, ...(isSelected ? S.mcRadioSelected : {}) }} />
              <div>
                <div style={S.mcLabel}>{opt.label}</div>
                {opt.description && <div style={S.mcDesc}>{opt.description}</div>}
              </div>
            </div>
            {isSelected && opt.has_text_field && (
              <input
                type="text"
                value={otherText}
                onChange={handleOtherText}
                placeholder={opt.text_field_placeholder ?? 'Specify…'}
                style={{ ...S.multiInput, marginBottom: 10 }}
                autoFocus
              />
            )}
          </div>
        )
      })}
    </div>
  )
}

// ── TrainingResponseMultiBlock ────────────────────────────────────────────────

function TrainingResponseMultiBlock({ step, selected, onToggle }) {
  function toggle(label) {
    const next = selected.includes(label)
      ? selected.filter(l => l !== label)
      : [...selected, label]
    onToggle(next)
  }

  return (
    <div>
      <p style={S.promptLabel}>{step.prompt}</p>
      {(step.options ?? []).map(opt => {
        const isSel = selected.includes(opt.label)
        return (
          <div
            key={opt.label}
            style={{ ...S.mcOption, ...(isSel ? S.mcOptionSelected : {}), alignItems: 'flex-start' }}
            onClick={() => toggle(opt.label)}
          >
            <div style={{ ...S.distCheckbox, ...(isSel ? S.distCheckboxSelected : {}) }}>
              {isSel && <span style={S.distCheck}>✓</span>}
            </div>
            <div>
              <div style={S.distLabel}>{opt.label}</div>
              {opt.description && <div style={S.distDesc}>{opt.description}</div>}
              {opt.example     && <div style={S.distExample}>{opt.example}</div>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── WordSelectBlock ───────────────────────────────────────────────────────────

function WordSelectBlock({ step, selected, onToggle }) {
  function toggle(word) {
    const next = selected.includes(word)
      ? selected.filter(w => w !== word)
      : [...selected, word]
    onToggle(next)
  }

  return (
    <div>
      <p style={S.promptLabel}>{step.prompt}</p>
      <div style={S.wordGrid}>
        {(step.words ?? []).map(word => {
          const isSel = selected.includes(word)
          return (
            <div
              key={word}
              style={{ ...S.wordChip, ...(isSel ? S.wordChipSelected : {}) }}
              onClick={() => toggle(word)}
            >
              {word}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── ThoughtRatingBlock ────────────────────────────────────────────────────────

function ThoughtRatingBlock({ step, thoughts, ratings, movedMap, onRatingChange }) {
  if (thoughts.length === 0) {
    return <p style={S.textP}>No thoughts recorded. Please go back and complete the previous step.</p>
  }

  const ratingMap = Object.fromEntries((ratings ?? []).map(r => [r.thought, r.value]))

  return (
    <div>
      <p style={S.promptLabel}>{step.prompt}</p>
      {thoughts.map((thought, i) => {
        const val   = ratingMap[thought] ?? 50
        const moved = !!movedMap[i]
        return (
          <div key={i} style={S.thoughtSliderRow}>
            <div style={S.thoughtSliderLabel}>
              <span>"{thought}"</span>
              <span style={{ color: 'var(--pkd)' }}>{moved ? val : '—'}</span>
            </div>
            <input
              type="range"
              min={step.min ?? 0}
              max={step.max ?? 100}
              value={val}
              onChange={e => onRatingChange(i, Number(e.target.value), thoughts)}
              style={{ width: '100%', accentColor: 'var(--pk)' }}
            />
            <div style={S.sliderEnds}>
              <span>{step.min ?? 0}</span>
              <span>{step.max ?? 100}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── ThoughtChoiceBlock ────────────────────────────────────────────────────────

function ThoughtChoiceBlock({ step, thoughts, selected, onSelect }) {
  if (thoughts.length === 0) {
    return <p style={S.textP}>No thoughts recorded. Please go back and complete the previous step.</p>
  }

  return (
    <div>
      <p style={S.promptLabel}>{step.prompt}</p>
      {thoughts.map(thought => {
        const isSel = selected === thought
        return (
          <div
            key={thought}
            style={{ ...S.mcOption, ...(isSel ? S.mcOptionSelected : {}) }}
            onClick={() => onSelect(thought)}
          >
            <div style={{ ...S.mcRadio, ...(isSel ? S.mcRadioSelected : {}) }} />
            <div style={S.mcLabel}>"{thought}"</div>
          </div>
        )
      })}
    </div>
  )
}

// ── TriggerMapBlock ───────────────────────────────────────────────────────────

function TriggerMapBlock({ step, values, onChange }) {
  const [openId, setOpenId] = useState(null)

  const filled    = Object.fromEntries(
    (step.categories ?? []).map(c => [c.id, (values[c.id] ?? '').trim().length > 0])
  )
  const filledCount = Object.values(filled).filter(Boolean).length
  const minReq = step.min_required ?? 1

  return (
    <div>
      {step.instruction && <p style={S.promptLabel}>{step.instruction}</p>}
      <div style={S.triggerGrid}>
        {(step.categories ?? []).map(cat => {
          const isOpen   = openId === cat.id
          const isFilled = filled[cat.id]
          return (
            <div
              key={cat.id}
              style={{
                ...S.triggerTile,
                ...(isFilled ? S.triggerTileFilled : {}),
                ...(isOpen   ? S.triggerTileOpen   : {}),
                gridColumn: isOpen ? '1 / -1' : undefined,
              }}
            >
              <div
                style={{ ...S.triggerHeader, ...(isOpen || isFilled ? S.triggerHeaderActive : {}) }}
                onClick={() => setOpenId(isOpen ? null : cat.id)}
              >
                <span>{cat.icon}</span>
                <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: 'var(--tx)', fontFamily: FONT }}>{cat.label}</span>
                <span style={{ ...S.triggerArrow, ...(isOpen ? S.triggerArrowOpen : {}) }}>▶</span>
              </div>
              {isOpen && (
                <div style={S.triggerBody}>
                  <textarea
                    value={values[cat.id] ?? ''}
                    onChange={e => onChange(cat.id, e.target.value)}
                    placeholder="Describe…"
                    style={S.triggerTextarea}
                    autoFocus
                  />
                </div>
              )}
            </div>
          )
        })}
      </div>
      <p style={{ fontSize: 12, color: 'var(--tx2)', margin: '8px 0 0', fontFamily: FONT }}>
        {filledCount} categor{filledCount === 1 ? 'y' : 'ies'} filled.{' '}
        {filledCount >= minReq ? 'You may continue, or add more.' : `Fill at least ${minReq} to continue.`}
      </p>
    </div>
  )
}

// ── BodyDiagramBlock ──────────────────────────────────────────────────────────

// Five-stage silhouette artwork (public/assets/bodymap/stage1-5.png):
// baseline → gut glow (body) → +heart (feelings) → +brain (thoughts) → full aura (behaviour).
// `dot` positions the active-field pulse over the matching region; behaviour has
// no dot — completing it reveals the stage-5 aura itself.
const BODY_HOTSPOTS = [
  { id: 'body',     label: 'My body feels:',        dot: { left: '55%', top: '44%' } },
  { id: 'chest',    label: 'I have emotions like:', dot: { left: '46%', top: '28%' } },
  { id: 'head',     label: 'I start thinking:',     dot: { left: '42%', top: '7%'  } },
  { id: 'behavior', label: 'I behave this way:',    dot: null },  // full-width below
]

function BodyDiagramBlock({ step, values, onChange }) {
  // Determine which fields are unlocked
  const unlocked = {
    body:     true,
    chest:    (values.body ?? '').trim().length > 0,
    head:     (values.chest ?? '').trim().length > 0,
    behavior: (values.head ?? '').trim().length > 0,
  }

  // Stage 1 (baseline) through 5 (full aura) — fields unlock sequentially,
  // so the filled count is the stage offset.
  const filled = ['body', 'chest', 'head', 'behavior'].filter(k => (values[k] ?? '').trim()).length
  const stage  = 1 + filled
  const active = BODY_HOTSPOTS.find(h => unlocked[h.id] && !(values[h.id] ?? '').trim())

  return (
    <div>
      {step.title       && <h3 style={S.textH3}>{step.title}</h3>}
      {step.instruction && <p style={S.textP}>{step.instruction}</p>}

      <style>{`
        @keyframes bodyDotPulse {
          0%   { transform: scale(1);   opacity: 0.9; }
          70%  { transform: scale(1.7); opacity: 0.25; }
          100% { transform: scale(1);   opacity: 0.9; }
        }
      `}</style>

      {/* Layout: staged silhouette left + three field pairs right */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 16 }}>

        {/* Body figure: five stage images stacked, crossfading as fields complete */}
        <div style={{ position: 'relative', width: 120, height: 220, flexShrink: 0 }}>
          {[1, 2, 3, 4, 5].map(n => (
            <img
              key={n}
              src={`/assets/bodymap/stage${n}.png`}
              alt=""
              draggable={false}
              style={{
                position: 'absolute', inset: 0, width: '100%', height: '100%',
                objectFit: 'contain', borderRadius: 8,
                opacity: n === stage ? 1 : 0, transition: 'opacity 0.6s ease',
              }}
            />
          ))}
          {active?.dot && (
            <div style={{
              position: 'absolute', left: active.dot.left, top: active.dot.top,
              width: 14, height: 14, marginLeft: -7, marginTop: -7, borderRadius: '50%',
              background: '#f59e0b', boxShadow: '0 0 8px 2px rgba(245,158,11,0.6)',
              animation: 'bodyDotPulse 1.4s ease-in-out infinite',
            }} />
          )}
        </div>

        {/* Fields: body, chest, head */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {BODY_HOTSPOTS.filter(h => h.dot !== null).map(h => (
            <div
              key={h.id}
              style={{
                opacity: unlocked[h.id] ? 1 : 0.35,
                transform: unlocked[h.id] ? 'translateY(0)' : 'translateY(6px)',
                transition: 'opacity 0.25s, transform 0.25s',
              }}
            >
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--tx2)', fontFamily: FONT, display: 'block', marginBottom: 4 }}>
                {h.label}
              </label>
              <textarea
                rows={2}
                disabled={!unlocked[h.id]}
                value={values[h.id] ?? ''}
                onChange={e => unlocked[h.id] && onChange(h.id, e.target.value)}
                placeholder={unlocked[h.id] ? 'Type here…' : 'Complete the field above first.'}
                style={{ ...S.triggerTextarea, resize: 'none', height: 54 }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Behavior field — full width */}
      <div style={{
        opacity: unlocked.behavior ? 1 : 0.35,
        transform: unlocked.behavior ? 'translateY(0)' : 'translateY(6px)',
        transition: 'opacity 0.25s, transform 0.25s',
      }}>
        <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--tx2)', fontFamily: FONT, display: 'block', marginBottom: 4 }}>
          I behave this way:
        </label>
        <textarea
          rows={2}
          disabled={!unlocked.behavior}
          value={values.behavior ?? ''}
          onChange={e => unlocked.behavior && onChange('behavior', e.target.value)}
          placeholder={unlocked.behavior ? 'Type here…' : 'Complete the fields above first.'}
          style={{ ...S.triggerTextarea, resize: 'none', width: '100%', height: 54 }}
        />
      </div>
    </div>
  )
}

// ── QualityExplorerBlock ──────────────────────────────────────────────────────

function QualityExplorerBlock({ step, state, onChange }) {
  const activeIdx   = state.activeIdx ?? null
  const sliderValue = state.slider_value ?? 3
  const sliderMoved = state.sliderMoved ?? false
  const description = state.description ?? ''

  const activeQuality = activeIdx !== null ? (step.qualities ?? [])[activeIdx] : null

  function selectQuality(idx) {
    onChange({
      ...state,
      activeIdx:   idx,
      quality:     (step.qualities ?? [])[idx]?.label,
      slider_value: 3,
      sliderMoved: false,
      description: '',
    })
  }

  function handleSlider(v) {
    const next = {
      ...state,
      slider_value: v,
      sliderMoved:  true,
      quality:      activeQuality?.label,
    }
    onChange(next)
  }

  function handleDescription(e) {
    onChange({ ...state, description: e.target.value })
  }

  return (
    <div>
      {step.instruction && <p style={S.promptLabel}>{step.instruction}</p>}

      {/* Quality grid */}
      <div style={S.qualityGrid}>
        {(step.qualities ?? []).map((q, i) => (
          <div
            key={q.label}
            style={{ ...S.qualityBtn, ...(activeIdx === i ? S.qualityBtnActive : {}) }}
            onClick={() => selectQuality(i)}
          >
            {q.label}
          </div>
        ))}
      </div>

      {/* Active quality panel */}
      {activeQuality && (
        <div style={S.qualityPanel}>
          <p style={{ ...S.promptLabel, marginBottom: 12 }}>{activeQuality.label}</p>
          <input
            type="range"
            min={1}
            max={6}
            value={sliderValue}
            onChange={e => handleSlider(Number(e.target.value))}
            style={{ ...S.bigSlider, accentColor: sliderMoved ? 'var(--pk)' : 'var(--gy)' }}
          />
          <div style={S.sliderLabels}>
            <span style={{ fontSize: 12, color: 'var(--tx2)' }}>{activeQuality.min_label}</span>
            <span style={{ ...S.sliderVal, color: sliderMoved ? 'var(--pkd)' : 'var(--gy)' }}>{sliderValue}</span>
            <span style={{ fontSize: 12, color: 'var(--tx2)' }}>{activeQuality.max_label}</span>
          </div>

          {/* Description — fades in after slider moved */}
          {sliderMoved && (
            <div style={{ marginTop: 14 }}>
              <p style={{ fontSize: 14, color: 'var(--tx2)', marginBottom: 6, fontFamily: FONT }}>
                {step.describe_prompt ?? 'Describe this quality in your own words.'}
              </p>
              <input
                type="text"
                value={description}
                onChange={handleDescription}
                placeholder="e.g. heavy, sinking"
                style={{ ...S.multiInput, marginBottom: 0 }}
                autoFocus
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Styles ────────────────────────────────────────────────────────────────────

const FONT = '"DM Sans", system-ui, sans-serif'

const S = {
  errMsg: { fontSize: 14, color: 'var(--err-tx)', background: 'var(--err-bg)', border: '1px solid var(--err-bd)', borderRadius: 8, padding: '8px 14px', margin: '0 0 12px' },
  bg: {
    background: 'var(--bgp)',
    minHeight: '100%',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  page: {
    background: '#fff',
    width: '100%',
    maxWidth: 640,
    minHeight: '100%',
    display: 'flex',
    flexDirection: 'column',
    fontFamily: FONT,
  },

  // ── Progress bar
  progressBar: {
    background: 'var(--bgp)',
    borderBottom: '1px solid var(--bds)',
    padding: '12px 20px 0',
  },
  stepCol: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1,
  },
  stepLabel: {
    fontSize: 12, fontWeight: 600, letterSpacing: '0.04em',
    textTransform: 'uppercase', marginBottom: 8, whiteSpace: 'nowrap',
  },
  stepTrack: {
    width: '100%', height: 3, position: 'relative',
  },
  stepDot: {
    width: 8, height: 8, borderRadius: '50%',
    position: 'absolute', left: '50%', top: '50%',
    transform: 'translate(-50%, -50%)',
  },

  // ── Header
  header: {
    padding: '20px 24px 16px',
    borderBottom: '1px solid var(--bd)',
  },
  practiceBadge: {
    display: 'inline-flex', alignItems: 'center', gap: 6,
    background: 'var(--bgp)', border: '1px solid #ddd',
    borderRadius: 6, padding: '4px 10px',
    fontSize: 12, fontWeight: 600, color: 'var(--tx2)',
    textTransform: 'uppercase', letterSpacing: '0.05em',
    marginBottom: 10,
  },
  badgeDot: {
    width: 6, height: 6, borderRadius: '50%', background: 'var(--pk)',
  },
  dayNumber: {
    fontSize: 22, fontWeight: 600, color: 'var(--tx)',
  },
  dayTitle: {
    fontSize: 15, fontWeight: 600, color: 'var(--tx)', marginTop: 2,
  },
  daySubtitle: {
    fontSize: 14, color: 'var(--tx2)', marginTop: 2,
  },

  // ── Step pips
  pips: {
    display: 'flex', alignItems: 'center', gap: 4,
    padding: '10px 24px',
    borderBottom: '1px solid var(--bgp)',
    background: 'var(--bg)',
  },
  pip: {
    width: 6, height: 6, borderRadius: '50%',
    transition: 'background 0.2s',
  },

  // ── Owl screen
  owlScreen: {
    display: 'flex', alignItems: 'center', gap: 16,
    padding: '28px 0', flex: 1,
  },
  owlImg: {
    width: 110, height: 110, flexShrink: 0, objectFit: 'contain',
  },
  speechBubble: {
    background: 'var(--bg)',
    border: '1px solid var(--bds)',
    borderRadius: '12px 12px 12px 4px',
    padding: '14px 16px',
    fontSize: 14, lineHeight: 1.7, color: 'var(--tx)',
    flex: 1,
  },
  invite: { margin: '0 0 16px', fontSize: 16, lineHeight: 1.5, color: 'var(--tx)' },
  inviteLabel: { display: 'block', fontSize: 12, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--pkd)', marginBottom: 4 },

  // ── Content area
  content: {
    flex: 1, padding: 24,
  },

  // ── Video
  videoLabel: {
    fontSize: 12, fontWeight: 600, color: 'var(--tx2)',
    textTransform: 'uppercase', letterSpacing: '0.04em',
    marginBottom: 10,
  },
  videoNote: {
    fontSize: 12, color: 'var(--tx3)', marginTop: 8, textAlign: 'center',
  },

  // ── Audio
  audioWrap: {
    background: 'var(--bg)',
    border: '1px solid var(--bd)',
    borderRadius: 12,
    padding: '16px 20px',
    marginBottom: 8,
  },
  audioProgressRow: {
    display: 'flex', alignItems: 'center', gap: 12, marginTop: 10,
  },
  audioProgressTrack: {
    flex: 1, height: 4, background: 'var(--bd)', borderRadius: 2, overflow: 'hidden',
  },
  audioProgressFill: {
    height: '100%', borderRadius: 2, transition: 'width 1s linear',
  },
  audioProgressLabel: {
    fontSize: 12, fontFamily: FONT, whiteSpace: 'nowrap',
  },
  audioNote: {
    fontSize: 12, color: 'var(--tx3)', marginTop: 8, textAlign: 'center',
  },

  // ── Text block
  textH3: {
    fontSize: 15, fontWeight: 600, color: 'var(--tx)',
    margin: '0 0 8px',
  },
  textP: {
    fontSize: 14, lineHeight: 1.7, color: 'var(--tx2)',
    margin: '0 0 12px',
  },

  // ── prompt_response
  prHeading: {
    fontSize: 15, fontWeight: 600, color: 'var(--tx)',
    margin: '0 0 10px',
  },
  prPreamble: {
    fontSize: 14, lineHeight: 1.7, color: 'var(--tx2)',
    margin: '0 0 12px',
    fontStyle: 'italic',
  },
  promptBox: {
    background: 'var(--bgp)',
    border: '1px solid var(--bds)',
    borderRadius: 8,
    padding: '14px 16px',
    fontSize: 14, lineHeight: 1.7, color: 'var(--tx)',
    marginBottom: 12,
  },
  exampleBox: {
    background: 'var(--bg)',
    border: '1px solid var(--bd)',
    borderRadius: 8,
    padding: '12px 14px',
    marginBottom: 12,
  },
  exampleLabel: {
    fontSize: 12, fontWeight: 600, textTransform: 'uppercase',
    letterSpacing: '0.04em', color: 'var(--tx2)',
    margin: '0 0 4px',
  },
  exampleText: {
    fontSize: 14, lineHeight: 1.6, color: 'var(--tx2)',
    fontStyle: 'italic', margin: 0,
  },
  textarea: {
    width: '100%', boxSizing: 'border-box',
    border: '1px solid var(--bds)',
    borderRadius: 8,
    padding: '10px 12px',
    fontSize: 14, fontFamily: FONT, color: 'var(--tx)',
    lineHeight: 1.6, resize: 'vertical',
    outline: 'none',
    background: '#fff',
  },

  // ── Closing
  closingP: {
    fontSize: 14, lineHeight: 1.7, color: 'var(--tx2)',
    margin: '0 0 12px',
  },

  // ── Slider
  promptLabel: {
    fontSize: 14, lineHeight: 1.7, color: 'var(--tx)',
    margin: '0 0 16px', fontFamily: FONT,
  },
  sliderWrap: {
    background: 'var(--bg)',
    border: '1px solid var(--bd)',
    borderRadius: 12,
    padding: '20px 20px 16px',
  },
  bigSlider: {
    width: '100%',
    height: 8,
    accentColor: 'var(--pk)',
    cursor: 'pointer',
    marginBottom: 12,
    display: 'block',
  },
  sliderLabels: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: 12,
    color: 'var(--tx2)',
    fontFamily: FONT,
  },
  sliderVal: {
    fontSize: 22, fontWeight: 600, color: 'var(--pkd)', fontFamily: FONT,
  },
  sliderEnds: {
    display: 'flex', justifyContent: 'space-between',
    fontSize: 12, color: 'var(--tx2)', marginTop: 2, fontFamily: FONT,
  },

  // ── MultiResponse
  multiRow: {
    display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10,
  },
  inputNum: {
    width: 24, height: 24, borderRadius: '50%',
    background: 'var(--bgp)', fontSize: 12, fontWeight: 600, color: 'var(--tx2)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    fontFamily: FONT,
  },
  multiInput: {
    flex: 1, border: '1px solid var(--bds)', borderRadius: 8,
    padding: '9px 12px', fontSize: 14, fontFamily: FONT,
    color: 'var(--tx)', background: '#fff', outline: 'none',
    boxSizing: 'border-box', width: '100%',
  },

  // ── Timer
  timerWrap: {
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    padding: '32px 20px', gap: 12,
  },
  timerDisplay: {
    fontSize: 64, fontWeight: 600, color: 'var(--tx)',
    fontVariantNumeric: 'tabular-nums', letterSpacing: -2,
    fontFamily: FONT,
  },
  timerSublabel: {
    fontSize: 14, color: 'var(--tx2)', textAlign: 'center', fontFamily: FONT,
  },
  timerTrack: {
    width: 160, height: 4, background: 'var(--bd)', borderRadius: 2, overflow: 'hidden', marginTop: 8,
  },
  timerFill: {
    height: '100%', background: 'var(--pk)', borderRadius: 2, transition: 'width 1s linear',
  },

  // ── Training response (single-select)
  scenarioBox: {
    background: 'var(--bgp)', borderLeft: '3px solid var(--pk)', borderRadius: 6,
    padding: '10px 14px', fontSize: 14, color: 'var(--tx2)', marginBottom: 14,
    fontFamily: FONT,
  },
  mcOption: {
    display: 'flex', alignItems: 'flex-start', gap: 12,
    padding: '12px 14px', border: '1px solid var(--bds)',
    borderRadius: 10, cursor: 'pointer', marginBottom: 10, background: '#fff',
    fontFamily: FONT,
  },
  mcOptionSelected: {
    background: 'var(--bgp)', borderColor: 'var(--pk)',
  },
  mcRadio: {
    width: 18, height: 18, borderRadius: '50%', border: '2px solid var(--bds)',
    flexShrink: 0, marginTop: 2,
  },
  mcRadioSelected: {
    borderColor: 'var(--pk)', background: 'var(--pk)', boxShadow: 'inset 0 0 0 3px #fff',
  },
  mcLabel: {
    fontSize: 14, fontWeight: 600, color: 'var(--tx)', fontFamily: FONT,
  },
  mcDesc: {
    fontSize: 12, color: 'var(--tx2)', marginTop: 2, fontFamily: FONT,
  },

  // ── Training response multi (checkbox)
  distCheckbox: {
    width: 18, height: 18, borderRadius: 4, border: '2px solid var(--bds)',
    flexShrink: 0, marginTop: 2, position: 'relative',
  },
  distCheckboxSelected: {
    borderColor: 'var(--pk)', background: 'var(--pk)',
  },
  distCheck: {
    position: 'absolute', top: -1, left: 1,
    fontSize: 12, color: '#fff', fontWeight: 600, fontFamily: FONT,
  },
  distLabel: {
    fontSize: 14, fontWeight: 600, color: 'var(--tx)', marginBottom: 4, fontFamily: FONT,
  },
  distDesc: {
    fontSize: 14, color: 'var(--tx2)', marginBottom: 4, fontFamily: FONT,
  },
  distExample: {
    fontSize: 12, color: 'var(--tx2)', fontStyle: 'italic', fontFamily: FONT,
  },

  // ── Word select
  wordGrid: {
    display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 12,
  },
  wordChip: {
    padding: '10px 18px', border: '1.5px solid var(--bds)', borderRadius: 20,
    fontSize: 14, fontWeight: 600, color: 'var(--tx)',
    background: '#fff', cursor: 'pointer', userSelect: 'none',
    transition: 'all 0.15s', fontFamily: FONT,
  },
  wordChipSelected: {
    background: 'var(--bgp)', borderColor: 'var(--pk)', color: 'var(--pkd)', fontWeight: 600,
  },

  // ── Thought sliders
  thoughtSliderRow: {
    marginBottom: 16,
  },
  thoughtSliderLabel: {
    fontSize: 14, fontWeight: 600, color: 'var(--tx)',
    marginBottom: 6, display: 'flex', justifyContent: 'space-between', fontFamily: FONT,
  },

  // ── Trigger map
  triggerGrid: {
    display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 6,
  },
  triggerTile: {
    border: '1px solid var(--bds)', borderRadius: 10,
    overflow: 'hidden', background: '#fff',
  },
  triggerTileFilled: {
    borderColor: 'var(--pk)',
  },
  triggerTileOpen: {
    // gridColumn set inline
  },
  triggerHeader: {
    display: 'flex', alignItems: 'center', gap: 8,
    padding: '11px 14px', cursor: 'pointer',
    background: 'var(--bg)', userSelect: 'none',
  },
  triggerHeaderActive: {
    background: 'var(--bgp)',
  },
  triggerArrow: {
    fontSize: 12, color: 'var(--tx2)',
    transition: 'transform 0.2s',
  },
  triggerArrowOpen: {
    transform: 'rotate(90deg)', color: 'var(--pkd)',
  },
  triggerBody: {
    padding: '10px 14px', borderTop: '1px solid var(--bd)',
  },
  triggerTextarea: {
    width: '100%', boxSizing: 'border-box',
    border: '1px solid var(--bds)', borderRadius: 6,
    padding: '8px 10px', fontSize: 14, fontFamily: FONT,
    resize: 'none', height: 68, outline: 'none',
    color: 'var(--tx)', background: '#fff',
  },

  // ── Quality explorer
  qualityGrid: {
    display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16,
  },
  qualityBtn: {
    padding: '7px 14px', border: '1.5px solid var(--bds)', borderRadius: 16,
    fontSize: 14, fontWeight: 600, color: 'var(--tx)', background: '#fff',
    cursor: 'pointer', fontFamily: FONT,
  },
  // Full `border`, not `borderColor`: mixing the shorthand with a longhand makes
  // React drop the colour wrongly when a chip is deselected.
  qualityBtnActive: {
    background: 'var(--bgp)', border: '1.5px solid var(--pk)', color: 'var(--pkd)', fontWeight: 600,
  },
  qualityPanel: {
    background: 'var(--bg)', border: '1px solid var(--bd)',
    borderRadius: 12, padding: '16px 20px', marginBottom: 12,
  },

  // ── Footer
  footer: {
    padding: '16px 24px 28px',
    borderTop: '1px solid var(--bd)',
  },
  btnNext: {
    width: '100%', background: 'var(--tx)', color: '#fff',
    border: 'none', borderRadius: 8,
    padding: '14px 24px', fontSize: 15, fontWeight: 600,
    cursor: 'pointer', fontFamily: FONT, letterSpacing: '0.01em',
    transition: 'opacity 0.15s',
  },
  btnDisabled: {
    background: 'var(--gy)', cursor: 'not-allowed',
  },
  btnDone: {
    width: '100%', background: 'var(--pkd)', color: '#fff',
    border: 'none', borderRadius: 8,
    padding: '14px 24px', fontSize: 15, fontWeight: 600,
    cursor: 'pointer', fontFamily: FONT, letterSpacing: '0.01em',
    transition: 'opacity 0.15s',
  },
}

// Shared with WrapperElementPage so the standard session screens (welcome,
// check-ins, farewell) render in exactly this visual system.
export const interventionStyles = S
