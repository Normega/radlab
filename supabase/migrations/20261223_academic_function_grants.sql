-- 2026-12-23. Site review, second part (radlab-academic).
--
-- 1. populate_page_gaps() and precheck_submission() are maintenance steps that ran
--    for any caller, signed in or not. Now service role only; submit_claim() and
--    run_precheck() still reach precheck_submission() as their owner.
-- 2. run_precheck() checks that the caller is staff of the claim's course (the
--    queue's "re-run" button) or the claim's own student.
-- 3. claim_owner_check(): the automatic source comparison (api/integrate-claim.js)
--    runs once per submission when a student triggers it. submit_claim() already
--    clears integration_status, so a resubmission earns a new check. Staff are not
--    limited.

BEGIN;

REVOKE ALL ON FUNCTION public.populate_page_gaps(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.populate_page_gaps(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.precheck_submission(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.precheck_submission(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.run_precheck(p_claim_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  v        jsonb;
  v_person uuid;
  v_course uuid;
begin
  select c.person_id, g.course_id into v_person, v_course
    from gap_claims c join page_gaps g on g.id = c.gap_id
   where c.id = p_claim_id;
  if v_course is null
     or not (is_course_staff(v_course) or coalesce(v_person = current_person_id(), false)) then
    raise exception 'staff of this course only';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('severity',severity,'code',code,'detail',detail)), '[]'::jsonb)
    into v from precheck_submission(p_claim_id);
  update gap_claims set precheck = v, precheck_at = now() where id = p_claim_id;
  return v;
end;
$function$;
REVOKE ALL ON FUNCTION public.run_precheck(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.run_precheck(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.claim_owner_check(p_claim_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
begin
  -- One statement, so two simultaneous requests cannot both win. 'checking' is
  -- replaced by the outcome; if the check dies, staff can still run it by hand.
  perform set_config('radlab.claim_flow', '1', true);
  update gap_claims set integration_status = 'checking'
   where id = p_claim_id and status = 'submitted' and integration_status is null;
  return found;
end;
$function$;
REVOKE ALL ON FUNCTION public.claim_owner_check(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_owner_check(uuid) TO service_role;

COMMIT;
