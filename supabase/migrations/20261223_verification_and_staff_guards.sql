-- 2026-12-23. Site review: account verification and staff-only functions.
--
-- 1. U of T address verification keeps its pending state in a service-only
--    table, utoronto_email_verifications, holding a hash of the emailed token.
--    profiles.utoronto_email is written only when the token comes back, so the
--    column now MEANS a proven address, and a CHECK makes that a database fact:
--    everything that reads it (class tests, grade reports, the Field Guide
--    bridge) may trust it. The two pending-token columns on profiles are gone.
-- 2. my_role() answers '' instead of NULL for a caller with no profile, and the
--    three staff functions written as IF NOT (my_role() = 'lab' OR ...) say so
--    explicitly. In plpgsql, IF NOT (NULL) does not take the branch.
--
-- Checked before applying: 0 pending tokens, 0 unverified addresses.

BEGIN;

-- ── 1. Verification ─────────────────────────────────────────────────────────

-- no-api-grants: public.utoronto_email_verifications -- written by send-class-verification-email (service_role), read by verify_utoronto_email()
CREATE TABLE public.utoronto_email_verifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email      text NOT NULL,
  token_hash text NOT NULL UNIQUE,            -- sha256 hex; the token itself is only ever in the email
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);
CREATE INDEX utoronto_email_verifications_user_idx  ON public.utoronto_email_verifications (user_id, created_at DESC);
CREATE INDEX utoronto_email_verifications_email_idx ON public.utoronto_email_verifications (lower(email), created_at DESC);

ALTER TABLE public.utoronto_email_verifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.utoronto_email_verifications FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.utoronto_email_verifications TO service_role;

COMMENT ON TABLE public.utoronto_email_verifications IS
  'Pending U of T address checks. Service-only: no policy and no browser grant, on purpose.';

CREATE OR REPLACE FUNCTION public.verify_utoronto_email(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_row utoronto_email_verifications%ROWTYPE;
BEGIN
  IF COALESCE(btrim(p_token), '') = '' THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  -- FOR UPDATE: two presses of the same link use it once.
  SELECT * INTO v_row
    FROM utoronto_email_verifications
   WHERE token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
   FOR UPDATE;

  IF NOT FOUND OR v_row.used_at IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;
  IF v_row.expires_at < now() THEN
    RETURN jsonb_build_object('error', 'expired');
  END IF;

  UPDATE profiles
     SET utoronto_email = v_row.email, utoronto_verified_at = now()
   WHERE id = v_row.user_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  UPDATE utoronto_email_verifications SET used_at = now() WHERE id = v_row.id;

  RETURN jsonb_build_object('ok', true, 'email', v_row.email);
END;
$function$;

-- The trigger no longer names the two columns dropped below.
CREATE OR REPLACE FUNCTION public.protect_utoronto_verification_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.utoronto_email := OLD.utoronto_email;
    NEW.utoronto_verified_at := OLD.utoronto_verified_at;
  END IF;
  RETURN NEW;
END;
$function$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM profiles
              WHERE email_verify_token IS NOT NULL OR email_verify_expires_at IS NOT NULL
                 OR (utoronto_email IS NOT NULL AND utoronto_verified_at IS NULL)) THEN
    RAISE EXCEPTION 'a verification is pending on profiles: settle it before applying';
  END IF;
END $$;

ALTER TABLE public.profiles
  DROP COLUMN email_verify_token,
  DROP COLUMN email_verify_expires_at,
  ADD CONSTRAINT profiles_utoronto_email_is_verified
    CHECK (utoronto_email IS NULL OR utoronto_verified_at IS NOT NULL);

-- ── 2. Staff-only functions ─────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.my_role()
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT COALESCE((SELECT role FROM profiles WHERE id = auth.uid()), '')
$function$;

-- Only the guard line of each body changes; the assertion stops the migration
-- if a body is not the one reviewed.
DO $$
DECLARE
  f   regprocedure;
  def text;
  old constant text := 'IF NOT (public.my_role() = ''lab'' OR public.is_super_admin()) THEN';
  new constant text := 'IF NOT (COALESCE(public.my_role(), '''') = ''lab'' OR public.is_super_admin()) THEN';
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.admin_session_link(uuid)'::regprocedure,
    'public.grant_screener_retake(uuid)'::regprocedure,
    'public.get_rescreen_flags(uuid)'::regprocedure
  ] LOOP
    def := pg_get_functiondef(f);
    IF position(old IN def) = 0 THEN
      RAISE EXCEPTION '%: guard not found', f;
    END IF;
    EXECUTE replace(def, old, new);
  END LOOP;
END $$;

COMMIT;
