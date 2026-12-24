-- =============================================================================
-- DRAFT, NOT APPLIED (written 2026-12-24). Needs Norm's OK; then add its row to supabase/migrations/README.md.
-- BCAT scanner pilot (src/games/BcatPilot/): the online rehearsal of the BCAT fMRI task, two sessions a week apart.
-- Touches no existing table. Three append-only response tables:
--   bcat_pilot_runs     one row per opening of a session, before its first trial (client-made id). A reload adds a
--                       run with the same root_run_id, seed and settings.
--   bcat_pilot_trials   one row as each trial is answered; unique (run_id, seq).
--   bcat_pilot_results  one row per finished session; unique root_run_id, so a session has one result.
-- Guarded like bcat_threshold_*: no UPDATE, no DELETE from the browser; unique keys make a resubmission impossible
-- to insert, so note_response_trg has nothing to flag. is_test and received_at are set by the database.
-- No Prolific id or other platform identifier is stored here.
-- =============================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS public.bcat_pilot_runs (
  id                 uuid PRIMARY KEY,
  root_run_id        uuid NOT NULL,
  resumed_from       uuid UNIQUE REFERENCES public.bcat_pilot_runs(id),
  user_id            uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  study_id           uuid REFERENCES public.studies(id) ON DELETE SET NULL,
  schedule_id        uuid REFERENCES public.participant_schedule(id) ON DELETE SET NULL,
  is_test            boolean NOT NULL DEFAULT false,
  started_at         timestamptz NOT NULL,
  kind               text NOT NULL CHECK (kind IN ('study', 'preview', 'simulated')),
  session_number     smallint NOT NULL CHECK (session_number IN (1, 2)),
  instruction        text NOT NULL CHECK (instruction IN ('guess', 'strict')),
  circle_position    smallint CHECK (circle_position BETWEEN 1 AND 3),
  seed               bigint NOT NULL CHECK (seed BETWEEN 0 AND 4294967295),
  version            text NOT NULL,
  engine_version     text NOT NULL,
  config_hash        text NOT NULL,
  config             jsonb NOT NULL,
  session1_result_id uuid,                    -- session 2: the session 1 result its sizes start from
  frame_period_ms    double precision,
  client             jsonb,
  fullscreen         jsonb,
  received_at        timestamptz NOT NULL DEFAULT now(),
  CHECK ((session_number = 2) = (circle_position IS NOT NULL)),
  CHECK ((resumed_from IS NULL) = (root_run_id = id))
);
CREATE INDEX IF NOT EXISTS bcat_pilot_runs_user_schedule ON public.bcat_pilot_runs (user_id, schedule_id);

CREATE TABLE IF NOT EXISTS public.bcat_pilot_trials (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id               uuid NOT NULL REFERENCES public.bcat_pilot_runs(id) ON DELETE CASCADE,
  user_id              uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  study_id             uuid REFERENCES public.studies(id) ON DELETE SET NULL,
  schedule_id          uuid REFERENCES public.participant_schedule(id) ON DELETE SET NULL,
  is_test              boolean NOT NULL DEFAULT false,
  seq                  integer NOT NULL CHECK (seq >= 1),     -- order shown, running on across reloads
  phase                text NOT NULL CHECK (phase IN ('practice', 'recal', 'main')),
  arm                  text NOT NULL CHECK (arm IN ('breath', 'vision_hold')),
  trial_kind           text NOT NULL CHECK (trial_kind IN ('practice', 'adaptive', 'recal', 'threshold', 'obvious', 'no_change')),
  run_number           smallint,                              -- session 2: part 1 to 3
  item                 integer,                               -- its place in the plan; a repeat keeps its original's
  repeat_of            integer,
  cell                 text NOT NULL CHECK (cell IN ('speeding', 'slowing', 'no_change')),
  is_change            boolean NOT NULL,
  magnitude            double precision NOT NULL,             -- |ln(changed / baseline pulse)|
  log_ratio            double precision NOT NULL,
  changed_pulse_s      double precision NOT NULL,
  response             text NOT NULL CHECK (response IN ('slowed', 'same', 'sped_up')),
  response_key         text,
  rt_ms                double precision,
  question_onset_ms    double precision,                      -- from fixation onset
  outcome              text NOT NULL CHECK (outcome IN ('noticed', 'missed', 'wrong_direction', 'correct_same', 'false_alarm')),
  confidence           smallint CHECK (confidence BETWEEN 1 AND 4),
  confidence_rt_ms     double precision,
  interrupted          boolean NOT NULL,
  interruption_reasons jsonb,
  used_for_size        boolean NOT NULL,                      -- the answer informed the threshold
  after_reload         boolean NOT NULL,                      -- first trial after the page was reopened: part of it may have been seen before
  compliant            boolean,
  compliance_coverage  double precision,
  compliance_skip      text,
  noncompliant_streak  integer,
  reminder_shown       boolean,
  reminder_page_shown  boolean,
  practice_gate        jsonb,
  fixed_sizes          jsonb,                                 -- session 2 runs: the one size per direction, and how it was set
  engine               jsonb,
  timing               jsonb,
  key_events           jsonb,
  focus_events         jsonb,
  wallclock_start      timestamptz,                           -- participant's clock
  received_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (run_id, seq)
);
CREATE INDEX IF NOT EXISTS bcat_pilot_trials_user_study ON public.bcat_pilot_trials (user_id, study_id);

CREATE TABLE IF NOT EXISTS public.bcat_pilot_results (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id          uuid NOT NULL UNIQUE REFERENCES public.bcat_pilot_runs(id) ON DELETE CASCADE,
  root_run_id     uuid NOT NULL UNIQUE,
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  study_id        uuid REFERENCES public.studies(id) ON DELETE SET NULL,
  schedule_id     uuid REFERENCES public.participant_schedule(id) ON DELETE SET NULL,
  is_test         boolean NOT NULL DEFAULT false,
  session_number  smallint NOT NULL CHECK (session_number IN (1, 2)),
  completed_at    timestamptz NOT NULL,
  status          text NOT NULL CHECK (status IN ('completed', 'timed_out', 'practice_failed', 'interruption_cap', 'engine_changed', 'chain_broken')),
  n_rows          integer NOT NULL,
  n_interrupted   integer NOT NULL,
  n_no_change     integer NOT NULL,
  n_false_alarms  integer NOT NULL,
  size_speeding   double precision,
  size_slowing    double precision,
  sizes           jsonb,
  readout         jsonb,
  practice        jsonb,
  elapsed_ms      double precision,
  fullscreen      jsonb,
  received_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bcat_pilot_results_user_study ON public.bcat_pilot_results (user_id, study_id);

-- ── Facts the client is not trusted with ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.bcat_pilot_runs_stamp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE v_is_test boolean; v_parent public.bcat_pilot_runs%ROWTYPE;
BEGIN
  NEW.received_at := pg_catalog.clock_timestamp();
  IF auth.uid() IS NOT NULL AND NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'bcat_pilot_runs: user_id is not this account' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT e.is_test INTO v_is_test FROM public.study_enrollments e WHERE e.study_id = NEW.study_id AND e.profile_id = NEW.user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'bcat_pilot_runs: no enrollment for this account in study %', NEW.study_id USING ERRCODE = 'check_violation';
  END IF;
  NEW.is_test := COALESCE(v_is_test, false);
  IF NEW.resumed_from IS NOT NULL THEN
    SELECT * INTO v_parent FROM public.bcat_pilot_runs p WHERE p.id = NEW.resumed_from;
    IF NOT FOUND
       OR (v_parent.user_id, v_parent.study_id, v_parent.schedule_id, v_parent.root_run_id, v_parent.seed, v_parent.session_number, v_parent.instruction)
          IS DISTINCT FROM (NEW.user_id, NEW.study_id, NEW.schedule_id, NEW.root_run_id, NEW.seed, NEW.session_number, NEW.instruction)
       OR v_parent.circle_position IS DISTINCT FROM NEW.circle_position THEN
      RAISE EXCEPTION 'bcat_pilot_runs: a reopened session must keep the participant, session, seed and condition of run %', NEW.resumed_from USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.bcat_pilot_child_stamp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE v_run public.bcat_pilot_runs%ROWTYPE;
BEGIN
  NEW.received_at := pg_catalog.clock_timestamp();
  SELECT * INTO v_run FROM public.bcat_pilot_runs r WHERE r.id = NEW.run_id;
  IF NOT FOUND OR v_run.user_id IS DISTINCT FROM NEW.user_id THEN
    RAISE EXCEPTION '%: run % is not this account''s', TG_TABLE_NAME, NEW.run_id USING ERRCODE = 'insufficient_privilege';
  END IF;
  NEW.study_id    := v_run.study_id;
  NEW.schedule_id := v_run.schedule_id;
  NEW.is_test     := v_run.is_test;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.bcat_pilot_runs_stamp(), public.bcat_pilot_child_stamp() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS bcat_pilot_runs_stamp_trg ON public.bcat_pilot_runs;
CREATE TRIGGER bcat_pilot_runs_stamp_trg BEFORE INSERT ON public.bcat_pilot_runs FOR EACH ROW EXECUTE FUNCTION public.bcat_pilot_runs_stamp();
DROP TRIGGER IF EXISTS bcat_pilot_trials_stamp_trg ON public.bcat_pilot_trials;
CREATE TRIGGER bcat_pilot_trials_stamp_trg BEFORE INSERT ON public.bcat_pilot_trials FOR EACH ROW EXECUTE FUNCTION public.bcat_pilot_child_stamp();
DROP TRIGGER IF EXISTS bcat_pilot_results_stamp_trg ON public.bcat_pilot_results;
CREATE TRIGGER bcat_pilot_results_stamp_trg BEFORE INSERT ON public.bcat_pilot_results FOR EACH ROW EXECUTE FUNCTION public.bcat_pilot_child_stamp();

-- ── Never overwritten, never deleted from the browser (participant data rule 5) ──
DROP TRIGGER IF EXISTS forbid_response_overwrite_trg ON public.bcat_pilot_runs;
CREATE TRIGGER forbid_response_overwrite_trg BEFORE UPDATE ON public.bcat_pilot_runs FOR EACH ROW EXECUTE FUNCTION public.forbid_response_overwrite();
DROP TRIGGER IF EXISTS forbid_response_overwrite_trg ON public.bcat_pilot_trials;
CREATE TRIGGER forbid_response_overwrite_trg BEFORE UPDATE ON public.bcat_pilot_trials FOR EACH ROW EXECUTE FUNCTION public.forbid_response_overwrite();
DROP TRIGGER IF EXISTS forbid_response_overwrite_trg ON public.bcat_pilot_results;
CREATE TRIGGER forbid_response_overwrite_trg BEFORE UPDATE ON public.bcat_pilot_results FOR EACH ROW EXECUTE FUNCTION public.forbid_response_overwrite();
DROP TRIGGER IF EXISTS forbid_response_delete_trg ON public.bcat_pilot_runs;
CREATE TRIGGER forbid_response_delete_trg BEFORE DELETE ON public.bcat_pilot_runs FOR EACH ROW EXECUTE FUNCTION public.forbid_response_delete();
DROP TRIGGER IF EXISTS forbid_response_delete_trg ON public.bcat_pilot_trials;
CREATE TRIGGER forbid_response_delete_trg BEFORE DELETE ON public.bcat_pilot_trials FOR EACH ROW EXECUTE FUNCTION public.forbid_response_delete();
DROP TRIGGER IF EXISTS forbid_response_delete_trg ON public.bcat_pilot_results;
CREATE TRIGGER forbid_response_delete_trg BEFORE DELETE ON public.bcat_pilot_results FOR EACH ROW EXECUTE FUNCTION public.forbid_response_delete();

-- ── Access: participants add and read their own rows; the lab reads all ──────
ALTER TABLE public.bcat_pilot_runs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bcat_pilot_trials  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bcat_pilot_results ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own rows: insert" ON public.bcat_pilot_runs;
CREATE POLICY "own rows: insert" ON public.bcat_pilot_runs FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "own rows: read" ON public.bcat_pilot_runs;
CREATE POLICY "own rows: read" ON public.bcat_pilot_runs FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "lab read" ON public.bcat_pilot_runs;
CREATE POLICY "lab read" ON public.bcat_pilot_runs FOR SELECT TO authenticated USING ((select public.my_role()) = 'lab');
DROP POLICY IF EXISTS "own rows: insert" ON public.bcat_pilot_trials;
CREATE POLICY "own rows: insert" ON public.bcat_pilot_trials FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "own rows: read" ON public.bcat_pilot_trials;
CREATE POLICY "own rows: read" ON public.bcat_pilot_trials FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "lab read" ON public.bcat_pilot_trials;
CREATE POLICY "lab read" ON public.bcat_pilot_trials FOR SELECT TO authenticated USING ((select public.my_role()) = 'lab');
DROP POLICY IF EXISTS "own rows: insert" ON public.bcat_pilot_results;
CREATE POLICY "own rows: insert" ON public.bcat_pilot_results FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "own rows: read" ON public.bcat_pilot_results;
CREATE POLICY "own rows: read" ON public.bcat_pilot_results FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "lab read" ON public.bcat_pilot_results;
CREATE POLICY "lab read" ON public.bcat_pilot_results FOR SELECT TO authenticated USING ((select public.my_role()) = 'lab');

REVOKE ALL ON public.bcat_pilot_runs, public.bcat_pilot_trials, public.bcat_pilot_results FROM anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.bcat_pilot_runs    TO authenticated;
GRANT SELECT, INSERT ON public.bcat_pilot_trials  TO authenticated;
GRANT SELECT, INSERT ON public.bcat_pilot_results TO authenticated;
GRANT SELECT, INSERT ON public.bcat_pilot_runs    TO service_role;
GRANT SELECT, INSERT ON public.bcat_pilot_trials  TO service_role;
GRANT SELECT, INSERT ON public.bcat_pilot_results TO service_role;

COMMIT;
