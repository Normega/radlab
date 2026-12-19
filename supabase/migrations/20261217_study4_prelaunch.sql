-- APPLIED 2026-12-19. Sandy Study 4, before recruitment (Norm and Sandy, 2026-12-17). Schema only: no study row is
-- changed here, so every study behaves as before until its own columns are set.
--
--   1. studies.score_norms: which earlier sample the Aptitude Suite and ColourMax rank scores against
--      (src/games/norms/scoreNorms.js). NULL: the games' default curve, as now.
--   2. aptitude_sessions.overall_pct and .score_norms: the overall rank shown, and the norms it came from.
--      avg_pct keeps its meaning (the average of the ranks).
--   3. studies.excludes_study_ids and took_excluded_study(): auto-enroll refuses a new joiner who consented to one of
--      those studies (supabase/functions/_shared/priorStudy.ts).
--
-- ORDER: apply this BEFORE deploying auto-enroll, which selects excludes_study_ids for every study's joins. The games
-- read score_norms and tolerate its absence, and write the two session columns only when a study sets it.
-- Reversible: redeploy the earlier auto-enroll, then drop the function and the four columns.

BEGIN;

ALTER TABLE public.studies
  ADD COLUMN IF NOT EXISTS score_norms text CHECK (score_norms IS NULL OR score_norms ~ '^[a-z0-9_]+$'),
  ADD COLUMN IF NOT EXISTS excludes_study_ids uuid[];
COMMENT ON COLUMN public.studies.score_norms IS
  'Key in src/games/norms/scoreNorms.js: the Aptitude Suite and ColourMax rank scores against that earlier sample. NULL: the default curve.';
COMMENT ON COLUMN public.studies.excludes_study_ids IS
  'Studies whose consented, non-test participants may not join this one (auto-enroll, took_excluded_study).';

ALTER TABLE public.aptitude_sessions
  ADD COLUMN IF NOT EXISTS overall_pct numeric,
  ADD COLUMN IF NOT EXISTS score_norms text;
COMMENT ON COLUMN public.aptitude_sessions.overall_pct IS
  'The overall rank shown when score_norms is set: the rank of avg_pct among the norm sample. NULL: avg_pct was shown.';

-- Whether this platform id consented to a study that p_study_id excludes. Looks at ids stored on enrollments and at
-- ids kept apart in external_identities. On a match it also deletes the identity row auto-enroll has just made for
-- this study, unless an enrollment uses it.
CREATE OR REPLACE FUNCTION public.took_excluded_study(p_study_id uuid, p_external_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_prior uuid[];
  v_id    text := lower(btrim(p_external_id));
  v_took  boolean;
BEGIN
  SELECT excludes_study_ids INTO v_prior FROM studies WHERE id = p_study_id;
  IF v_prior IS NULL OR cardinality(v_prior) = 0 OR v_id IS NULL OR v_id = '' THEN RETURN false; END IF;

  SELECT EXISTS (
    SELECT 1 FROM study_enrollments e
     WHERE e.study_id = ANY (v_prior) AND e.consent_date IS NOT NULL AND e.is_test IS NOT TRUE
       AND (lower(btrim(e.external_id)) = v_id
            OR EXISTS (SELECT 1 FROM external_identities ei
                        WHERE ei.study_id = e.study_id AND ei.surrogate = e.external_id
                          AND lower(btrim(ei.external_id)) = v_id))
  ) INTO v_took;

  IF v_took THEN
    DELETE FROM external_identities ei
     WHERE ei.study_id = p_study_id AND lower(btrim(ei.external_id)) = v_id
       AND NOT EXISTS (SELECT 1 FROM study_enrollments e WHERE e.study_id = p_study_id AND e.external_id = ei.surrogate);
  END IF;
  RETURN v_took;
END;
$$;
REVOKE ALL ON FUNCTION public.took_excluded_study(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.took_excluded_study(uuid, text) TO service_role;

COMMIT;
