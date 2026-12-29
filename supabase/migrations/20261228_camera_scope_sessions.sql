-- Camera Scope sessions saved from the web version (2026-12-28, at Norm's request).
--
-- /camera-scope (lab only) measures breathing from an ordinary camera. On the web
-- version, one row is inserted when a session's notes are finished. No participant
-- data: lab members' own recordings.
--
-- data   the same contents as the camera_scope_*.json file ("camera-scope-1"):
--        movement of each part of the picture at 10 Hz, tag counts, steps, prompts,
--        notes and scores. No picture, no video, no sound. Video stays in the local
--        build and is never uploaded.
--
-- Append-only: the page makes the id and inserts with ON CONFLICT DO NOTHING, so a
-- retry never duplicates or overwrites the first copy. Notes can describe a
-- person's own body, so rows are read by their owner and super admins only.

CREATE TABLE IF NOT EXISTS public.camera_scope_sessions (
  id            uuid PRIMARY KEY,
  user_id       uuid NOT NULL DEFAULT auth.uid(),
  recorded_at   timestamptz NOT NULL,       -- the device's clock, start of the session
  file_name     text NOT NULL,
  session_type  text NOT NULL,              -- SETS id in cameraScopeSession.js
  page_version  text,
  data          jsonb NOT NULL,
  received_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT camera_scope_sessions_size CHECK (pg_column_size(data) < 20000000)
);

CREATE INDEX IF NOT EXISTS camera_scope_sessions_user_idx ON public.camera_scope_sessions (user_id, recorded_at);

ALTER TABLE public.camera_scope_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "camera scope: lab insert own" ON public.camera_scope_sessions;
CREATE POLICY "camera scope: lab insert own"
  ON public.camera_scope_sessions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND (public.my_role() IN ('lab', 'admin') OR public.is_super_admin())
  );

DROP POLICY IF EXISTS "camera scope: read own" ON public.camera_scope_sessions;
CREATE POLICY "camera scope: read own"
  ON public.camera_scope_sessions
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin());

-- No UPDATE or DELETE policy, and no such grant for authenticated.
REVOKE ALL ON public.camera_scope_sessions FROM anon, authenticated;
GRANT SELECT, INSERT ON public.camera_scope_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.camera_scope_sessions TO service_role;
