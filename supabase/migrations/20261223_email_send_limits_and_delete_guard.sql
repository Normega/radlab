-- 2026-12-23. Site review, second part (main radlab).
--
-- 1. email_send_claim(): one limiter for account emails sent from public forms.
--    First user: api/lounge-signup.js. Counts by address, by caller and in total,
--    and records the send in the same statement, so parallel requests cannot all
--    slip under a limit. Addresses and callers are stored as salted hashes.
-- 2. Collected responses can no longer be DELETED from the browser, matching the
--    refusal of UPDATE (20260911_responses_never_overwrite.sql). The own-rows
--    policies are FOR ALL, so a participant could remove their own answers.
--    Deleting through SECURITY DEFINER functions (delete_own_account,
--    purge_study_data) and by cascade is unaffected: neither runs as the caller.

BEGIN;

-- ── 1. Email limits ─────────────────────────────────────────────────────────

-- no-api-grants: public.email_sends -- written and read only by email_send_claim()
CREATE TABLE public.email_sends (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind         text NOT NULL,
  address_hash text NOT NULL,
  caller_hash  text,
  sent_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_sends_kind_time_idx ON public.email_sends (kind, sent_at DESC);
ALTER TABLE public.email_sends ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_sends FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.email_send_claim(
  p_kind text, p_address_hash text, p_caller_hash text,
  p_address_day int, p_caller_hour int, p_total_day int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_address int;
  v_caller  int;
  v_total   int;
BEGIN
  -- One claim at a time per kind: the counts and the insert are one step.
  PERFORM pg_advisory_xact_lock(hashtextextended('email_send:' || p_kind, 0));

  DELETE FROM email_sends WHERE kind = p_kind AND sent_at < now() - interval '2 days';

  SELECT count(*) FILTER (WHERE address_hash = p_address_hash),
         count(*) FILTER (WHERE caller_hash = p_caller_hash AND sent_at > now() - interval '1 hour'),
         count(*)
    INTO v_address, v_caller, v_total
    FROM email_sends
   WHERE kind = p_kind AND sent_at > now() - interval '24 hours';

  IF v_address >= p_address_day THEN RETURN jsonb_build_object('ok', false, 'reason', 'address'); END IF;
  IF v_caller  >= p_caller_hour THEN RETURN jsonb_build_object('ok', false, 'reason', 'caller');  END IF;
  IF v_total   >= p_total_day   THEN RETURN jsonb_build_object('ok', false, 'reason', 'total');   END IF;

  INSERT INTO email_sends (kind, address_hash, caller_hash) VALUES (p_kind, p_address_hash, p_caller_hash);
  RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.email_send_claim(text, text, text, int, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_send_claim(text, text, text, int, int, int) TO service_role;

-- ── 2. No deleting a collected response from the browser ────────────────────

CREATE OR REPLACE FUNCTION public.forbid_response_delete()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION '% is append-only: a collected response is never deleted from the browser.', TG_TABLE_NAME
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN OLD;
END;
$function$;

-- Every table that already refuses UPDATE.
DO $$
DECLARE t regclass;
BEGIN
  FOR t IN SELECT DISTINCT tgrelid::regclass FROM pg_trigger
            WHERE tgname = 'forbid_response_overwrite_trg' AND NOT tgisinternal LOOP
    EXECUTE format('CREATE TRIGGER forbid_response_delete_trg BEFORE DELETE ON %s FOR EACH ROW EXECUTE FUNCTION public.forbid_response_delete()', t);
  END LOOP;
END $$;

COMMIT;
