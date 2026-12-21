-- Tag Scope stream mode (2026-12-21, Norm's approved plan).
--
-- Tag Scope (/tag-scope, lab only) can stream a Minew E8S tag's raw
-- accelerometer packets from Norm's phone while he wears the tag for hours.
-- Every 30 s the page inserts one chunk row; a Claude session pulls the rows
-- with a reader token through tag_scope_pull() to iterate on the breathing
-- algorithm. No participant data: lab members' own recordings.
--
-- Rows are append-only: the client inserts with ON CONFLICT DO NOTHING on
-- (session_id, chunk_index), so a retried chunk never duplicates or
-- overwrites the first copy, and no role but service_role may UPDATE/DELETE.
--
-- data   {"t":[session ms, 1 dp], "x":[int16 counts], "y":[...], "z":[...],
--         "rssi":[...], "bat": last battery % or null, "info_t":[ms of Info frames]}
--         counts are the frame's int16 (g = count / 256), lossless.
-- events [{"t": session ms, "kind": "label"|"paced"|"marker"|"note", ...}]
-- meta   chunk 0 only: placement, note, userAgent, app_version, algo_version.

CREATE TABLE IF NOT EXISTS public.tag_scope_chunks (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       uuid NOT NULL DEFAULT auth.uid(),
  session_id    uuid NOT NULL,
  chunk_index   int  NOT NULL,
  started_at    timestamptz NOT NULL,        -- wall clock of the chunk's first packet
  t0_ms         double precision NOT NULL,   -- session-relative ms of the first packet
  app_version   text,
  algo_version  text,
  n_packets     int  NOT NULL,
  data          jsonb NOT NULL,
  events        jsonb NOT NULL DEFAULT '[]'::jsonb,
  meta          jsonb,
  received_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tag_scope_chunks_session_chunk_key UNIQUE (session_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS tag_scope_chunks_user_started_idx ON public.tag_scope_chunks (user_id, started_at);
CREATE INDEX IF NOT EXISTS tag_scope_chunks_session_idx ON public.tag_scope_chunks (session_id);

ALTER TABLE public.tag_scope_chunks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tag scope: lab insert own" ON public.tag_scope_chunks;
CREATE POLICY "tag scope: lab insert own"
  ON public.tag_scope_chunks
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND (public.my_role() IN ('lab', 'admin') OR public.is_super_admin())
  );

DROP POLICY IF EXISTS "tag scope: read own or lab" ON public.tag_scope_chunks;
CREATE POLICY "tag scope: read own or lab"
  ON public.tag_scope_chunks
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.my_role() IN ('lab', 'admin')
    OR public.is_super_admin()
  );

-- Append-only: no UPDATE/DELETE policies, and no UPDATE/DELETE grant for authenticated.
-- RADlab Main still applied the old default privileges (ALL to anon and
-- authenticated) when this was first applied, so take them back explicitly;
-- TRUNCATE in particular is not filtered by RLS.
REVOKE ALL ON public.tag_scope_chunks FROM anon, authenticated;
GRANT SELECT, INSERT ON public.tag_scope_chunks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tag_scope_chunks TO service_role;

-- Reader tokens for the puller. Only the sha256 hex of a token is stored.
CREATE TABLE IF NOT EXISTS public.tag_scope_readers (
  token_hash  text PRIMARY KEY,
  label       text,
  created_at  timestamptz DEFAULT now(),
  revoked_at  timestamptz
);
ALTER TABLE public.tag_scope_readers ENABLE ROW LEVEL SECURITY;
-- no-api-grants: public.tag_scope_readers -- reached only via tag_scope_pull()
REVOKE ALL ON public.tag_scope_readers FROM anon, authenticated;

-- Token-gated pull. Empty result (never an error) for an unknown or revoked token.
CREATE OR REPLACE FUNCTION public.tag_scope_pull(
  p_token   text,
  p_since   timestamptz,
  p_until   timestamptz,
  p_session uuid DEFAULT NULL
)
RETURNS SETOF public.tag_scope_chunks
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT c.*
    FROM public.tag_scope_chunks c
   WHERE EXISTS (
           SELECT 1 FROM public.tag_scope_readers r
            WHERE r.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
              AND r.revoked_at IS NULL
              AND length(coalesce(p_token, '')) >= 16
         )
     AND (p_since IS NULL OR c.started_at >= p_since)
     AND (p_until IS NULL OR c.started_at <  p_until)
     AND (p_session IS NULL OR c.session_id = p_session)
   ORDER BY c.session_id, c.chunk_index
   LIMIT 2000
$$;

CREATE OR REPLACE FUNCTION public.tag_scope_sessions(
  p_token text,
  p_since timestamptz DEFAULT now() - interval '30 days'
)
RETURNS TABLE (
  session_id uuid,
  first_at   timestamptz,
  last_at    timestamptz,
  n_chunks   int,
  n_packets  bigint,
  meta       jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT c.session_id,
         min(c.started_at)                              AS first_at,
         max(c.started_at)                              AS last_at,
         count(*)::int                                  AS n_chunks,
         sum(c.n_packets)::bigint                       AS n_packets,
         (array_agg(c.meta) FILTER (WHERE c.chunk_index = 0))[1] AS meta
    FROM public.tag_scope_chunks c
   WHERE EXISTS (
           SELECT 1 FROM public.tag_scope_readers r
            WHERE r.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
              AND r.revoked_at IS NULL
              AND length(coalesce(p_token, '')) >= 16
         )
     AND (p_since IS NULL OR c.started_at >= p_since)
   GROUP BY c.session_id
   ORDER BY min(c.started_at)
$$;

REVOKE EXECUTE ON FUNCTION public.tag_scope_pull(text, timestamptz, timestamptz, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.tag_scope_sessions(text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tag_scope_pull(text, timestamptz, timestamptz, uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.tag_scope_sessions(text, timestamptz) TO anon, authenticated, service_role;
