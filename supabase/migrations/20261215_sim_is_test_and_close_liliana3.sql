-- Simulated enrollments are test data; Liliana Study 3 closes (Norm, 2026-12-15).
--
-- 1. SIM_ ENROLLMENTS. The admin "Simulate" button (EnrollmentPanel
--    startSimulation) inserts a real study_enrollments row -- profile = the
--    signed-in staff account, external_id SIM_<epoch ms>, consent stamped now --
--    and never set is_test. 20260818_test_participant_flag caught the SIM_ rows
--    that existed on Liliana Study 3 then; nine created since, across six
--    studies, export as real participants. One of them (Liliana Study 3 --
--    Paid, 2026-12-08, from the lab account) is status completed with a
--    completed session, so Liliana's scripts would count it as a participant.
--    Norm, 2026-12-15: mark them is_test. The button now sets the flag, and the
--    trigger below sets it for any SIM_ insert, so an old cached bundle cannot
--    reintroduce the defect.
--
-- 2. CLOSE LILIANA STUDY 3 (both routes). Data collection ended 2026-12-12
--    (last real session); the analysis plan is in the Liliana Shared Drive,
--    Study3/Data/Analysis plan. The paid route still accepted sign-ups (one
--    registration on 2026-12-14, never consented) and 52 rows were still
--    pending or open. CLAUDE.md "Disabling a study" procedure, after a backup.
--    Norm, 2026-12-15.
--
-- Backups go to schema `backup` (not exposed through the Data API), so each
-- change can be reversed row by row.

CREATE SCHEMA IF NOT EXISTS backup;
REVOKE ALL ON SCHEMA backup FROM anon, authenticated;

-- ── Backups ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS backup.sim_enrollments_20261215 AS
SELECT id, study_id, external_id, status, is_test, now() AS backed_up_at
  FROM public.study_enrollments
 WHERE external_id LIKE 'SIM\_%' AND is_test = false;

CREATE TABLE IF NOT EXISTS backup.liliana3_close_studies_20261215 AS
SELECT id, name, active, allow_external_enrollment, reminders_enabled, now() AS backed_up_at
  FROM public.studies
 WHERE id IN ('958150a9-7821-4daf-8d83-e9325369d91d', 'ee542d3b-c0da-4a5f-ac34-6b981f153298');

CREATE TABLE IF NOT EXISTS backup.liliana3_close_schedule_20261215 AS
SELECT id, study_id, participant_id, study_session_id, study_day, scheduled_date, status, now() AS backed_up_at
  FROM public.participant_schedule
 WHERE study_id IN ('958150a9-7821-4daf-8d83-e9325369d91d', 'ee542d3b-c0da-4a5f-ac34-6b981f153298')
   AND completed_at IS NULL
   AND status NOT IN ('missed', 'blocked');

CREATE TABLE IF NOT EXISTS backup.liliana3_close_links_20261215 AS
SELECT id, study_id, status, ended_reason, ended_at, now() AS backed_up_at
  FROM public.participant_links
 WHERE study_id IN ('958150a9-7821-4daf-8d83-e9325369d91d', 'ee542d3b-c0da-4a5f-ac34-6b981f153298')
   AND status = 'active';

-- ── 1. SIM_ enrollments → is_test ───────────────────────────────────────────
DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM public.study_enrollments
   WHERE external_id LIKE 'SIM\_%' AND is_test = false;
  IF v_n NOT IN (0, 9) THEN
    RAISE EXCEPTION 'SIM_ is_test: expected 9 unflagged, found % -- inspect before proceeding', v_n;
  END IF;
  UPDATE public.study_enrollments SET is_test = true
   WHERE external_id LIKE 'SIM\_%' AND is_test = false;
  RAISE NOTICE 'SIM_ is_test: % flagged', v_n;
END $$;

CREATE OR REPLACE FUNCTION public.sim_enrollment_is_test()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- SIM_<epoch ms> is the Simulate button's id; no recruitment route issues it.
  IF NEW.external_id LIKE 'SIM\_%' THEN
    NEW.is_test := true;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sim_enrollment_is_test_trg ON public.study_enrollments;
CREATE TRIGGER sim_enrollment_is_test_trg
  BEFORE INSERT OR UPDATE OF external_id ON public.study_enrollments
  FOR EACH ROW EXECUTE FUNCTION public.sim_enrollment_is_test();

-- ── 2. Close Liliana Study 3, both routes ───────────────────────────────────
UPDATE public.studies
   SET active = false, allow_external_enrollment = false, reminders_enabled = false
 WHERE id IN ('958150a9-7821-4daf-8d83-e9325369d91d', 'ee542d3b-c0da-4a5f-ac34-6b981f153298');

UPDATE public.participant_schedule SET status = 'missed'
 WHERE study_id IN ('958150a9-7821-4daf-8d83-e9325369d91d', 'ee542d3b-c0da-4a5f-ac34-6b981f153298')
   AND completed_at IS NULL
   AND status NOT IN ('missed', 'blocked');

UPDATE public.participant_links
   SET status = 'expired', ended_reason = 'admin_revoked', ended_at = now()
 WHERE study_id IN ('958150a9-7821-4daf-8d83-e9325369d91d', 'ee542d3b-c0da-4a5f-ac34-6b981f153298')
   AND status = 'active';
