-- Close of the Sense Foraging Study 2b follow-up (retest) session, registered osf.io/cjgv8.
-- Applied 2026-11-29 on Norm's go, at 300 completions (Prolific places capped at 300 for budget; the
-- registration's 320 is a deviation noted on OSF). Source: sense-foraging-scale
-- study2b/retest/platform/close_sf2b_retest.sql. Per CLAUDE.md "Disabling a study", scoped to the
-- retest session so no 2b row is touched. Enrollments are not withdrawn.
-- Before: 300 completed retest rows, 3 unfinished (one an empty duplicate made by a double join
-- request 52 ms apart), 2 active links, all on retest rows; 0 open 2b rows.

BEGIN;

UPDATE public.studies SET active = false, allow_external_enrollment = false, reminders_enabled = false
 WHERE id = '1864d663-d01c-5d82-91f0-3047462470c3';

-- Rows already made for the retest session that can no longer be completed ('missed' is the status the
-- scheduler itself uses). 'blocked' rows (refused newcomers) keep their status.
UPDATE public.participant_schedule SET status = 'missed'
 WHERE study_id = '1864d663-d01c-5d82-91f0-3047462470c3'
   AND study_session_id = '8cadd1cd-06be-527a-b3d8-f651d9930832'
   AND completed_at IS NULL AND status NOT IN ('missed', 'blocked', 'completed');

-- A link already in someone's inbox still opens until it is expired.
UPDATE public.participant_links SET status = 'expired', ended_reason = 'admin_revoked', ended_at = now()
 WHERE study_id = '1864d663-d01c-5d82-91f0-3047462470c3' AND status = 'active'
   AND schedule_id IN (SELECT id FROM public.participant_schedule
                        WHERE study_session_id = '8cadd1cd-06be-527a-b3d8-f651d9930832');

COMMIT;
