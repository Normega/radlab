-- Re-close Liliana Study 3 -- Paid after its one late Final Assessment.
--
-- 20261215_liliana3_late_final_one_participant reopened the study for a single
-- participant (O-00FC3E3E43). They completed it 2026-12-15 14:25 ET, 10 minutes
-- after the link went out. Nothing else was sent, opened or enrolled while the
-- study was open. Norm asked for both studies closed on 2026-12-15; this puts
-- the paid one back to that state and restores its join slug from the backup
-- (open-join refuses an inactive study, so the slug admits nobody).

DO $$
DECLARE v_open int;
BEGIN
  SELECT count(*) INTO v_open FROM public.participant_schedule
   WHERE study_id = 'ee542d3b-c0da-4a5f-ac34-6b981f153298'
     AND completed_at IS NULL AND status NOT IN ('missed', 'blocked');
  IF v_open <> 0 THEN
    RAISE EXCEPTION 're-close: expected 0 open rows in the paid study, found %', v_open;
  END IF;
END $$;

UPDATE public.studies s
   SET active = false, allow_external_enrollment = false, reminders_enabled = false,
       open_join_slug = b.open_join_slug
  FROM backup.liliana3_late_final_20261215 b
 WHERE s.id = b.id AND s.id = 'ee542d3b-c0da-4a5f-ac34-6b981f153298';

UPDATE public.participant_links
   SET status = 'expired', ended_reason = 'admin_revoked', ended_at = now()
 WHERE study_id = 'ee542d3b-c0da-4a5f-ac34-6b981f153298' AND status = 'active';
