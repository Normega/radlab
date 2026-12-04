-- Study 4: the end-of-session rating screen (T6, step 27 counting from 1; order_index 26) no longer asks
-- "How motivated are you to do well in today's tasks?". Every task is over by then (Sandy's pilot
-- feedback; Norm, 2026-12-04). Motivation stays at T0 and T2, and in the past tense after each task.
-- This replaces decision D5's "at every time point" for T6 only; HS5 (exploratory) loses its T6 point.
--
-- A rating package has no per-step item filter, so T6 gets its own package: `s4_ratings` minus
-- `task_motivation`, items in the same order (stress, negative, positive, calm). The export names
-- these ratings by step (`vas_<scale>_d1_s26`) once the dev change to studyExport.js's repeat rule
-- reaches main; until then a one-off package's ratings export without the `_s26`.
-- Data only; guarded so it changes nothing unless step 27 is still the shared `s4_ratings` step.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.session_template_nodes n JOIN public.activities a ON a.id = n.activity_id
                  WHERE n.id = '2a0bae82-4c46-426f-8ae7-6ebe352622ff' AND n.order_index = 26
                    AND a.subcategory = 'vas_pkg_s4_ratings') THEN
    RAISE EXCEPTION 'Study 4 step 27 is not the s4_ratings step; not changed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.vas_packages
                  WHERE slug = 's4_ratings' AND items @> '[{"id": "1fdcd3f0-3497-441b-895d-8b0c6714c13a"}]') THEN
    RAISE EXCEPTION 's4_ratings no longer holds task_motivation; not changed';
  END IF;
END $$;

INSERT INTO public.vas_packages (slug, name, description, scale_ids, created_by, items)
SELECT 's4_ratings_end', 'Study 4 ratings at the end',
       'Sandy Study 4, end of session (T6): stress, emotionality, calm. No motivation item: every task is over.',
       '[]'::jsonb, p.created_by,
       (SELECT jsonb_agg(e ORDER BY o) FROM jsonb_array_elements(p.items) WITH ORDINALITY AS t(e, o)
         WHERE e->>'id' <> '1fdcd3f0-3497-441b-895d-8b0c6714c13a')
  FROM public.vas_packages p WHERE p.slug = 's4_ratings';

INSERT INTO public.activities (category, subcategory, label, description, estimated_minutes, is_active)
VALUES ('assessment', 'vas_pkg_s4_ratings_end', 'VAS Bundle – Study 4 ratings at the end',
        'Sandy Study 4: stress, emotionality, calm (0–100), at the end of the session.', 1, true);

UPDATE public.session_template_nodes
   SET activity_id = (SELECT id FROM public.activities WHERE subcategory = 'vas_pkg_s4_ratings_end'),
       label       = 'VAS Bundle – Study 4 ratings at the end'
 WHERE id = '2a0bae82-4c46-426f-8ae7-6ebe352622ff';

COMMIT;
