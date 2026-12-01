-- Breath Attention and Emotional Recovery: changes from Maya's test run (Dec 1, 2026), decided by Norm.
--
--   1. studies.min_age: the youngest age a study's consent allows. The shared student demographics step
--      (StudentDemographicsStep) offers ages from 17; with min_age set it starts there instead. NULL
--      (every other study) keeps the list exactly as it was. Breath Attention's consent requires 18+.
--   2. The Sense Foraging measure becomes the SFS-7 plus the item-8 candidates (N1, C3, N2) and U4,
--      after the introduction that defines the two modes, without the vignettes. It replaces the SF-20.
--      `bre-sfs-intro` is a copy of the Study 2b retest introduction (sf2b-retest-intro), so neither
--      study's copy can change the other's.
--   3. The session runs the introduction and the scale where the SF-20 was (node 8); later nodes move
--      down one. No real participant has started (test participants only; REB approval pending, O7).

-- 1 -- min_age --------------------------------------------------------------------------------------
ALTER TABLE public.studies ADD COLUMN IF NOT EXISTS min_age smallint
  CHECK (min_age IS NULL OR min_age BETWEEN 16 AND 99);
COMMENT ON COLUMN public.studies.min_age IS
  'Youngest age the study''s consent allows; the student demographics step offers ages from here (from 17 when NULL). 20261201_bre_sfs_min_age.sql.';

UPDATE public.studies SET min_age = 18 WHERE id = 'a227145d-a66b-4053-be1f-169c825081ab';

-- 2 -- the introduction (a copy) and the scale -------------------------------------------------------
INSERT INTO public.questionnaires (slug, name, definition)
SELECT 'bre-sfs-intro', q.name,
       jsonb_build_object(
         'slug',               'bre-sfs-intro',
         'name',               q.definition -> 'name',
         'questionnaire_type', 'composable',
         'instructions',       q.definition -> 'instructions',
         'pages',              q.definition -> 'pages',
         'source', jsonb_build_object(
           'from_slug', 'sf2b-retest-intro',
           'note', 'The Study 2b retest introduction (no vignettes), copied unchanged for Breath Attention. Collects nothing; "Begin" finishes the step.'))
  FROM public.questionnaires q
 WHERE q.slug = 'sf2b-retest-intro'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.questionnaires (slug, name, definition)
VALUES ('bre-sfs', 'How you pay attention', $json${"slug": "bre-sfs", "name": "How you pay attention", "questionnaire_type": "composable", "instructions": "In general, how much do you agree with each statement? There are no right or wrong answers.", "items": [{"id": "bre_sfs_01", "role": "sfs7", "source": "SFS-7 item 1", "reverse_keyed": false, "prior_id": "sf2b_01"}, {"id": "bre_sfs_02", "role": "sfs7", "source": "SFS-7 item 2", "reverse_keyed": true, "prior_id": "sf2b_02"}, {"id": "bre_sfs_03", "role": "sfs7", "source": "SFS-7 item 3", "reverse_keyed": false, "prior_id": "sf2b_03"}, {"id": "bre_sfs_04", "role": "sfs7", "source": "SFS-7 item 4", "reverse_keyed": false, "prior_id": "sf2b_04"}, {"id": "bre_sfs_05", "role": "sfs7", "source": "SFS-7 item 5", "reverse_keyed": false, "prior_id": "sf2b_06"}, {"id": "bre_sfs_06", "role": "sfs7", "source": "SFS-7 item 6", "reverse_keyed": true, "prior_id": "sf2b_09"}, {"id": "bre_sfs_07", "role": "sfs7", "source": "SFS-7 item 7", "reverse_keyed": false, "prior_id": "sf2b_10"}, {"id": "bre_sfs_n1", "role": "candidate", "source": "N1 (item-8 candidate, recommended)", "reverse_keyed": true}, {"id": "bre_sfs_c3", "role": "candidate", "source": "C3 (item-8 candidate, benchmark; verbatim from the Study 2b retest)", "reverse_keyed": true, "prior_id": "sfr_03"}, {"id": "bre_sfs_n2", "role": "candidate", "source": "N2 (item-8 candidate, optional)", "reverse_keyed": true}, {"id": "bre_sfs_u4", "role": "continuity", "source": "U4 (continuity: scores the original SFS-8; not a candidate)", "reverse_keyed": true, "prior_id": "sf2b_07"}], "pages": [{"id": "bre_sfs_p1", "components": [{"id": "bre_sfs_01", "type": "likert", "scale": [{"label": "Strongly disagree", "value": 1}, {"label": "Disagree", "value": 2}, {"label": "Mildly disagree", "value": 3}, {"label": "Mildly agree", "value": 4}, {"label": "Agree", "value": 5}, {"label": "Strongly agree", "value": 6}], "question": "As I go about my day, I notice the light, colours and sounds around me with interest", "required": true, "allow_pna": true}, {"id": "bre_sfs_02", "type": "likert", "scale": [{"label": "Strongly disagree", "value": 1}, {"label": "Disagree", "value": 2}, {"label": "Mildly disagree", "value": 3}, {"label": "Mildly agree", "value": 4}, {"label": "Agree", "value": 5}, {"label": "Strongly agree", "value": 6}], "question": "Moving into the sensing mode is a struggle for me", "required": true, "allow_pna": true}, {"id": "bre_sfs_n1", "type": "likert", "scale": [{"label": "Strongly disagree", "value": 1}, {"label": "Disagree", "value": 2}, {"label": "Mildly disagree", "value": 3}, {"label": "Mildly agree", "value": 4}, {"label": "Agree", "value": 5}, {"label": "Strongly agree", "value": 6}], "question": "How ordinary things smell, taste or feel holds little interest for me", "required": true, "allow_pna": true}, {"id": "bre_sfs_03", "type": "likert", "scale": [{"label": "Strongly disagree", "value": 1}, {"label": "Disagree", "value": 2}, {"label": "Mildly disagree", "value": 3}, {"label": "Mildly agree", "value": 4}, {"label": "Agree", "value": 5}, {"label": "Strongly agree", "value": 6}], "question": "I enjoy taking a moment just to notice how my body feels, like my breathing, the soles of my feet, or posture", "required": true, "allow_pna": true}, {"id": "bre_sfs_04", "type": "likert", "scale": [{"label": "Strongly disagree", "value": 1}, {"label": "Disagree", "value": 2}, {"label": "Mildly disagree", "value": 3}, {"label": "Mildly agree", "value": 4}, {"label": "Agree", "value": 5}, {"label": "Strongly agree", "value": 6}], "question": "I enjoy exploring the sights, sounds and textures of ordinary moments", "required": true, "allow_pna": true}, {"id": "bre_sfs_u4", "type": "likert", "scale": [{"label": "Strongly disagree", "value": 1}, {"label": "Disagree", "value": 2}, {"label": "Mildly disagree", "value": 3}, {"label": "Mildly agree", "value": 4}, {"label": "Agree", "value": 5}, {"label": "Strongly agree", "value": 6}], "question": "Even when I pause to take in what is around me, I react to stress the same way", "required": true, "allow_pna": true}, {"id": "bre_sfs_05", "type": "likert", "scale": [{"label": "Strongly disagree", "value": 1}, {"label": "Disagree", "value": 2}, {"label": "Mildly disagree", "value": 3}, {"label": "Mildly agree", "value": 4}, {"label": "Agree", "value": 5}, {"label": "Strongly agree", "value": 6}], "question": "Even in chores I have done many times, I notice sounds, smells or textures I had missed", "required": true, "allow_pna": true}, {"id": "bre_sfs_c3", "type": "likert", "scale": [{"label": "Strongly disagree", "value": 1}, {"label": "Disagree", "value": 2}, {"label": "Mildly disagree", "value": 3}, {"label": "Mildly agree", "value": 4}, {"label": "Agree", "value": 5}, {"label": "Strongly agree", "value": 6}], "question": "I find it dull to pay attention to how ordinary things smell, taste or feel", "required": true, "allow_pna": true}, {"id": "bre_sfs_06", "type": "likert", "scale": [{"label": "Strongly disagree", "value": 1}, {"label": "Disagree", "value": 2}, {"label": "Mildly disagree", "value": 3}, {"label": "Mildly agree", "value": 4}, {"label": "Agree", "value": 5}, {"label": "Strongly agree", "value": 6}], "question": "It never seems to be the right time to go into the sensing mode", "required": true, "allow_pna": true}, {"id": "bre_sfs_07", "type": "likert", "scale": [{"label": "Strongly disagree", "value": 1}, {"label": "Disagree", "value": 2}, {"label": "Mildly disagree", "value": 3}, {"label": "Mildly agree", "value": 4}, {"label": "Agree", "value": 5}, {"label": "Strongly agree", "value": 6}], "question": "During my day, I take a moment to explore what I can see, hear and touch", "required": true, "allow_pna": true}, {"id": "bre_sfs_n2", "type": "likert", "scale": [{"label": "Strongly disagree", "value": 1}, {"label": "Disagree", "value": 2}, {"label": "Mildly disagree", "value": 3}, {"label": "Mildly agree", "value": 4}, {"label": "Agree", "value": 5}, {"label": "Strongly agree", "value": 6}], "question": "I rarely stop to notice how ordinary things smell, taste or feel", "required": true, "allow_pna": true}]}], "scoring": {"method": "mean", "reverse": "7 - x", "reverse_items": ["bre_sfs_02", "bre_sfs_06", "bre_sfs_n1", "bre_sfs_c3", "bre_sfs_n2", "bre_sfs_u4"], "sfs7": ["bre_sfs_01", "bre_sfs_02", "bre_sfs_03", "bre_sfs_04", "bre_sfs_05", "bre_sfs_06", "bre_sfs_07"], "sfs8_original": ["bre_sfs_01", "bre_sfs_02", "bre_sfs_03", "bre_sfs_04", "bre_sfs_05", "bre_sfs_06", "bre_sfs_07", "bre_sfs_u4"], "candidates": ["bre_sfs_n1", "bre_sfs_c3", "bre_sfs_n2"], "note": "SFS-7 is the score. Each item-8 candidate (N1 recommended, C3 the benchmark, N2 optional) can be added to the SFS-7 to compare; U4 only lets the original SFS-8 be scored. Fixed order, the three smell/taste/feel candidates kept apart. \"Prefer not to answer\" is missing."}}$json$::jsonb)
ON CONFLICT (slug) DO NOTHING;

-- 3 -- the session: introduction + scale in place of the SF-20 ---------------------------------------
DO $$
DECLARE
  v_tmpl  constant uuid := '31af220c-e230-4648-b785-982c16928de0';
  v_sf20  uuid := (SELECT id FROM questionnaires WHERE slug = 'sf-short-20');
  v_intro uuid := (SELECT id FROM questionnaires WHERE slug = 'bre-sfs-intro');
  v_scale uuid := (SELECT id FROM questionnaires WHERE slug = 'bre-sfs');
BEGIN
  IF v_intro IS NULL OR v_scale IS NULL THEN RAISE EXCEPTION 'bre-sfs-intro or bre-sfs missing'; END IF;
  IF EXISTS (SELECT 1 FROM session_template_nodes WHERE session_template_id = v_tmpl AND questionnaire_id = v_scale) THEN
    RAISE NOTICE 'already applied'; RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM session_template_nodes
                  WHERE session_template_id = v_tmpl AND order_index = 8 AND questionnaire_id = v_sf20) THEN
    RAISE EXCEPTION 'node 8 is not the SF-20; refusing to reorder';
  END IF;
  UPDATE session_template_nodes SET order_index = order_index + 1
   WHERE session_template_id = v_tmpl AND order_index >= 9;
  UPDATE session_template_nodes SET questionnaire_id = v_intro, label = 'Sense Foraging: introduction (two modes)'
   WHERE session_template_id = v_tmpl AND order_index = 8;
  INSERT INTO session_template_nodes (session_template_id, order_index, questionnaire_id, label)
  VALUES (v_tmpl, 9, v_scale, 'Sense Foraging: SFS-7 + item-8 candidates');
  IF (SELECT count(*) FROM session_template_nodes WHERE session_template_id = v_tmpl) <> 17
     OR (SELECT count(DISTINCT order_index) FROM session_template_nodes WHERE session_template_id = v_tmpl) <> 17 THEN
    RAISE EXCEPTION 'the session does not have 17 distinct steps after the change';
  END IF;
END $$;
