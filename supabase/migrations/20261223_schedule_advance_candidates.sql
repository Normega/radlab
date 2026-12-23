-- 2026-12-23. check_schedule's advance pass runs to the end again (main radlab).
--
-- Every run from at least 2026-12-17 was killed by the Edge Function CPU limit
-- (status 546, "CPU Time exceeded"). The pass read every schedule row of every
-- study with a design graph, inactive ones included, then re-walked the graph for
-- every participant with nothing outstanding: about 1,840 people, most of them
-- finished for good, every 15 minutes. Emails go out before this pass and were not
-- affected. No participant was missing a session; 367 who had finished were still
-- marked 'enrolled'.
--
-- The database now chooses whom to walk: active studies only, and only people whose
-- schedule or whose study's graph changed since their last walk, plus a slow
-- re-walk of everyone else once a day as a safety net. schedule_walks remembers
-- the state each person was last walked in.
--
-- job_heartbeats: check_schedule writes a row when a run FINISHES. A killed run
-- leaves no error behind, so the only visible sign is a missing finish; the admin
-- dashboard warns when the last one is over an hour old.

BEGIN;

CREATE TABLE public.schedule_walks (
  participant_id uuid NOT NULL,
  study_id       uuid NOT NULL REFERENCES public.studies(id) ON DELETE CASCADE,
  state_key      text NOT NULL,
  walked_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (participant_id, study_id)
);
-- no-api-grants: public.schedule_walks -- read and written only by the two functions below
ALTER TABLE public.schedule_walks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.schedule_walks FROM anon, authenticated;

-- Participants the advance pass should walk now: at least one completed session,
-- none still to come, not withdrawn, study active. t0_date is their first dated
-- session that was not skipped (the anchor materializeSchedule counts days from).
CREATE OR REPLACE FUNCTION public.schedule_advance_candidates(p_limit int DEFAULT 100)
RETURNS TABLE (participant_id uuid, study_id uuid, t0_date date, state_key text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH g AS MATERIALIZED (   -- hashed once per study, not once per schedule row
    SELECT s.id, md5(s.design_graph::text) AS graph_key
      FROM studies s
     WHERE s.active IS DISTINCT FROM false AND s.design_graph IS NOT NULL
  ), p AS (
    SELECT ps.participant_id AS pid, ps.study_id AS sid,
           min(ps.scheduled_date) FILTER (WHERE ps.status <> 'skipped') AS t0,
           g.graph_key || ':' || md5(string_agg(ps.id::text || ps.status || COALESCE(ps.scheduled_date::text, ''), ',' ORDER BY ps.id)) AS skey
      FROM participant_schedule ps JOIN g ON g.id = ps.study_id
     GROUP BY ps.participant_id, ps.study_id, g.graph_key
    HAVING bool_or(ps.status = 'completed')
       AND NOT bool_or(ps.status IN ('unlocked', 'pending', 'link_sent', 'awaiting_date'))
  )
  SELECT p.pid, p.sid, p.t0, p.skey
    FROM p
    LEFT JOIN schedule_walks w    ON w.participant_id = p.pid AND w.study_id = p.sid
    LEFT JOIN study_enrollments e ON e.profile_id = p.pid AND e.study_id = p.sid
   WHERE p.t0 IS NOT NULL
     AND e.status IS DISTINCT FROM 'withdrawn'
     AND (w.state_key IS DISTINCT FROM p.skey OR w.walked_at < now() - interval '24 hours')
   ORDER BY (w.state_key IS DISTINCT FROM p.skey) DESC, (e.status IS DISTINCT FROM 'completed') DESC, w.walked_at NULLS FIRST
   LIMIT p_limit
$function$;

CREATE OR REPLACE FUNCTION public.schedule_walk_done(p_participant uuid, p_study uuid, p_state_key text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  INSERT INTO schedule_walks (participant_id, study_id, state_key, walked_at)
  VALUES (p_participant, p_study, p_state_key, now())
  ON CONFLICT (participant_id, study_id) DO UPDATE SET state_key = EXCLUDED.state_key, walked_at = now()
$function$;

REVOKE ALL ON FUNCTION public.schedule_advance_candidates(int)     FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.schedule_walk_done(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.schedule_advance_candidates(int)     TO service_role;
GRANT EXECUTE ON FUNCTION public.schedule_walk_done(uuid, uuid, text) TO service_role;

CREATE TABLE public.job_heartbeats (
  job         text PRIMARY KEY,
  finished_at timestamptz NOT NULL DEFAULT now(),
  summary     jsonb
);
ALTER TABLE public.job_heartbeats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "job_heartbeats: lab read" ON public.job_heartbeats
  FOR SELECT TO authenticated
  USING (public.my_role() = 'lab' OR public.is_super_admin());
REVOKE ALL ON public.job_heartbeats FROM anon, authenticated;
GRANT SELECT ON public.job_heartbeats TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.job_heartbeats TO service_role;

COMMIT;
