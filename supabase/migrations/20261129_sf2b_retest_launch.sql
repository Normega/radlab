-- Launch of the Sense Foraging Study 2b follow-up (retest) session, registered osf.io/cjgv8.
-- Applied 2026-11-29 on Norm's go. Source: sense-foraging-scale study2b/retest/platform/launch_sf2b_retest.sql.
--
-- Preconditions (all held when applied): 20261123_sf2b_retest_session.sql applied and auto-enroll v41
-- (multi-session routing, 6a) deployed from main; the SessionEntry/renderer arm-step changes live on
-- radlab.zone; the dry run (365bf0af-...) reviewed by Norm and retired; the Prolific retest posting
-- exists (Custom Allowlist of 400, same join URL as 2b's).
--
-- The completion URL is unchanged: Prolific copied 2b's code (cc=C1JE3XY5) into the retest posting and
-- locks it. Prolific scopes submissions per posting, and the two sessions are separate schedule rows,
-- so the shared code does not mix them. No 2b entry session can be completed after the cap (723), so
-- only the retest session can be reached. reminders_enabled stays false: nothing is emailed.
-- Close with study2b/retest/platform/close_sf2b_retest.sql (6 Dec, or at 320 completions).

BEGIN;

DO $$
BEGIN
  IF (SELECT count(*) FROM study_sessions WHERE study_id = '1864d663-d01c-5d82-91f0-3047462470c3') <> 2 THEN
    RAISE EXCEPTION 'Study 2b does not have its two sessions';
  END IF;
  IF (SELECT baseline_cap FROM studies WHERE id = '1864d663-d01c-5d82-91f0-3047462470c3') IS DISTINCT FROM 723
     OR public.study_baselines_completed('1864d663-d01c-5d82-91f0-3047462470c3') <> 723 THEN
    RAISE EXCEPTION 'Study 2b cap or completed count is not 723';
  END IF;
  IF now() < '2026-11-29 00:00:00+00' THEN
    RAISE EXCEPTION 'too early: the main sample reaches day 14 on 29 Nov (UTC)';
  END IF;
END $$;

UPDATE public.studies
   SET active                    = true,
       allow_external_enrollment = true
 WHERE id = '1864d663-d01c-5d82-91f0-3047462470c3'
   AND completion_redirect_url = 'https://app.prolific.com/submissions/complete?cc=C1JE3XY5';

DO $$
BEGIN
  IF NOT (SELECT active AND allow_external_enrollment FROM studies WHERE id = '1864d663-d01c-5d82-91f0-3047462470c3') THEN
    RAISE EXCEPTION 'launch update did not apply (completion URL was not the 2b one?)';
  END IF;
END $$;

COMMIT;
