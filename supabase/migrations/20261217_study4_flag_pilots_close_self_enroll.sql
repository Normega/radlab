-- Sandy Study 4: pilot enrollments are test data; self-enrollment off (Norm, 2026-12-17).
--
-- 1. The study's live consent form is an internal-pilot draft that tells the
--    student pilots "Your pilot data will be marked as test data and not
--    analysed". Seven pilot enrollments (2026-11-20 to 2026-12-04) were never
--    marked, so they would export as participants. Rows are kept; only the flag
--    changes.
-- 2. The study was active with allow_self_enrollment on, so anyone holding the
--    sign-up link could still join a study whose consent form is not approved.
--    `active` stays on, so lab-created links still work for testing.

BEGIN;

CREATE SCHEMA IF NOT EXISTS backup;
REVOKE ALL ON SCHEMA backup FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS backup.study4_pilot_enrollments_20261217 AS
SELECT id, study_id, status, is_test, now() AS backed_up_at
  FROM public.study_enrollments
 WHERE study_id = '0ba55341-0931-4ee3-9c44-f7d31af758da' AND is_test = false;

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM public.study_enrollments
   WHERE study_id = '0ba55341-0931-4ee3-9c44-f7d31af758da' AND is_test = false;
  -- 0 on a rerun. Any other number means someone new joined: look first.
  IF v_n NOT IN (0, 7) THEN
    RAISE EXCEPTION 'Study 4 pilots: expected 7 unflagged, found % -- inspect before proceeding', v_n;
  END IF;
  UPDATE public.study_enrollments SET is_test = true
   WHERE study_id = '0ba55341-0931-4ee3-9c44-f7d31af758da' AND is_test = false
     AND enrolled_at < '2026-12-05';
  UPDATE public.studies SET allow_self_enrollment = false
   WHERE id = '0ba55341-0931-4ee3-9c44-f7d31af758da';
END $$;

COMMIT;
