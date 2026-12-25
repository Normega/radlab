import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAvatarConfig } from '../hooks/useAvatarConfig'
import {
  EMOTIONS, INTENSITY_LABELS, computeRating, getCompositeLabel, LABEL_TO_ID,
} from '../games/StillWater/constants'
import WheelSVG, { MarkRing } from '../games/StillWater/WheelSVG'
import RippleAvatar from './RippleAvatar'
import Nav from '../components/Nav'
import { supabase as globalSupabase } from '../lib/supabase'
import { dbWrite } from '../lib/dbWrite'
import { drawItems, formatItemResponses } from './itemEngine'
import { suggestionFor } from './suggestions'
import { pendingIntention, whenPhrase } from './checkinHistory'
import { comparison, oneTrueThing, NOTICED } from './lookBack'
import { shouldOfferSupport, SUPPORT_LINES } from './support'
import { dayKey } from './days'
import { useScrollToTopOn } from '../lib/scrollToTop'
import Button from '../components/ui/Button'

// ── CheckinFlow ───────────────────────────────────────────────────────────────
// Phases: phase1 → phase2 → where → items (0–2) → [intention_followup] → reveal
//         → [support → support_lines] → [micro_intention] → [guess] → [suggestion] → done
// WP4: intention follow-up + micro-intentions + game suggestions.
// 2026-12-24: where the feeling is noticed, a guess at next time, and a reveal
// that sets last time and the guess beside today (lookBack.js).

const MONO  = '"Space Mono", "Courier New", monospace'
const SERIF = '"DM Serif Display", Georgia, serif'
const SANS  = '"DM Sans", system-ui, sans-serif'

const intensityFromZone = z => [0.33, 0.67, 1.0][z] ?? 1

// ── Micro-intention pick list ─────────────────────────────────────────────────

const INTENTION_PICKS = [
  'Take 5 minutes for myself',
  'Go outside',
  'Reach out to someone',
  'Do something creative',
  'Get some rest',
  'Move my body',
]

// ── saveCheckin ───────────────────────────────────────────────────────────────

// Every check-in is its own row (since 2026-12-24). It used to upsert on
// (user_id, local_date), so "Check in again" replaced the earlier reading.
// `checkinId` is made once per run of the flow: a retry after a lost response
// finds its own row already there and changes nothing, instead of adding a copy.
async function saveCheckin({ supabase, userId, checkinId, context, p1Sel, p2Sel, composite, noticedIn, items, nextItemState, prevIntentionOutcome }) {
  const now = new Date()
  const today = dayKey(now)
  const yest = new Date(now)
  yest.setDate(yest.getDate() - 1)
  const yesterday = dayKey(yest)
  const f = x => parseFloat(x.toFixed(4))

  const { error: checkinErr } = await supabase.from('ripple_checkins').upsert({
    id:              checkinId,
    user_id:         userId,
    local_date:      today,
    context,
    pos_rating:      p1Sel.rating, pos_x: f(p1Sel.x), pos_y: f(p1Sel.y),
    neg_rating:      p2Sel.rating, neg_x: f(p2Sel.x), neg_y: f(p2Sel.y),
    composite_x:     f(composite.cx),
    composite_y:     f(composite.cy),
    composite_label: composite.label,
    ambivalence_x:   f(composite.ambX),
    ambivalence_y:   f(composite.ambY),
    ambivalence_mag: f(composite.ambMag),
    noticed_in:      noticedIn,
    items:           items?.length ? items : null,
    ...(prevIntentionOutcome ? { prev_intention_outcome: prevIntentionOutcome } : {}),
  }, { onConflict: 'id', ignoreDuplicates: true })
  // No check-in saved, so no streak and no points: the caller offers another try.
  if (checkinErr) throw checkinErr

  // Streak update
  const { data: rpl } = await supabase
    .from('ripples').select('streak_current, streak_best, last_checkin_on')
    .eq('user_id', userId).maybeSingle()

  const prev = rpl?.last_checkin_on ?? null
  const newStreak = prev === today    ? (rpl?.streak_current ?? 1)
                  : prev === yesterday ? (rpl?.streak_current ?? 0) + 1
                  : 1
  const newBest = Math.max(rpl?.streak_best ?? 0, newStreak)
  // Points: one scoring check-in per day (ripple_spec.md §7). Later ones the same
  // day are kept as data and earn nothing more. Written before last_checkin_on, so
  // a retry after a failed points write still earns them.
  const pointsEarned = prev === today ? 0 : 5
  if (pointsEarned > 0) {
    const { data: profile } = await supabase.from('profiles').select('points').eq('id', userId).single()
    await dbWrite(
      supabase.from('profiles').update({ points: (profile?.points ?? 0) + pointsEarned }).eq('id', userId).select('id'),
      'profiles.points (check-in +5)', { expectRows: true },
    )
  }

  // UPSERT, not update: a user with no `ripples` row (180 of 186 profiles had
  // none on 2026-07-30) matched zero rows here, so their streak and
  // last_checkin_on silently never persisted — which also kept them out of
  // ripple_reminder's query, since it selects from `ripples`.
  const { error: streakErr } = await supabase.from('ripples').upsert({
    user_id: userId,
    last_checkin_on: today, streak_current: newStreak, streak_best: newBest,
    ...(nextItemState ? { item_state: nextItemState } : {}),
  }, { onConflict: 'user_id' })
  if (streakErr) console.error('ripples streak upsert:', streakErr)

  return { newStreak, newBest, pointsEarned }
}

// Adds the intention, or the guess at next time, to the check-in it belongs to,
// by id. It used to look the row up by
// date, which lost the intention across midnight and, once a day can hold several
// check-ins, would write it onto all of them.
//
// Deliberately an update, not an upsert: upserting would mint a ripple_checkins
// row holding an intention and no ratings.
async function addToCheckin(supabase, checkinId, patch) {
  const { data, error } = await supabase.from('ripple_checkins')
    .update(patch)
    .eq('id', checkinId)
    .select('id')
  if (error) { console.error('addToCheckin:', error); return false }
  if (!data || data.length === 0) {
    console.warn('addToCheckin: this check-in was not saved, so nothing could be added to it')
    return false
  }
  return true
}

// ── RatingStep ────────────────────────────────────────────────────────────────
// The tap IS the answer (Norm, 2026-08-19): no Next button. A short beat after
// the last tap lets a mis-tap on the dense wheel (8 wedges × 3 rings + neutral)
// be corrected by tapping again — each tap resets the timer; lingering commits.
// The beat also leaves a moment to see the face react before the screen moves.

const AUTO_ADVANCE_MS = 700

function RatingStep({ phase, activeIds, labels, skinColor, eyeColor, species, hairStyle, hairColor, onConfirm }) {
  const [sel, setSel] = useState(null)
  const [hov, setHov] = useState(null)

  useEffect(() => {
    if (!sel) return
    const t = setTimeout(() => onConfirm(sel), AUTO_ADVANCE_MS)
    return () => clearTimeout(t)
  }, [sel]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleZone = useCallback(({ emotion, zone }) => {
    const { rating, x, y } = computeRating(phase, emotion.id, zone)
    setSel({ emotionId: emotion.id, zone, rating, x, y, neutral: false })
  }, [phase])

  const handleNeutral = useCallback(() =>
    setSel({ emotionId: null, zone: null, rating: 4, x: 0, y: 0, neutral: true }), [])

  const selEmotion = sel?.emotionId != null ? EMOTIONS.find(e => e.id === sel.emotionId) : null
  const faceValence   = selEmotion?.valence ?? 0
  const faceArousal   = selEmotion?.arousal ?? 0
  const faceIntensity = selEmotion && !sel.neutral ? intensityFromZone(sel.zone ?? 0) : 0
  const facePupil     = selEmotion?.pupilTier ?? 1
  const faceGlow      = selEmotion?.outer ?? null

  return (
    <div style={S.stepWrap}>
      <div style={{ display: 'flex', gap: 6 }}>
        {[1, 2].map(s => (
          <div key={s} style={{ width: s === phase ? 24 : 8, height: 8, borderRadius: 4, background: s === phase ? '#f068a4' : '#E8D0E0', transition: 'width 0.3s' }} />
        ))}
      </div>

      <div style={{ textAlign: 'center' }}>
        <p style={S.eyebrow}>Step {phase} of 2</p>
        <h2 style={S.ratingQ}>{labels.question}</h2>
      </div>

      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap', justifyContent: 'center' }}>
        <WheelSVG activeIds={activeIds} selection={sel} hovered={hov}
          onHover={setHov} onZoneClick={handleZone} onNeutral={handleNeutral} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: 156 }}>
          <div style={S.faceCard}>
            <RippleAvatar
              skinColor={skinColor} eyeColor={eyeColor} species={species}
              hairStyle={hairStyle} hairColor={hairColor}
              valence={faceValence} arousal={faceArousal}
              intensityT={faceIntensity} pupilTier={facePupil}
              glowColor={faceGlow} size={136}
            />
            <div style={{ textAlign: 'center', minHeight: 30, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              {sel ? (<>
                <div style={{ fontFamily: SERIF, fontSize: 14, color: 'var(--tx)' }}>
                  {sel.neutral ? 'neutral' : EMOTIONS.find(e => e.id === sel.emotionId)?.name}
                </div>
                {!sel.neutral && (
                  <div style={{ fontFamily: MONO, fontSize: 12, color: 'var(--tx3)', marginTop: 1, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                    {INTENSITY_LABELS[sel.zone + 1]}
                  </div>
                )}
              </>) : (
                <div style={{ color: '#C8B0BC', fontSize: 12, fontStyle: 'italic', fontFamily: SANS }}>tap the wheel</div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div style={{ width: 308, display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ fontFamily: SANS, fontSize: 12, color: '#888', width: 48, textAlign: 'right', flexShrink: 0 }}>{labels.left}</span>
        <div style={{ flex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative' }}>
          <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 2, background: '#E8D0E0', transform: 'translateY(-50%)', borderRadius: 1 }} />
          {[1, 2, 3, 4, 5, 6, 7].map(d => {
            const isS = (sel && !sel.neutral && sel.rating === d) || (d === 4 && sel?.neutral)
            return <div key={d} style={{ width: isS ? 14 : 8, height: isS ? 14 : 8, borderRadius: '50%', background: isS ? '#f068a4' : '#E8D0E0', border: isS ? '2px solid white' : 'none', boxShadow: isS ? '0 0 0 2px #f068a4' : 'none', position: 'relative', zIndex: 1, transition: 'all 0.15s' }} />
          })}
        </div>
        <span style={{ fontFamily: SANS, fontSize: 12, color: '#888', width: 48, flexShrink: 0 }}>{labels.right}</span>
      </div>

    </div>
  )
}

// ── WhereStep ─────────────────────────────────────────────────────────────────
// One tap, no Next button: the tap is the answer, as on the wheel.

function WhereStep({ onPick }) {
  return (
    <div style={S.stepWrap}>
      <div style={{ textAlign: 'center' }}>
        <p style={S.eyebrow}>A closer look</p>
        <h2 style={S.ratingQ}>Where do you notice this feeling most?</h2>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: 308 }}>
        {NOTICED.map(o => (
          <button key={o.key} style={S.optionBtn} onClick={() => onPick(o.key)}>{o.label}</button>
        ))}
      </div>
    </div>
  )
}

// ── GuessStep ─────────────────────────────────────────────────────────────────
// One tap anywhere on the wheel. Same beat as RatingStep, so a mis-tap can be
// corrected. Never scored: the next check-in shows it beside what they pick.

const ALL_IDS = EMOTIONS.map(e => e.id)

function GuessStep({ onDone }) {
  const [sel, setSel] = useState(null)
  const [hov, setHov] = useState(null)

  useEffect(() => {
    if (!sel) return
    const t = setTimeout(() => onDone(sel), AUTO_ADVANCE_MS)
    return () => clearTimeout(t)
  }, [sel]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={S.stepWrap}>
      <div style={{ textAlign: 'center' }}>
        <p style={S.eyebrow}>A guess</p>
        <h2 style={S.ratingQ}>How do you think you’ll feel next time?</h2>
        <p style={S.hint}>Tap the wheel. Next time, you’ll see your guess beside what you pick.</p>
      </div>
      <WheelSVG activeIds={ALL_IDS} selection={sel} hovered={hov} onHover={setHov}
        onZoneClick={({ emotion, zone }) => setSel({ emotionId: emotion.id, zone, neutral: false })}
        onNeutral={() => setSel({ emotionId: null, zone: null, neutral: true })} />
      <button onClick={() => onDone(null)} disabled={!!sel} style={{ ...S.skipLink, width: 308 }}>Skip</button>
    </div>
  )
}

// ── LookBack ──────────────────────────────────────────────────────────────────

function LookBack({ rows, fact }) {
  if (!rows.length && !fact) return null
  return (
    <div style={S.lookBack}>
      {rows.map(r => (
        <div key={r.kind} style={S.lookRow}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            {r.kind === 'now'
              ? <circle cx={10} cy={10} r={8} fill={EMOTIONS[LABEL_TO_ID[r.label]]?.outer ?? 'var(--tx3)'} />
              : <MarkRing kind={r.kind} cx={10} cy={10} />}
          </svg>
          <span style={{ flex: 1, color: 'var(--tx2)' }}>{r.when}</span>
          <span style={{ color: 'var(--tx)', fontWeight: r.kind === 'now' ? 700 : 400 }}>{r.mood}</span>
        </div>
      ))}
      {fact && <p style={{ margin: 0, color: 'var(--tx2)' }}>{fact}</p>}
    </div>
  )
}

// ── ItemStep ──────────────────────────────────────────────────────────────────

function ItemStep({ item, value, onChange, onConfirm, isLast }) {
  return (
    <div style={S.stepWrap}>
      <div style={{ textAlign: 'center' }}>
        <p style={S.eyebrow}>A quick question</p>
        <h2 style={S.ratingQ}>{item.question}</h2>
      </div>

      <div style={{ width: 308, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontFamily: SANS, fontSize: 12, color: '#888', width: 60, textAlign: 'right', flexShrink: 0, lineHeight: 1.2 }}>{item.left}</span>
          <div style={{ flex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative' }}>
            <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 2, background: '#E8D0E0', transform: 'translateY(-50%)', borderRadius: 1 }} />
            {[1, 2, 3, 4, 5, 6, 7].map(d => {
              const isS = value === d
              return (
                <button key={d} onClick={() => onChange(d)} style={{
                  width: isS ? 18 : 10, height: isS ? 18 : 10, borderRadius: '50%',
                  background: isS ? '#f068a4' : '#E8D0E0',
                  border: isS ? '2px solid white' : 'none',
                  boxShadow: isS ? '0 0 0 2px #f068a4' : 'none',
                  position: 'relative', zIndex: 1, transition: 'all 0.15s',
                  cursor: 'pointer', padding: 0, flexShrink: 0,
                }} />
              )
            })}
          </div>
          <span style={{ fontFamily: SANS, fontSize: 12, color: '#888', width: 60, flexShrink: 0, lineHeight: 1.2 }}>{item.right}</span>
        </div>
      </div>

      {value != null && (
        <button style={{ ...S.btn, width: 308 }} onClick={onConfirm}>
          {isLast ? 'See result →' : 'Next →'}
        </button>
      )}
    </div>
  )
}

// ── IntentionFollowupStep ─────────────────────────────────────────────────────

function IntentionFollowupStep({ prevIntention, onConfirm }) {
  return (
    <div style={S.stepWrap}>
      <div style={{ textAlign: 'center' }}>
        <p style={S.eyebrow}>You set this {whenPhrase(prevIntention.localDate)}</p>
        <h2 style={S.ratingQ}>How did it go?</h2>
      </div>

      <div style={{
        background: 'white', borderRadius: 14, padding: '14px 20px', width: 308, boxSizing: 'border-box',
        boxShadow: '0 2px 18px rgba(180,120,160,0.10)',
        fontFamily: SANS, fontSize: 15, color: '#555', lineHeight: 1.5, textAlign: 'center',
        fontStyle: 'italic',
      }}>
        "{prevIntention.text}"
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: 308 }}>
        {[
          { key: 'did',       label: 'Did it ✓' },
          { key: 'partly',    label: 'Partly' },
          { key: 'not_today', label: 'Not this time' },
        ].map(o => (
          <button key={o.key} style={S.optionBtn} onClick={() => onConfirm(o.key)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

// ── RevealStep ────────────────────────────────────────────────────────────────

function RevealStep({ composite, p1Sel, p2Sel, rippleName, rewardData, skinColor, eyeColor, species, hairStyle, hairColor, saveDone, saveFailed, onRetry, onSkipSave, onContinue, drawnItems, itemResponses, history, noticedIn }) {
  const [anim, setAnim] = useState(0)
  const animRef = useRef(null)

  useEffect(() => {
    const pause = setTimeout(() => {
      let t0 = null
      const tick = ts => {
        if (!t0) t0 = ts
        const t = Math.min(1, (ts - t0) / 1000)
        setAnim(1 - Math.pow(1 - t, 3))
        if (t < 1) animRef.current = requestAnimationFrame(tick)
      }
      animRef.current = requestAnimationFrame(tick)
    }, 600)
    return () => { clearTimeout(pause); cancelAnimationFrame(animRef.current) }
  }, [])

  const { label, zone, sectorId, cx, cy, mag } = composite
  const em = sectorId >= 0 ? EMOTIONS[sectorId] : null
  const valence    = em ? em.valence * anim : 0
  const arousal    = em ? em.arousal * anim : 0
  const intensityT = em ? intensityFromZone(zone) * anim : 0
  const pupilTier  = em?.pupilTier ?? 1
  const glowColor  = anim > 0.6 && em ? em.outer : null

  const p1EmName = p1Sel?.neutral ? 'neutral' : (EMOTIONS.find(e => e.id === p1Sel?.emotionId)?.name?.toLowerCase() ?? '')
  const p2EmName = p2Sel?.neutral ? 'neutral' : (EMOTIONS.find(e => e.id === p2Sel?.emotionId)?.name?.toLowerCase() ?? '')
  const p1Int = !p1Sel?.neutral && p1Sel?.zone != null ? INTENSITY_LABELS[p1Sel.zone + 1] : null
  const p2Int = !p2Sel?.neutral && p2Sel?.zone != null ? INTENSITY_LABELS[p2Sel.zone + 1] : null

  const heading = anim < 1
    ? 'Reading your mood…'
    : label === 'neutral'
      ? (rippleName ? `${rippleName} is balanced` : 'Feeling balanced')
      : (rippleName ? `${rippleName} feels ${label.toLowerCase()}` : `Feeling ${label.toLowerCase()}`)

  const hasItems = drawnItems?.length > 0
  const compared = comparison(history ?? [], label)
  const marks    = compared.filter(r => r.kind !== 'now' && (r.zone != null || r.label === 'neutral'))
    .map(r => ({ kind: r.kind, sectorId: LABEL_TO_ID[r.label] ?? -1, zone: r.label === 'neutral' ? null : r.zone }))

  return (
    <div style={S.stepWrap}>
      <div style={{ textAlign: 'center' }}>
        <p style={S.eyebrow}>{rippleName ?? 'Your Ripple'}</p>
        <h2 style={{ fontFamily: SERIF, fontSize: 22, color: 'var(--tx)', fontWeight: 400, margin: 0 }}>{heading}</h2>
        {anim >= 1 && zone >= 0 && label !== 'neutral' && (
          <p style={{ fontFamily: MONO, fontSize: 12, color: 'var(--tx3)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '4px 0 0' }}>
            {INTENSITY_LABELS[zone + 1]}
          </p>
        )}
      </div>

      {/* Above the wheel, so it is on a phone's first screen: it is the part of
          this page the person did not already know. */}
      {/* Holds its place while the face settles, so the wheel doesn't jump. */}
      <div style={{ visibility: anim >= 1 ? 'visible' : 'hidden' }}>
        <LookBack rows={compared} fact={oneTrueThing(history, label, noticedIn)} />
      </div>

      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap', justifyContent: 'center' }}>
        <WheelSVG activeIds={null} selection={null} hovered={null}
          onHover={() => {}} onZoneClick={() => {}} onNeutral={() => {}}
          revealData={anim > 0.25 ? { cx, cy, mag, sectorId, zone } : null}
          marks={anim >= 1 ? marks : null}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: 156 }}>
          <div style={S.faceCard}>
            <RippleAvatar
              skinColor={skinColor} eyeColor={eyeColor} species={species}
              hairStyle={hairStyle} hairColor={hairColor}
              valence={valence} arousal={arousal} intensityT={intensityT} pupilTier={pupilTier}
              glowColor={glowColor} size={136}
            />
          </div>
          {anim >= 1 && (
            <div style={{ background: 'white', borderRadius: 13, padding: '10px 12px', boxShadow: '0 2px 18px rgba(180,120,160,0.10)', fontFamily: MONO, fontSize: 12, lineHeight: 2, color: 'var(--tx3)' }}>
              <div><span style={{ color: '#d0b8c8' }}>energy  </span>{p1EmName}{p1Int ? ` · ${p1Int}` : ''}</div>
              <div><span style={{ color: '#d0b8c8' }}>tension </span>{p2EmName}{p2Int ? ` · ${p2Int}` : ''}</div>
              {hasItems && (
                <div style={{ borderTop: '1px solid #f0e8ec', marginTop: 2, paddingTop: 2 }}>
                  {drawnItems.map((item, i) => (
                    <div key={item.itemId}>
                      {/* Named by the item's own high end: 7 on a "stress" item
                          means manageable, so "stress 6/7" read backwards. */}
                      <span style={{ color: '#d0b8c8' }}>{item.short} </span>
                      {itemResponses[i] != null ? `${itemResponses[i]}/7` : '—'}
                    </div>
                  ))}
                </div>
              )}
              <div style={{ borderTop: '1px solid #f0e8ec', marginTop: 4, paddingTop: 4 }}>
                <span style={{ color: '#d0b8c8' }}>streak  </span>
                {rewardData != null ? `${rewardData.newStreak}d` : '…'}
              </div>
              <div>
                <span style={{ color: '#d0b8c8' }}>points  </span>
                {rewardData == null ? '…' : rewardData.pointsEarned > 0 ? `+${rewardData.pointsEarned}` : 'earned today'}
              </div>
            </div>
          )}
        </div>
      </div>

      {saveFailed && !saveDone && (
        <div role="alert" style={{ textAlign: 'center', marginBottom: 16 }}>
          <p style={{ fontSize: 14, color: 'var(--err-tx)', margin: '0 0 8px' }}>
            Your check-in didn’t save. Check your connection and try again.
          </p>
          <Button size="sm" onClick={onRetry}>Try again</Button>
          <Button size="sm" variant="quiet" onClick={onSkipSave}>Continue without saving</Button>
        </div>
      )}

      {anim >= 1 && (
        <button
          style={{
            ...S.btn, width: 308,
            background:  saveDone ? 'var(--pkd)' : '#E8D0E0',
            boxShadow:   saveDone ? '0 4px 20px rgba(240,104,164,0.30)' : 'none',
            cursor:      saveDone ? 'pointer' : 'default',
            transition:  'background 0.3s, box-shadow 0.3s',
          }}
          onClick={saveDone ? onContinue : undefined}
          disabled={!saveDone}
        >
          Continue →
        </button>
      )}
    </div>
  )
}

// ── SupportStep ───────────────────────────────────────────────────────────────
// After repeated very low check-ins (support.js decides when). Names the time,
// asks, and shows the contacts only on a yes. The answer is not saved, and the
// contacts page says nobody will call: a "yes" must not read as a request for help
// that someone at the lab has received.

function SupportStep({ onYes, onNo }) {
  return (
    <div style={S.stepWrap}>
      <div style={{ textAlign: 'center' }}>
        <p style={S.eyebrow}>Before you go on</p>
        <h2 style={S.ratingQ}>This sounds like a challenging time.</h2>
        <p style={S.hint}>Would you like to talk to someone about it?</p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: 308 }}>
        <button style={S.btn} onClick={onYes}>Yes, show me who</button>
        <button style={S.skipLink} onClick={onNo}>Not right now</button>
      </div>
    </div>
  )
}

function SupportLinesStep({ onContinue }) {
  return (
    <div style={{ ...S.stepWrap, userSelect: 'text' }}>
      <div style={{ textAlign: 'center' }}>
        <p style={S.eyebrow}>People to talk to</p>
        <h2 style={S.ratingQ}>Free, confidential, and open 24 hours</h2>
        <p style={S.hint}>Your answer isn’t saved, and nobody at RADlab is alerted.</p>
      </div>
      {SUPPORT_LINES.map(l => (
        <div key={l.name} style={S.lookBack}>
          <strong style={{ color: 'var(--tx)' }}>{l.name}</strong>
          <span style={{ color: 'var(--tx2)' }}>{l.who}</span>
          {l.links.map(k => (
            <a key={k.href} href={k.href} style={S.supportLink}>{k.label}</a>
          ))}
        </div>
      ))}
      <p style={{ ...S.hint, margin: 0, textAlign: 'center' }}>
        In immediate danger, call 9-1-1. Outside Canada, <a href="https://findahelpline.com" target="_blank" rel="noreferrer" style={{ color: 'var(--pkd)' }}>findahelpline.com</a> lists lines by country.
      </p>
      <button style={{ ...S.btn, width: 308 }} onClick={onContinue}>Back to my check-in →</button>
    </div>
  )
}

// ── MicroIntentionStep ────────────────────────────────────────────────────────

function MicroIntentionStep({ onConfirm, onSkip }) {
  const [selected, setSelected] = useState(null)
  const [custom,   setCustom]   = useState('')

  function handlePick(p) {
    setSelected(prev => prev === p ? null : p)
    setCustom('')
  }

  function handleCustom(e) {
    setCustom(e.target.value)
    setSelected(null)
  }

  const intentionText = selected ?? (custom.trim() || null)

  return (
    <div style={S.stepWrap}>
      <div style={{ textAlign: 'center' }}>
        <p style={S.eyebrow}>One small thing</p>
        <h2 style={S.ratingQ}>Anything for tomorrow?</h2>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, width: 308, justifyContent: 'center' }}>
        {INTENTION_PICKS.map(p => {
          const active = selected === p
          return (
            <button key={p} onClick={() => handlePick(p)} style={{
              ...S.pillBtn,
              background:   active ? 'var(--pkd)' : 'white',
              color:        active ? 'white' : '#1c1c1e',
              borderColor:  active ? '#f068a4' : '#E8D0E0',
            }}>
              {p}
            </button>
          )
        })}
      </div>

      <input
        placeholder="Or write your own…"
        value={custom}
        onChange={handleCustom}
        style={{
          width: 308, boxSizing: 'border-box',
          fontFamily: SANS, fontSize: 14, border: `1.5px solid ${custom.trim() ? '#f068a4' : '#E8D0E0'}`,
          borderRadius: 10, padding: '10px 14px', background: 'white',
          color: 'var(--tx)', outline: 'none',
        }}
      />

      <div style={{ display: 'flex', gap: 10, width: 308, alignItems: 'center' }}>
        <button
          style={{ ...S.btn, flex: 1, opacity: intentionText ? 1 : 0.4 }}
          onClick={() => intentionText && onConfirm(intentionText)}
          disabled={!intentionText}
        >
          Set intention →
        </button>
        <button onClick={onSkip} style={S.skipLink}>Skip</button>
      </div>
    </div>
  )
}

// ── SuggestionStep ────────────────────────────────────────────────────────────

function SuggestionStep({ compositeLabel, unlocked, onGoToGame, onSkip }) {
  const suggestion = suggestionFor(compositeLabel, unlocked)

  return (
    <div style={S.stepWrap}>
      <div style={{ textAlign: 'center' }}>
        <p style={S.eyebrow}>A thought</p>
        <h2 style={S.ratingQ}>{suggestion.desc}</h2>
      </div>

      <div style={{ display: 'flex', gap: 10, width: 308, alignItems: 'center' }}>
        <button style={{ ...S.btn, flex: 1 }} onClick={() => onGoToGame(suggestion.path)}>
          {suggestion.title} →
        </button>
        <button onClick={onSkip} style={S.skipLink}>Maybe later</button>
      </div>
    </div>
  )
}

// ── CheckinFlow ───────────────────────────────────────────────────────────────

// onComplete: flow-control OVERRIDE — when set, finishing the flow calls it
// INSTEAD of navigating to /dashboard (for embedding in a larger flow).
// onCheckedIn: pure notification — fires when the check-in save lands, never
// changes where the flow goes. App.jsx uses it to clear the never-checked-in
// Dashboard gate. These were one prop briefly (2026-08-13) and that broke
// "Maybe later": passing a state-setter as onComplete silently swallowed the
// navigate. Keep them separate.
export default function CheckinFlow({ session, context = 'manual', onComplete, onCheckedIn, showNav = false }) {
  const db      = globalSupabase
  const userId  = session?.user?.id ?? null
  const navigate = useNavigate()
  // ?from=dashboard — set by DashboardRoute when it bounces a never-checked-in
  // user here, so the page can explain the redirect instead of appearing out
  // of nowhere. Same pattern as the game pages' ?from= unlock bounces.
  const fromDashboard = new URLSearchParams(useLocation().search).get('from') === 'dashboard'

  const [phase,            setPhase]            = useState('phase1')
  const [p1Sel,            setP1Sel]            = useState(null)
  const [p2Sel,            setP2Sel]            = useState(null)
  const [saveDone,         setSaveDone]         = useState(false)
  const [saveFailed,       setSaveFailed]       = useState(false)
  const [rippleName,       setRippleName]       = useState(null)
  const [rewardData,       setRewardData]       = useState(null)
  const [currentItemState, setCurrentItemState] = useState(null)
  const [drawnItems,       setDrawnItems]       = useState([])
  const [nextItemState,    setNextItemState]    = useState(null)
  const [itemResponses,    setItemResponses]    = useState([])
  const [itemIndex,        setItemIndex]        = useState(0)
  // Each check-in phase and item starts at the top of the page (see scrollToTop.js).
  useScrollToTopOn(`${phase}:${itemIndex}`)

  // WP4 intention state
  // Earlier check-ins, newest first. null until read, and if the read fails:
  // the reveal then says nothing about the past rather than "your first".
  const [history,   setHistory]   = useState(null)
  const [noticedIn, setNoticedIn] = useState(null)

  const [prevIntention,        setPrevIntention]        = useState(null)  // { text, localDate } still to be asked about
  const [prevIntentionOutcome, setPrevIntentionOutcome] = useState(null)  // 'did'|'partly'|'not_today'

  const [checkinId] = useState(() => crypto.randomUUID())
  const [unlocked,  setUnlocked]  = useState({})  // game gates, for the suggestion

  const { data: avatar } = useAvatarConfig(userId)
  const skinColor = avatar?.skin_color ?? '#FDBCB4'
  const eyeColor  = avatar?.eye_color  ?? '#4A90D9'
  const species   = avatar?.species    ?? 'human'
  const hairStyle = avatar?.hair_style ?? 'none'
  const hairColor = avatar?.hair_color ?? '#784421'

  const composite = useMemo(() => {
    if (!p1Sel || !p2Sel) return null
    const cx = (p1Sel.x + p2Sel.x) / 2
    const cy = (p1Sel.y + p2Sel.y) / 2
    const mag = Math.sqrt(cx * cx + cy * cy)
    const label = getCompositeLabel(cx, cy)
    const sectorId = LABEL_TO_ID[label] ?? -1
    const p1Zone = p1Sel.neutral ? 0 : (p1Sel.zone ?? 0)
    const p2Zone = p2Sel.neutral ? 0 : (p2Sel.zone ?? 0)
    const zone = label === 'neutral' ? 0 : Math.round((p1Zone + p2Zone) / 2)
    const ambX = Math.abs(p1Sel.x - p2Sel.x)
    const ambY = Math.abs(p1Sel.y - p2Sel.y)
    const ambMag = Math.sqrt((p1Sel.x - p2Sel.x) ** 2 + (p1Sel.y - p2Sel.y) ** 2)
    return { cx, cy, mag, label, sectorId, zone, ambX, ambY, ambMag }
  }, [p1Sel, p2Sel])

  // Load ripple name, item state, and previous intention together
  useEffect(() => {
    if (!userId) return
    Promise.all([
      db.from('ripples').select('name, item_state').eq('user_id', userId).maybeSingle(),
      db.from('ripple_checkins')
        .select('intention, prev_intention_outcome, local_date, composite_label, pos_rating, neg_rating, noticed_in, guess_next_label, guess_next_zone')
        .eq('user_id', userId)
        .order('local_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1000),
      db.from('profiles').select('still_water_sessions, first_contact_complete').eq('id', userId).maybeSingle(),
    ]).then(([{ data: rpl }, { data: prev, error: prevErr }, { data: prof }]) => {
      setRippleName(rpl?.name ?? null)
      setCurrentItemState(rpl?.item_state ?? null)
      setHistory(prevErr ? null : (prev ?? []))
      setPrevIntention(pendingIntention(prev ?? []))
      setUnlocked({
        still_water:   (prof?.still_water_sessions ?? 0) > 0,
        first_contact: prof?.first_contact_complete === true,
      })
    })
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps

  function save() {
    setSaveDone(false)
    setSaveFailed(false)
    setRewardData(null)
    const formattedItems = drawnItems.length > 0 ? formatItemResponses(drawnItems, itemResponses) : null
    saveCheckin({ supabase: db, userId, checkinId, context, p1Sel, p2Sel, composite, noticedIn, items: formattedItems, nextItemState, prevIntentionOutcome })
      .then(reward => { setRewardData(reward); setSaveDone(true); if (onCheckedIn) onCheckedIn() })
      .catch(err => { console.warn('saveCheckin:', err); setSaveFailed(true) })
  }

  // Save check-in when entering reveal
  useEffect(() => {
    if (phase !== 'reveal' || !composite || !userId) return
    save()
  }, [phase]) // eslint-disable-line react-hooks/exhaustive-deps

  function handleRevealDone() {
    const now = { pos_rating: p1Sel.rating, neg_rating: p2Sel.rating }
    setPhase(shouldOfferSupport(history, now) ? 'support' : 'micro_intention')
  }

  function handleComplete() {
    if (onComplete) onComplete()
    else navigate('/dashboard', { replace: true })
  }

  function handleGoToGame(path) {
    if (onComplete) onComplete()
    navigate(path, { replace: true })
  }

  function handleWhere(key) {
    setNoticedIn(key)
    const { drawn, nextState } = drawItems(currentItemState)
    setDrawnItems(drawn)
    setNextItemState(nextState)
    setItemIndex(0)
    setItemResponses([])
    if (drawn.length > 0) {
      setPhase('items')
    } else if (prevIntention) {
      setPhase('intention_followup')
    } else {
      setPhase('reveal')
    }
  }

  function handleItemConfirm() {
    if (itemIndex + 1 < drawnItems.length) {
      setItemIndex(i => i + 1)
    } else if (prevIntention) {
      setPhase('intention_followup')
    } else {
      setPhase('reveal')
    }
  }

  function handleIntentionFollowup(outcome) {
    setPrevIntentionOutcome(outcome)
    setPhase('reveal')
  }

  async function handleMicroIntentionConfirm(text) {
    if (text) await addToCheckin(db, checkinId, { intention: text }).catch(err => console.warn('addToCheckin:', err))
    setPhase('guess')
  }

  async function handleGuess(sel) {
    if (sel) {
      await addToCheckin(db, checkinId, sel.neutral
        ? { guess_next_label: 'neutral', guess_next_zone: null }
        : { guess_next_label: EMOTIONS[sel.emotionId].name, guess_next_zone: sel.zone },
      ).catch(err => console.warn('addToCheckin:', err))
    }
    // Skip suggestion in onboarding — the flow is already long enough
    if (context === 'onboarding') {
      handleComplete()
    } else {
      setPhase('suggestion')
    }
  }

  const inner = (
    <div style={{
      minHeight: showNav ? 'calc(100vh - 57px)' : undefined,
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '24px 16px', userSelect: 'none',
    }}>
      {phase === 'phase1' && fromDashboard && (
        <p style={{
          fontFamily: SANS, fontSize: 14, color: 'var(--tx2)', margin: '0 0 18px',
          background: 'white', border: '1.5px solid #E8D0E0', borderRadius: 12,
          padding: '10px 16px', textAlign: 'center',
        }}>
          First things first — a one-minute check-in, then your dashboard is ready.
        </p>
      )}
      {phase === 'phase1' && (
        <RatingStep phase={1} activeIds={[1, 5]}
          labels={{ left: 'Sad', right: 'Excited', question: 'How good or energised do you feel?' }}
          skinColor={skinColor} eyeColor={eyeColor} species={species} hairStyle={hairStyle} hairColor={hairColor}
          onConfirm={s => { setP1Sel(s); setPhase('phase2') }} />
      )}
      {phase === 'phase2' && (
        <RatingStep phase={2} activeIds={[3, 7]}
          labels={{ left: 'Calm', right: 'Tense', question: 'How settled or on-edge do you feel?' }}
          skinColor={skinColor} eyeColor={eyeColor} species={species} hairStyle={hairStyle} hairColor={hairColor}
          onConfirm={s => { setP2Sel(s); setPhase('where') }} />
      )}
      {phase === 'where' && <WhereStep onPick={handleWhere} />}
      {phase === 'items' && drawnItems.length > 0 && (
        <ItemStep
          item={drawnItems[itemIndex]}
          value={itemResponses[itemIndex] ?? null}
          onChange={v => setItemResponses(prev => { const next = [...prev]; next[itemIndex] = v; return next })}
          onConfirm={handleItemConfirm}
          isLast={itemIndex + 1 >= drawnItems.length}
        />
      )}
      {phase === 'intention_followup' && prevIntention && (
        <IntentionFollowupStep
          prevIntention={prevIntention}
          onConfirm={handleIntentionFollowup}
        />
      )}
      {phase === 'reveal' && composite && (
        <RevealStep composite={composite} p1Sel={p1Sel} p2Sel={p2Sel}
          rippleName={rippleName} rewardData={rewardData}
          skinColor={skinColor} eyeColor={eyeColor} species={species}
          hairStyle={hairStyle} hairColor={hairColor}
          saveDone={saveDone} onContinue={handleRevealDone}
          saveFailed={saveFailed} onRetry={save} onSkipSave={() => setSaveDone(true)}
          drawnItems={drawnItems} itemResponses={itemResponses}
          history={history} noticedIn={noticedIn} />
      )}
      {phase === 'support' && (
        <SupportStep onYes={() => setPhase('support_lines')} onNo={() => setPhase('micro_intention')} />
      )}
      {phase === 'support_lines' && <SupportLinesStep onContinue={() => setPhase('micro_intention')} />}
      {phase === 'micro_intention' && (
        <MicroIntentionStep
          onConfirm={handleMicroIntentionConfirm}
          onSkip={() => setPhase('guess')}
        />
      )}
      {phase === 'guess' && <GuessStep onDone={handleGuess} />}
      {phase === 'suggestion' && composite && (
        <SuggestionStep
          compositeLabel={composite.label}
          unlocked={unlocked}
          onGoToGame={handleGoToGame}
          onSkip={handleComplete}
        />
      )}
    </div>
  )

  if (showNav) return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh' }}>
      <Nav session={session} />
      {inner}
    </div>
  )
  return inner
}

// ── Styles ────────────────────────────────────────────────────────────────────

const S = {
  stepWrap:  { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, width: '100%', maxWidth: 520 },
  eyebrow:   { fontFamily: MONO, fontSize: 12, color: 'var(--tx3)', letterSpacing: '0.12em', textTransform: 'uppercase', margin: '0 0 6px' },
  // SANCTIONED EXCEPTION — do not sweep this to 28 with the headings.
  // Serif 20 was Heading/4, deleted from the guide 2026-09-02, and every other
  // site moved to Heading/2 28. This one is not a heading: it is the question a
  // participant answers, centred in a 520px column with its own eyebrow above.
  // At 28 the longer prompts run to three lines and the screen reads as raised
  // voice. Kept at 20 on a side-by-side preview (Norm, 2026-09-04); the proper
  // fix is a `question` role in the guide, not borrowing a heading style.
  ratingQ:   { fontFamily: SERIF, fontSize: 20, color: 'var(--tx)', fontWeight: 400, margin: 0 },
  hint:      { fontFamily: SANS, fontSize: 14, color: 'var(--tx2)', margin: '8px auto 0', maxWidth: 308 },
  lookBack:  {
    width: 308, boxSizing: 'border-box', background: 'white', border: '1px solid var(--bd)', borderRadius: 12,
    padding: 16, display: 'flex', flexDirection: 'column', gap: 8, fontFamily: SANS, fontSize: 14, lineHeight: 1.5,
  },
  supportLink: {
    display: 'block', textAlign: 'center', textDecoration: 'none', background: 'white', color: 'var(--pkd)',
    border: '1px solid var(--bds)', borderRadius: 24, padding: 12, fontSize: 14, fontWeight: 700,
  },
  lookRow:   { display: 'flex', alignItems: 'center', gap: 8 },
  faceCard:  { background: 'white', borderRadius: 18, padding: '12px 10px 10px', boxShadow: '0 2px 18px rgba(180,120,160,0.10)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 },
  btn:       { background: 'var(--pkd)', color: 'white', border: 'none', borderRadius: 12, padding: 14, fontFamily: MONO, fontSize: 14, fontWeight: 700, letterSpacing: '0.05em', cursor: 'pointer', boxShadow: '0 4px 20px rgba(240,104,164,0.30)' },
  optionBtn: {
    background: 'white', border: '1.5px solid #E8D0E0', borderRadius: 12, padding: '12px 24px',
    fontFamily: SANS, fontSize: 15, color: 'var(--tx)', cursor: 'pointer', width: '100%',
    textAlign: 'left', transition: 'background 0.1s',
  },
  pillBtn: {
    border: '1.5px solid', borderRadius: 20, padding: '7px 14px',
    fontFamily: SANS, fontSize: 14, cursor: 'pointer', transition: 'all 0.15s', whiteSpace: 'nowrap',
  },
  // Formal button, not a bare text link (policy, 2026-08-13): every option in
  // a choice pair is a real button — the non-suggested one is just grayer.
  skipLink: {
    background: 'white', color: 'var(--tx2)', border: '1.5px solid #E8D0E0',
    borderRadius: 12, padding: 14, fontFamily: MONO, fontSize: 14, fontWeight: 700,
    letterSpacing: '0.05em', cursor: 'pointer', flexShrink: 0,
  },
}
