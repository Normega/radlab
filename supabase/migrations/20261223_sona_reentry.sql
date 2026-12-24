-- Coming back to a multi-day study from SONA on a new browser: the link goes by
-- email instead of opening straight away (Norm, 2026-12-23).
--
-- A SONA id arrives on the join URL and is a short number, so the id alone must
-- not open a session someone has already put answers into. auto-enroll now hands
-- the link back only to a browser that holds a re-entry key for the enrollment;
-- any other browser gets "we've emailed your link", sent to the address the
-- participant gave after consent.
--
-- Applies to: studies with a design_graph, enrollments from SONA, once a
-- contact_email is on file. Single-sitting studies collect no address and are
-- unchanged. Before the address is given there is nothing to email it to, and
-- the join works as before.

BEGIN;

-- 1. Keys. One row per remembered browser; only a hash is stored.
CREATE TABLE public.study_reentry_keys (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id uuid NOT NULL REFERENCES public.study_enrollments(id) ON DELETE CASCADE,
  key_hash      text NOT NULL UNIQUE,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX study_reentry_keys_enrollment_idx ON public.study_reentry_keys (enrollment_id, created_at DESC);
ALTER TABLE public.study_reentry_keys ENABLE ROW LEVEL SECURITY;
-- no-api-grants: public.study_reentry_keys -- written only by remember_reentry_browser(); auto-enroll (service_role) reads it
REVOKE ALL ON public.study_reentry_keys FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.study_reentry_keys TO service_role;

-- 2. Called by the participant's own session (SessionEntry) as the steps start,
--    which is after consent and after the address is on file. Returns a new key
--    for the browser to keep, or NULL when it already holds one that works or
--    the rule does not apply to this study. A browser that only opened the study
--    before consent never gets one.
CREATE FUNCTION public.remember_reentry_browser(p_study_id uuid, p_known text[] DEFAULT '{}')
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_enrollment uuid;
  v_key        text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;

  SELECT e.id INTO v_enrollment
    FROM public.study_enrollments e
    JOIN public.studies s ON s.id = e.study_id
   WHERE e.study_id = p_study_id
     AND e.profile_id = auth.uid()
     AND e.external_source = 'sona'
     AND e.contact_email IS NOT NULL
     AND e.status <> 'withdrawn'
     AND s.design_graph IS NOT NULL
   LIMIT 1;
  IF v_enrollment IS NULL THEN RETURN NULL; END IF;

  IF EXISTS (
    SELECT 1 FROM public.study_reentry_keys k
     WHERE k.enrollment_id = v_enrollment
       AND k.key_hash IN (SELECT encode(sha256(convert_to(x, 'UTF8')), 'hex')
                            FROM unnest(p_known[1:5]) AS x WHERE x IS NOT NULL)
  ) THEN RETURN NULL; END IF;

  -- The ten newest browsers are remembered.
  DELETE FROM public.study_reentry_keys
   WHERE id IN (SELECT id FROM public.study_reentry_keys
                 WHERE enrollment_id = v_enrollment
                 ORDER BY created_at DESC OFFSET 9);

  v_key := encode(extensions.gen_random_bytes(32), 'hex');
  INSERT INTO public.study_reentry_keys (enrollment_id, key_hash)
  VALUES (v_enrollment, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'));
  RETURN v_key;
END;
$function$;
REVOKE ALL ON FUNCTION public.remember_reentry_browser(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remember_reentry_browser(uuid, text[]) TO authenticated;

-- 3. The email log accepts the two emails auto-enroll sends. 'exclusion_withdraw_link'
--    was never added to this list, so its log row was refused and its
--    one-per-ten-minutes limit, which counts those rows, never applied.
ALTER TABLE public.message_log DROP CONSTRAINT message_log_kind_check;
ALTER TABLE public.message_log ADD CONSTRAINT message_log_kind_check
  CHECK (kind = ANY (ARRAY['session_link', 'adherence_termination', 'final_notice',
                           'exclusion_withdraw_link', 'reentry_link']));

COMMIT;
