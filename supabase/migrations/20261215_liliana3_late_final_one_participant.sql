-- Late Final Assessment for one paid participant (Norm, 2026-12-15).
--
-- O-00FC3E3E43 completed all 12 Phase 2 sessions (last on 2026-12-11) but the
-- platform never scheduled their Final Assessment: no row exists, and the
-- check_schedule advance pass walked them on Dec 11 and 12 without creating
-- one or logging an error (cause still under investigation). Found by the blind
-- counts for the analysis plan, hours after 20261215_sim_is_test_and_close_liliana3
-- closed the study. Norm: "please send the late final!"
--
-- The gate is not bypassed. schedule_row_block_reason returns study_inactive for
-- every row of a closed study, so the paid study is reopened -- for this one
-- row -- and closed again once the link has expired or the final is done
-- (procedure in CLAUDE.md "Disabling a study"; restore open_join_slug then).
-- While it is open:
--   * open_join_slug is cleared, so open-join accepts no new sign-ups (it
--     looks studies up by slug); allow_external_enrollment stays false.
--   * every other row of the study is completed, missed or blocked, and every
--     link expired, so nothing else is due. reminders_enabled is on so this
--     final gets the study's usual reminders, which only ever go to active links.
--   * the simulated enrollment SIM_1796742363674 (is_test, Liliana's lab
--     account) is set withdrawn in SQL -- no email -- so the advance pass does
--     not walk it and mail the lab account. It was never a participant.
--
-- The row is dated today and its study_day is the calendar fact (baseline
-- 2026-11-15 = day 1, so 2026-12-15 = day 31), not the protocol day it should
-- have had (28): it is an out-of-window final (analysis plan D13/D18).

CREATE TABLE IF NOT EXISTS backup.liliana3_late_final_20261215 AS
SELECT id, open_join_slug, active, reminders_enabled, now() AS backed_up_at
  FROM public.studies WHERE id = 'ee542d3b-c0da-4a5f-ac34-6b981f153298';

UPDATE public.study_enrollments
   SET status = 'withdrawn',
       notes  = coalesce(notes || E'\n', '') || '2026-12-15: simulated enrollment (is_test) set withdrawn so the scheduler does not walk it while the study reopens for one late final. Not a participant.'
 WHERE id = '8f37700f-7f79-4ca8-aae5-722b387ab556' AND is_test AND external_id = 'SIM_1796742363674';

UPDATE public.studies
   SET active = true, reminders_enabled = true, open_join_slug = NULL
 WHERE id = 'ee542d3b-c0da-4a5f-ac34-6b981f153298';

INSERT INTO public.participant_schedule
  (participant_id, study_id, study_session_id, scheduled_date, send_time, status, study_day)
SELECT '75a2a1a0-99a5-49a4-9169-15fc30ff1911', 'ee542d3b-c0da-4a5f-ac34-6b981f153298',
       '5f3abfaa-a4c2-4182-a494-c8f197363367', DATE '2026-12-15', TIME '06:00', 'pending', 31
 WHERE NOT EXISTS (
   SELECT 1 FROM public.participant_schedule
    WHERE participant_id = '75a2a1a0-99a5-49a4-9169-15fc30ff1911'
      AND study_session_id = '5f3abfaa-a4c2-4182-a494-c8f197363367');

DO $$
DECLARE v_due int; v_reason text;
BEGIN
  -- Nothing else in the study may be due.
  SELECT count(*) INTO v_due FROM public.participant_schedule
   WHERE study_id = 'ee542d3b-c0da-4a5f-ac34-6b981f153298'
     AND completed_at IS NULL AND status NOT IN ('missed', 'blocked');
  IF v_due <> 1 THEN
    RAISE EXCEPTION 'late final: expected exactly 1 open row in the paid study, found %', v_due;
  END IF;
  SELECT public.schedule_row_block_reason(id) INTO v_reason FROM public.participant_schedule
   WHERE participant_id = '75a2a1a0-99a5-49a4-9169-15fc30ff1911'
     AND study_session_id = '5f3abfaa-a4c2-4182-a494-c8f197363367';
  IF v_reason IS NOT NULL THEN
    RAISE EXCEPTION 'late final: the gate is closed (%); nothing reopened', v_reason;
  END IF;
END $$;
