import { useState, useRef, useCallback, useEffect } from 'react';
import SaveRetryBanner from '../../components/study/SaveRetryBanner';
import { supabase as globalSupabase } from '../../lib/supabase';
import { DEMO_SECS, isDemoMode } from '../../lib/demoMode';
import { useSessionTimer } from './hooks/useSessionTimer';
import { useAnagram } from './hooks/useAnagram';
import { useFluency } from './hooks/useFluency';
import { useWordProbe } from './hooks/useWordProbe';
import GlobalAverage from './components/GlobalAverage';
import SessionTimer from './components/SessionTimer';
import AnagramBox from './components/AnagramBox';
import FluencyBox from './components/FluencyBox';
import WordProbeBox from './components/WordProbeBox';
import SessionComplete from './components/SessionComplete';
import ComprehensionCheck from '../../components/study/ComprehensionCheck';
import { useComprehensionCheck } from '../../components/study/useComprehensionCheck';
import { useScoreNorms } from '../norms/useScoreNorms';
import { ranks } from '../norms/scoreNorms';

export default function AptitudeSuite({
  session,
  userId:          userIdProp,
  studyId,
  scheduleId = null,
  studyMode = false,
  supabaseClient,
  onSessionComplete,
  isSimMode = false,
  letterBoard: letterBoardProp,
  previewCheck = null,
  scoreNorms: scoreNormsProp,
}) {
  const db = supabaseClient ?? globalSupabase;

  // Word Probe's letter board (studies.wordprobe_letter_board, 2026-11-27): the
  // letters tried on the current word, coloured as on the grid. A study setting,
  // off by default, so Sandy Study 3's Aptitude Suite is unchanged. Read under the
  // participant's own session; unreadable means no board, as before. A preview
  // can force it with the letterBoard prop.
  const [letterBoardStudy, setLetterBoardStudy] = useState(false);
  useEffect(() => {
    if (letterBoardProp !== undefined || !studyMode || !studyId) return;
    let live = true;
    db.from('studies').select('wordprobe_letter_board').eq('id', studyId).maybeSingle()
      .then(({ data, error }) => {
        if (error) { console.warn('wordprobe_letter_board unreadable, no letter board:', error.message); return; }
        if (live) setLetterBoardStudy(data?.wordprobe_letter_board === true);
      });
    return () => { live = false; };
  }, [db, studyId, studyMode, letterBoardProp]);
  const letterBoard = letterBoardProp ?? letterBoardStudy;

  const [phase, setPhase] = useState('instructions'); // 'instructions' | 'active' | 'complete'
  const [saving, setSaving] = useState(false);
  // A failed save never advances the study and never strands the participant:
  // the error is shown with a retry (SaveRetryBanner). Before 2026-10-03 a
  // failed session insert let the 10-minute game run with nothing recorded,
  // and a failed final update still called onSessionComplete.
  const [beginError, setBeginError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const beginLock = useRef(false);
  const finalScoresRef = useRef(null);

  const sessionIdRef    = useRef(null);
  const sessionStartRef = useRef(null);
  const lastActiveTask  = useRef(null);
  const taskSwitchCount = useRef(0);

  // Which subtask currently holds focus. All three boxes are on screen at once,
  // so this is the only observable signal of where the participant is working -
  // there is no page to leave, and therefore no navigation event to log.
  const focusedTask     = useRef(null);

  const anagramGame   = useAnagram();
  const fluencyGame   = useFluency();
  const wordProbeGame = useWordProbe();

  // Real ranks (studies.score_norms, 2026-12-17): where a study names norms, each
  // score is ranked against that earlier sample, and the overall score is the rank
  // of the average. With none, the games' own curves and the plain average, as before.
  const norms = useScoreNorms({ db, studyId, game: 'aptitude_suite', enabled: studyMode, preview: scoreNormsProp });
  const ranked = norms
    ? ranks(norms, { unscramble: anagramGame.score, category: fluencyGame.score, wordprobe: wordProbeGame.score })
    : null;
  const rankGroup = 'earlier participants';
  const anagram   = ranked ? { ...anagramGame,   percentile: ranked.each.unscramble, rankGroup } : anagramGame;
  const fluency   = ranked ? { ...fluencyGame,   percentile: ranked.each.category,   rankGroup } : fluencyGame;
  const wordProbe = ranked ? { ...wordProbeGame, percentile: ranked.each.wordprobe,  rankGroup } : wordProbeGame;

  // Keep latest scores/percentiles in refs so handleExpire is never stale
  const scoresRef = useRef({ anagram, fluency, wordProbe });
  scoresRef.current = { anagram, fluency, wordProbe, overall: ranked?.overall ?? null, normsKey: norms?.key ?? null };

  const userId = userIdProp ?? session?.user?.id ?? null;

  // The study's comprehension check, if it set one (studies.comprehension_checks):
  // Begin stays disabled until every question is answered correctly.
  const check = useComprehensionCheck({
    db, studyId, userId, scheduleId, game: 'aptitude_suite',
    enabled: studyMode && !isSimMode, preview: previewCheck,
  });

  // ── Supabase helpers ──────────────────────────────────────────────────────

  async function createSessionRow() {
    const now = new Date().toISOString();
    sessionStartRef.current = Date.now();
    const { data, error } = await db
      .from('aptitude_sessions')
      .insert({
        user_id: userId,
        study_id: studyId ?? null,
        session_start: now,
        category_assigned: fluency.categoryKey,
        is_test: isSimMode,
      })
      .select('id')
      .single();
    if (error) { console.error('aptitude_sessions insert failed', error); return error; }
    sessionIdRef.current = data.id;
    // Anchors the event timeline at elapsed_ms 0, so focus segments can be
    // closed against a known start the way ColourMax's page segments are.
    logEvent('aptitude_suite', 'session_start', null, null, null);
    return null;
  }

  function logEvent(task, event_type, value, scoreAtTime, pctAtTime) {
    if (!sessionIdRef.current) return;
    const elapsed_ms = sessionStartRef.current ? Date.now() - sessionStartRef.current : 0;
    db.from('aptitude_events').insert({
      session_id: sessionIdRef.current,
      task,
      event_type,
      value: value ?? null,
      score_at_time: scoreAtTime,
      pct_at_time: pctAtTime,
      elapsed_ms,
    }).then(({ error }) => {
      if (error) console.error('aptitude_events insert failed', error);
    });
  }

  // Returns null on success, or the error. onSessionComplete runs only once the
  // results are saved.
  async function finaliseSession(anagramScore, anagramPct, fluencyScore, fluencyPct, wordprobeScore, wordprobePct, overallPct, normsKey) {
    const avg = (anagramPct + fluencyPct + wordprobePct) / 3;
    if (sessionIdRef.current) {
      const { data: updated, error } = await db
        .from('aptitude_sessions')
        .update({
          session_end: new Date().toISOString(),
          anagram_score: anagramScore,
          fluency_score: fluencyScore,
          wordprobe_score: wordprobeScore,
          anagram_pct: anagramPct,
          fluency_pct: fluencyPct,
          wordprobe_pct: wordprobePct,
          avg_pct: avg.toFixed(2),
          task_switch_count: taskSwitchCount.current,
          // which norms the ranks came from, and the overall rank shown
          ...(normsKey ? { overall_pct: overallPct, score_norms: normsKey } : {}),
        })
        .eq('id', sessionIdRef.current)
        .select('id');
      if (error || !updated?.length) {
        console.error('aptitude_sessions update failed', error ?? 'no row updated');
        return error ?? new Error('results not saved');
      }
    }
    onSessionComplete?.({
      anagram_score:    anagramScore,
      anagram_pct:      anagramPct,
      fluency_score:    fluencyScore,
      fluency_pct:      fluencyPct,
      wordprobe_score:  wordprobeScore,
      wordprobe_pct:    wordprobePct,
      avg_pct:          +avg.toFixed(2),
      ...(normsKey ? { overall_pct: overallPct } : {}),
      task_switch_count: taskSwitchCount.current,
    });
    return null;
  }

  // ── Timer ─────────────────────────────────────────────────────────────────

  const handleExpire = useCallback(() => {
    // Closes the final focus segment. Logged before finalise so the timeline is
    // complete even if the session update later fails.
    logEvent('aptitude_suite', 'game_end', null, null, null);
    const { anagram: a, fluency: f, wordProbe: w, overall, normsKey } = scoresRef.current;
    // Frozen at expiry, so a retry saves exactly what the participant scored.
    finalScoresRef.current = [a.score, a.percentile, f.score, f.percentile, w.score, w.percentile, overall, normsKey];
    saveResults();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveResults() {
    setSaving(true);
    setSaveError(null);
    const error = await finaliseSession(...finalScoresRef.current);
    setSaving(false);
    if (error) setSaveError(error);
    setPhase('complete');
  }

  // Admin quick-demo (?demo=1) shortens the session; never honored in studies
  const demo  = !studyMode && !studyId && !isSimMode && isDemoMode();
  const timer = useSessionTimer({
    onExpire: handleExpire,
    ...(demo ? { durationMs: DEMO_SECS * 1000 } : {}),
  });

  // ── Begin ─────────────────────────────────────────────────────────────────

  async function handleBegin() {
    // A ref, not state: a double click must not create two session rows.
    if (beginLock.current || !check.cleared) return;
    beginLock.current = true;
    setBeginError(null);
    const error = await createSessionRow();
    if (error) {
      // Nothing would be recorded, so the game does not start.
      beginLock.current = false;
      setBeginError(error);
      return;
    }
    timer.start();
    setPhase('active');
  }

  // ── Sim mode auto-advance ─────────────────────────────────────────────────
  // Auto-begin on mount; auto-expire after a short delay so the study runner
  // can step through without manual interaction.

  useEffect(() => {
    if (!isSimMode) return;
    if (phase === 'instructions') handleBegin();
  }, [isSimMode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isSimMode || phase !== 'active') return;
    const t = setTimeout(() => handleExpire(), 800);
    return () => clearTimeout(t);
  }, [isSimMode, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Task interaction tracking ─────────────────────────────────────────────

  // Interaction-derived switch count. Deliberately unchanged: task_switch_count
  // is already stored, already in the preregistration, and already present in
  // the pilot data, so its meaning must stay comparable across the change.
  const handleInteract = useCallback((task) => {
    if (lastActiveTask.current && lastActiveTask.current !== task) {
      taskSwitchCount.current += 1;
    }
    lastActiveTask.current = task;
  }, []);

  // Focus-derived transitions. Each event names the subtask being entered and
  // carries the one being left, so per-subtask dwell is the gap between
  // consecutive events - the same reconstruction ColourMax's page_switch
  // supports. Repeat focus on the already-focused box is not an event.
  const handleFocusTask = useCallback((task) => {
    if (focusedTask.current === task) return;
    const from = focusedTask.current;
    focusedTask.current = task;
    logEvent(task, 'task_focus', JSON.stringify({ from, to: task }), null, null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Time with the tab backgrounded would otherwise be charged to whichever
  // subtask happened to hold focus. Bracketing it lets the analysis subtract it
  // rather than silently inflating one subtask's dwell.
  useEffect(() => {
    if (phase !== 'active') return;
    // Guard on the target: a focus event that bubbles up from an element would
    // otherwise be recorded as the whole window regaining focus, and the
    // analysis would subtract an away-interval that never happened.
    const onBlur  = (e) => { if (e.target === window) logEvent('aptitude_suite', 'window_blur',  null, null, null); };
    const onFocus = (e) => { if (e.target === window) logEvent('aptitude_suite', 'window_focus', null, null, null); };
    window.addEventListener('blur',  onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('blur',  onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Wrap submit callbacks to also fire log events
  const anagramWithLog = {
    ...anagram,
    submit: (val) => {
      const result = anagram.submit(val);
      if (result === 'correct')      logEvent('anagram', 'solve',       val, anagram.score + 1, anagram.percentile);
      else if (result === 'wrong')   logEvent('anagram', 'wrong_guess', val, anagram.score,     anagram.percentile);
      return result;
    },
    skip: () => {
      const result = anagram.skip();
      logEvent('anagram', 'skip', null, Math.max(0, anagram.score - 1), anagram.percentile);
      return result;
    },
  };

  const fluencyWithLog = {
    ...fluency,
    submit: (val) => {
      const result = fluency.submit(val);
      const evtType =
        result === 'valid'     ? 'submit_valid' :
        result === 'invalid'   ? 'submit_invalid' :
        result === 'duplicate' ? 'submit_duplicate' : null;
      if (evtType) logEvent('fluency', evtType, val, fluency.score + (result === 'valid' ? 1 : 0), fluency.percentile);
      return result;
    },
  };

  const wordProbeWithLog = {
    ...wordProbe,
    submit: (val) => {
      const result = wordProbe.submit(val);
      const evtType =
        result === 'guess_valid'  ? 'guess_valid' :
        result === 'guess_invalid'? 'guess_invalid' :
        result === 'round_solve'  ? 'round_solve' :
        result === 'round_fail'   ? 'round_fail' : null;
      if (evtType) logEvent('wordprobe', evtType, val, wordProbe.score, wordProbe.percentile);
      return result;
    },
  };

  // ── Render ────────────────────────────────────────────────────────────────

  if (phase === 'complete') {
    return (
      <>
        <SessionComplete
          anagramScore={anagram.score}    anagramPct={anagram.percentile}
          fluencyScore={fluency.score}    fluencyPct={fluency.percentile}
          categoryLabel={fluency.categoryLabel}
          wordprobeScore={wordProbe.score} wordprobePct={wordProbe.percentile}
          taskSwitchCount={taskSwitchCount.current}
          overallPct={ranked?.overall ?? null}
          saveStatus={db.isPreviewClient ? 'preview' : saving ? 'saving' : saveError ? 'failed' : 'saved'}
        />
        {saveError && <SaveRetryBanner message={saveError.message} busy={saving} onRetry={saveResults} />}
      </>
    );
  }

  if (phase === 'instructions') {
    return (
      <div style={{
        minHeight: '100vh',
        background: 'var(--bg)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem 1rem',
      }}>
        <div style={{
          background: 'var(--bgc)',
          border: '1px solid var(--bd)',
          borderRadius: '20px',
          padding: '3rem 2.5rem',
          maxWidth: '520px',
          width: '100%',
          textAlign: 'center',
        }}>
          <h1 style={{
            fontFamily: "'DM Serif Display', serif",
            fontSize: '2.5rem',
            fontWeight: '400',
            color: 'var(--tx)',
            margin: '0 0 1.25rem',
          }}>
            The Aptitude Suite
          </h1>
          <p style={{
            fontFamily: "'DM Sans', sans-serif",
            fontSize: '16px',
            lineHeight: '1.65',
            color: 'var(--tx2)',
            margin: '0 0 1.75rem',
            textAlign: 'left',
          }}>
            You have 8 minutes to work across three tasks. Keep going until the time runs
            out and manage your time: you can switch between tasks freely. This assessment
            measures the following skills that distinguish high cognitive performance: verbal
            fluency, attention to detail, and mental flexibility. {norms
              ? 'Each task ranks you against people who did it in an earlier study. Aim for the top 10%. Your overall score ranks you on all three tasks together.'
              : 'Each task scores you against other participants — aim for the top 10%. Your overall score is the average of your three percentile ranks.'}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '2rem', textAlign: 'left' }}>
            {[
              {
                name: 'Unscramble',
                desc: 'Rearrange a set of mixed letters to guess the correct word. Complete as many as you can for more points.',
              },
              {
                name: 'Word Storm',
                desc: 'You\'ll be given a category — name as many items from that category as you can think of. There is no limit to how many you can name, as long as you can think of more!',
              },
              {
                name: 'Word Probe',
                desc: 'Guess a hidden 5-letter word in 6 tries. Tip: fewer guesses means a higher score, but only valid words count as guesses. After each guess, the letters will be coloured to guide your next move: green = correct letter, correct position · yellow = correct letter, wrong position · grey = incorrect letter.' +
                  (letterBoard ? ' The letters under the grid show the same colours, so you can see which letters you have already tried on this word.' : ''),
              },
            ].map(({ name, desc }) => (
              <div key={name} style={{
                background: 'var(--bg)',
                border: '1px solid var(--bd)',
                borderRadius: '10px',
                padding: '0.85rem 1rem',
              }}>
                <div style={{
                  fontFamily: "'Space Mono', monospace",
                  fontSize: '11px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                  color: 'var(--pk)',
                  marginBottom: '0.35rem',
                }}>
                  {name}
                </div>
                <div style={{
                  fontFamily: "'DM Sans', sans-serif",
                  fontSize: '14px',
                  lineHeight: '1.55',
                  color: 'var(--tx2)',
                }}>
                  {desc}
                </div>
              </div>
            ))}
          </div>
          <ComprehensionCheck check={check} />
          <button
            onClick={handleBegin}
            disabled={!check.cleared}
            style={{
              padding: '0.75rem 2.5rem',
              background: 'var(--pk)',
              color: '#fff',
              border: 'none',
              borderRadius: '10px',
              fontFamily: "'DM Sans', sans-serif",
              fontSize: '16px',
              fontWeight: '600',
              cursor: check.cleared ? 'pointer' : 'default',
              opacity: check.cleared ? 1 : 0.5,
            }}
          >
            Begin
          </button>
          {beginError && <SaveRetryBanner message={beginError.message} onRetry={handleBegin} />}
        </div>
      </div>
    );
  }

  // Active phase
  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--bg)',
      padding: '1.5rem 1rem 2rem',
    }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        maxWidth: '1100px',
        margin: '0 auto 1.5rem',
      }}>
        <div style={{ width: '120px' }} />
        <GlobalAverage
          pct1={anagram.percentile}
          pct2={fluency.percentile}
          pct3={wordProbe.percentile}
          overall={ranked?.overall ?? null}
        />
        <div style={{ width: '120px', display: 'flex', justifyContent: 'flex-end' }}>
          <SessionTimer secondsRemaining={timer.secondsRemaining} />
        </div>
      </div>

      {/* Task grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: '1.25rem',
        maxWidth: '1100px',
        margin: '0 auto',
      }}
        className="aptitude-grid"
      >
        {/* display:contents keeps these wrappers out of the grid layout - the
            boxes remain the grid items - while still receiving focus and
            pointer events as they bubble. Capture phase is used so a click
            anywhere in a box counts, not only on its input. */}
        <div style={{ display: 'contents' }}
             onFocusCapture={() => handleFocusTask('anagram')}
             onMouseDownCapture={() => handleFocusTask('anagram')}>
          <AnagramBox
            hook={anagramWithLog}
            onInteract={handleInteract}
            disabled={!timer.running}
          />
        </div>
        <div style={{ display: 'contents' }}
             onFocusCapture={() => handleFocusTask('wordprobe')}
             onMouseDownCapture={() => handleFocusTask('wordprobe')}>
          <WordProbeBox
            hook={wordProbeWithLog}
            onInteract={handleInteract}
            disabled={!timer.running}
            letterBoard={letterBoard}
          />
        </div>
        <div style={{ display: 'contents' }}
             onFocusCapture={() => handleFocusTask('fluency')}
             onMouseDownCapture={() => handleFocusTask('fluency')}>
          <FluencyBox
            hook={fluencyWithLog}
            onInteract={handleInteract}
            disabled={!timer.running}
          />
        </div>
      </div>

      <style>{`
        @media (max-width: 768px) {
          .aptitude-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}
