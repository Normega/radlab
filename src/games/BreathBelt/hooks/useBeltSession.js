import { useRef, useCallback } from 'react';
import { supabase as globalSupabase } from '../../../lib/supabase';
import { dbWrite } from '../../../lib/dbWrite';

// `client` is the participant-authenticated Supabase client in a study session
// (so RLS auth.uid() = user_id is satisfied); falls back to the global client
// for normal self-serve play.
export function useBeltSession(userId, client) {
  const db = client ?? globalSupabase;
  const sessionIdRef        = useRef(null);
  const trialsRef           = useRef([]);
  const flushedCountRef     = useRef(0);   // how many of trialsRef have been written to Supabase
  const participantEidRef   = useRef(null); // participant_external_id set at startSession
  const studyIdRef          = useRef(null);
  // Which parts of the end-of-session save are done, so a retry sends only the
  // rest and nothing is written twice.
  const savedRef            = useRef({ accel: false, hr: false, session: false, closed: false });

  const createSession = useCallback(async () => {
    const { data, error } = await db
      .from('game_sessions')
      .insert({
        user_id:    userId,
        game_name:  'breath_belt',
        study_id:   studyIdRef.current,
        is_test:    false,
        started_at: new Date().toISOString(),
      })
      .select('id')
      .single();
    if (error) { console.error('belt session start:', error); return null; }
    sessionIdRef.current = data.id;
    return data.id;
  }, [userId, db]);

  const startSession = useCallback(async (studyId = null, externalId = null) => {
    studyIdRef.current        = studyId;
    participantEidRef.current = externalId ?? null;
    trialsRef.current         = [];
    flushedCountRef.current   = 0;
    savedRef.current          = { accel: false, hr: false, session: false, closed: false };
    return createSession();
  }, [createSession]);

  const recordTrial = useCallback((trialRow) => {
    trialsRef.current.push(trialRow);
  }, []);

  // Incrementally persist any not-yet-written trials. Call at phase boundaries
  // so a crash or timeout mid-session still leaves completed trials in Supabase.
  // INSERT-only (belt_trials has no UPDATE policy); the flushedCount cursor only
  // advances on success, so a failed flush is retried at the next checkpoint /
  // at endSession — and nothing is ever double-inserted.
  const flushTrials = useCallback(async () => {
    const sessionId = sessionIdRef.current;
    if (!sessionId) return;
    const pending = trialsRef.current.slice(flushedCountRef.current);
    if (!pending.length) return;
    const { error } = await db.from('belt_trials').insert(
      pending.map(t => ({ ...t, session_id: sessionId, user_id: userId, participant_external_id: participantEidRef.current }))
    );
    if (error) { console.error('belt_trials flush:', error); return; }
    flushedCountRef.current += pending.length;
  }, [userId, db]);

  // Returns { ok, failed }: `failed` names the parts that did not save. The caller
  // shows them and may call again with the same values (2026-12-23). It used to
  // return nothing, and the "All data saved" screen followed whatever happened.
  const endSession = useCallback(async ({
    calibState,
    questState,
    rawAccelRows,
    rawHRRows,
    sessionNumber,
    baselinePeriodMs,
    postBaselinePeriodMs,
    triggerDevice,
    participantExternalId,
    convergence,
    sessionStartEpochMs,
    phase2StartMs,
    phase2EndMs,
    phase3StartMs,
    phase3EndMs,
  }) => {
    // Prefer the value passed at endSession (most up-to-date); fall back to
    // what was set at startSession in case the caller doesn't re-pass it.
    const eid = participantExternalId ?? participantEidRef.current ?? null;
    if (!userId) return { ok: true, failed: [] };   // sim mode: nothing to save under
    // The row could not be made at the start (no connection then): make it now.
    const sessionId = sessionIdRef.current ?? await createSession();
    if (!sessionId) return { ok: false, failed: ['session'] };
    const saved = savedRef.current;

    // 1. Upload accel + HR as separate CSVs, mirroring the local backup naming.
    //    storage_path holds the base (no suffix); blobs land at base + '_accel.csv' / '_hr.csv'.
    const basePath  = `${userId}/${sessionId}`;
    const accelPath = `${basePath}_accel.csv`;
    const hrPath    = `${basePath}_hr.csv`;

    const upload = async (part, path, csv) => {
      if (saved[part]) return;
      const { error } = await db.storage.from('belt-sessions').upload(
        path, new Blob([csv], { type: 'text/csv' }), { upsert: true }
      );
      if (error) console.error(`belt ${part} storage upload:`, error);
      else saved[part] = true;
    };
    await Promise.all([
      upload('accel', accelPath, buildAccelCsv(rawAccelRows)),
      upload('hr',    hrPath,    buildHRCsv(rawHRRows)),
    ]);

    // 2. Insert belt_sessions row — calib metrics flattened from calibState JSON
    //    into the scalar columns added by belt_mlr_migration.sql.
    const { error: sessError } = saved.session ? { error: null } : await db.from('belt_sessions').insert({
      session_id:               sessionId,
      user_id:                  userId,
      participant_external_id:  eid,
      calib_state:              calibState,
      storage_path:             basePath,
      quest_state:              questState ?? null,
      session_number:           sessionNumber ?? 1,
      trigger_device:           triggerDevice || null,
      baseline_period_ms:       baselinePeriodMs ?? null,
      post_baseline_period_ms:  postBaselinePeriodMs ?? null,
      calib_model_label:        calibState?.modelLabel ?? null,
      calib_fit_r:              calibState?.fitR       ?? null,
      calib_lag_ms:             calibState?.lagMs      ?? null,
      thresh_faster_log10:      convergence?.faster != null ? Math.log10(convergence.faster.meanDeltaSec) : null,
      thresh_slower_log10:      convergence?.slower != null ? Math.log10(convergence.slower.meanDeltaSec) : null,
      thresh_sd_faster:         convergence?.faster?.sd ?? null,
      thresh_sd_slower:         convergence?.slower?.sd ?? null,
      session_start_epoch_ms:   sessionStartEpochMs ?? null,
      phase2_start_ms:          phase2StartMs ?? null,
      phase2_end_ms:            phase2EndMs   ?? null,
      phase3_start_ms:          phase3StartMs ?? null,
      phase3_end_ms:            phase3EndMs   ?? null,
    });
    if (sessError) console.error('belt_sessions insert:', sessError);
    else saved.session = true;

    // 3. Insert any belt_trials not already flushed at a phase boundary.
    const remaining = trialsRef.current.slice(flushedCountRef.current);
    if (remaining.length) {
      const { error: trialError } = await db.from('belt_trials').insert(
        remaining.map(t => ({ ...t, session_id: sessionId, user_id: userId, participant_external_id: eid }))
      );
      if (trialError) console.error('belt_trials insert:', trialError);
      else flushedCountRef.current += remaining.length;
    }

    // 4. Close game_sessions row
    if (!saved.closed) saved.closed = (await dbWrite(
      db.from('game_sessions')
        .update({ ended_at: new Date().toISOString() })
        .eq('id', sessionId)
        .select('id'),
      'game_sessions.ended_at', { expectRows: true },
    )).ok;

    const failed = [
      !saved.accel   && 'movement signal',
      !saved.hr      && 'heart rate',
      !saved.session && 'session summary',
      flushedCountRef.current < trialsRef.current.length && 'trials',
    ].filter(Boolean);
    // The end-time stamp alone is not data: it is logged, never a failed save.
    return { ok: failed.length === 0, failed };
  }, [userId, db, createSession]);

  return { sessionIdRef, startSession, recordTrial, flushTrials, endSession };
}

function fmtNum(v, digits = 4) {
  return (v == null || Number.isNaN(v)) ? '' : Number(v).toFixed(digits);
}

// Integer formatter for device_packet_us. fmtNum would render that value as
// "838000000000000.0000"; this blanks on NaN the same way pacer_radius does.
function fmtInt(v) {
  return (v == null || Number.isNaN(v)) ? '' : String(Math.trunc(v));
}

function buildAccelCsv(rows) {
  const header = 'phase,trial,packet_timestamp,sample_index,x,y,z,pacer_radius,device_packet_us';
  const body   = rows.map(r =>
    [r.phase, r.trial, r.packetTimestamp, r.sampleIndex,
     fmtNum(r.x), fmtNum(r.y), fmtNum(r.z), fmtNum(r.pacerRadius),
     fmtInt(r.devicePacketMicros)].join(',')
  ).join('\n');
  return `${header}\n${body}`;
}

function buildHRCsv(rows) {
  const header = 'phase,trial,timestamp,heart_rate,rr_intervals_1024,contact_status';
  const body   = rows.map(r =>
    [r.phase, r.trial, r.timestamp, r.heartRate,
     r.rrIntervals1024 ?? '', r.contactStatus ?? -1].join(',')
  ).join('\n');
  return `${header}\n${body}`;
}
