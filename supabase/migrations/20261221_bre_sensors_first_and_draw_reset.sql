-- Breath Attention: sensors right after consent, and the randomization sequence starts at draw 0 for real
-- participants. Both Norm's decisions at the first lab session, 2026-12-21 ("yes reset and move sensors").
--
-- 1. The sensor step (RA hold, marker connect, count test, sync marker 1) moves from step 12 of 18, after the
--    questionnaires, to step 1, straight after consent and before Screen 1 ("First, you will answer two short
--    questionnaires…", whose wording still leads into the GAD-7). The ECG and belt then settle for about ten
--    minutes before the 3-min resting baseline, instead of the baseline starting the moment they go on. The
--    baseline still follows the SFS directly. The marker connection lives in sessionMarkerBus() for the tab, so
--    it carries through the questionnaires; a reload still holds the baseline for a reconnect. Within the REB
--    approval: Norm, Dec 20, small modifications like this need no amendment.
--
-- 2. The six draws already taken from the two cell sequences (cell_main 0-2, cell_neutral 0-2) all belong to
--    test enrollments (Nov 23 dry run, Maya's Dec 1 link, a Dec 4 simulation). They become draw_index NULL,
--    which is what 20261221_lab_enrollment_links.sql now gives every test participant, so the first real
--    participant takes draw 0. Withdrawing the test enrollments would not have done this: draw_assignment
--    numbers from max(draw_index) whatever the enrollment's status. The assignments themselves are kept.

DO $$
DECLARE
  v_tpl    uuid := '31af220c-e230-4648-b785-982c16928de0';   -- BreathAttention_ER_single_session
  v_sensor uuid := '4dd0f2f6-9f8f-4fc7-b4c2-6ea6d4205296';   -- "Sensor set-up (RA hold)"
  v_study  uuid := 'a227145d-a66b-4053-be1f-169c825081ab';
  v_n      int;
BEGIN
  -- ── 1. reorder ──
  IF (SELECT order_index FROM session_template_nodes WHERE id = v_sensor AND session_template_id = v_tpl) = 11 THEN
    UPDATE session_template_nodes SET order_index = order_index + 1
     WHERE session_template_id = v_tpl AND order_index BETWEEN 0 AND 10;
    UPDATE session_template_nodes SET order_index = 0 WHERE id = v_sensor;
  ELSIF (SELECT order_index FROM session_template_nodes WHERE id = v_sensor AND session_template_id = v_tpl) <> 0 THEN
    RAISE EXCEPTION 'sensor step is not where this migration expects it; nothing changed';
  END IF;

  SELECT count(*) INTO v_n FROM (
    SELECT order_index FROM session_template_nodes WHERE session_template_id = v_tpl
    GROUP BY order_index HAVING count(*) > 1) d;
  IF v_n > 0 THEN RAISE EXCEPTION 'duplicate step positions after reorder'; END IF;

  -- ── 2. draw reset, test enrollments only ──
  IF EXISTS (
    SELECT 1 FROM participant_assignments a
     WHERE a.study_id = v_study AND a.draw_index IS NOT NULL
       AND EXISTS (SELECT 1 FROM study_enrollments e
                    WHERE e.study_id = v_study AND e.profile_id = a.participant_id AND e.is_test IS NOT TRUE)) THEN
    RAISE EXCEPTION 'a non-test participant holds a sequenced draw; not resetting';
  END IF;

  UPDATE participant_assignments SET draw_index = NULL
   WHERE study_id = v_study AND draw_index IS NOT NULL;
END $$;
