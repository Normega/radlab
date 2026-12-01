-- =============================================================================
-- NOT YET APPLIED (2026-12-01). On branch bcat-threshold-stage-e for migration
-- day: apply to the live database only with Norm's OK, together with the merge
-- to main, and then add its row to supabase/migrations/README.md (CLAUDE.md,
-- "Migration convention"). Tested on PGlite only (Postgres 18.7, and 16/17 in
-- Stage R); not yet on a Supabase branch database.
-- History: drafted 2026-11-12 (Stage C), Part B folded in 2026-11-29 (Stage R),
-- fix 2 and the lost_on_reload sentence 2026-12-01 (Stage D), the vision_hold
-- arm 2026-12-01 (Stage E). The drafts and their notes are on the lab drive:
-- NextStudy/Thresholds/7_radlab_site_plan/stage_e_drafts/ (this file's twin and
-- STAGE_C_MIGRATION_NOTES.md, which lists every change and open question).
-- =============================================================================
--
-- BCAT threshold task (src/games/BcatThreshold/), the adaptive breathing-pace
-- threshold task. The step writes three tables, append-only:
--   bcat_threshold_runs     one row per attempt, before its first trial
--                           (client-made id, so a retry of a run that did save
--                           hits the primary key: 23505)
--   bcat_threshold_trials   one row as each trial ends; unique (run_id, seq)
--                           makes a resubmission impossible to insert. seq
--                           counts every trial shown in the run, practice and
--                           repeats included
--   bcat_threshold_results  the engine's final readout, one per run and one per
--                           resume chain (the database half of the submit lock,
--                           participant data rule 2)
-- The row shapes are records.js (makeRunRecord, makeTrialRecord,
-- makeResultRecord). Each top-level field of a record has a column of the same
-- name; a field the code adds later and this migration does not know goes into
-- `extra` (jsonb), so a few new facts need no migration. The store builds each
-- insert from an explicit column list and never spreads the record.
--
-- All three are response tables (participant data rule 5), guarded like
-- foggy_valleys_runs and foggy_valleys_pictures: forbid_response_overwrite_trg
-- only, because the client-made run id and the unique keys leave
-- note_response_trg nothing to flag. All three go into RESPONSE_TABLES in
-- src/lib/responsesAppendOnly.test.mjs.
--
-- Facts the client is not trusted with are set by the database on insert:
--   is_test       runs: from the participant's study_enrollments row, never
--                 from the simulation switch; trials and results: from their run
--   study_id, schedule_id   trials and results: from their run
--   resume_index, resume_root_id   runs: from the run named in resumed_from
--   root_run_id   results: from their run
--   received_at   the server clock
-- A resumed run must carry the seed, engine version, config hash, arm and mode
-- of the run it continues (Stage A review, item 2), and a run is resumed at
-- most once (unique resumed_from), so a session cannot fork.
--
-- No Prolific id or other platform identifier is stored here. user_id is the
-- platform's own account uuid, which RLS needs.
--
-- Which session a row belongs to is its schedule_id, as for every other task on
-- the platform: participant_schedule.study_session_id and study_day tell the
-- study's two sessions (one week apart) apart. No session index is stored here.
--
-- The activities row for the session builder (game/bcat_threshold) is Stage D
-- and is not in this file.
--
-- Part B (Stage R, 2026-11-29). A session may have two parts: Part A, the
-- adaptive threshold trials, then Part B, blocks of rating trials (each with
-- the detection question and one rating, the rating first in some blocks and
-- second in the others; the engine keeps learning from every detection answer).
-- Every Part B column is NULL in a run without Part B, so the tables hold both
-- kinds of session. In a Part B run every trial row says its `part`.

-- ── 1. Tables ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.bcat_threshold_runs (
  id                  uuid PRIMARY KEY,   -- newRunId(), made by the client
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  study_id            uuid REFERENCES public.studies(id) ON DELETE SET NULL,
  -- rule 1: where the response came from; deleting a schedule row never deletes data
  schedule_id         uuid REFERENCES public.participant_schedule(id) ON DELETE SET NULL,
  is_test             boolean NOT NULL DEFAULT false,   -- set from the enrollment on insert
  schema              text    NOT NULL,                 -- 'bcat_threshold_run/1'
  started_at          timestamptz NOT NULL,             -- participant's clock
  kind                text    NOT NULL CHECK (kind IN ('study', 'preview', 'demo', 'simulated')),
  arm                 text    NOT NULL CHECK (arm IN ('vision', 'touch', 'breath', 'vision_hold')),
  mode                text    NOT NULL CHECK (mode IN ('online', 'lab')),
  demo                boolean NOT NULL DEFAULT false,
  engine_version      text    NOT NULL,
  config_hash         text    NOT NULL CHECK (config_hash ~ '^fnv1a64:[0-9a-f]{16}$'),
  config              jsonb   NOT NULL,                 -- the whole makeConfig() snapshot
  -- a whole number in [0, 2^32): too large for integer, so bigint with a range check
  seed                bigint  NOT NULL CHECK (seed >= 0 AND seed <= 4294967295),
  planned_trials      integer,
  interruption_policy jsonb,
  engine_mode         text,                             -- 'worker' | 'main_thread'
  frame_period_ms     double precision,
  client              jsonb,                            -- screen and browser facts
  fullscreen          jsonb,                            -- { enabled, supported, entered, windowed_reason }
  run_start_perf_ms   double precision,                 -- performance.now() at the run's start: the zero of trial timing.t_start_ms
  perf_time_origin_ms double precision,                 -- performance.timeOrigin (Unix ms): performance.now() + this = participant's clock
  -- Part B (Stage R); all NULL in a run without Part B
  part_b              jsonb,                            -- the Part B settings snapshot (config.part_b)
  part_b_start_order  text    CHECK (part_b_start_order IN ('rating_first', 'detection_first')),   -- block 1's rating order; NULL when it is fixed
  part_b_order_source text    CHECK (part_b_order_source IN ('assignment', 'seed', 'url', 'fixed')),
  part_b_planned_trials integer CHECK (part_b_planned_trials >= 0),
  resumed_from        uuid UNIQUE REFERENCES public.bcat_threshold_runs(id),
  resume_state        jsonb,                            -- resumed runs: what was rebuilt from the chain (replayed trials, elapsed time, practice)
  resume_root_id      uuid    NOT NULL,                 -- set on insert: the chain's first run
  resume_index        integer NOT NULL DEFAULT 0 CHECK (resume_index >= 0),   -- set on insert
  extra               jsonb   NOT NULL DEFAULT '{}'::jsonb,
  received_at         timestamptz NOT NULL DEFAULT now(),
  CHECK ((resumed_from IS NULL) = (resume_index = 0)),
  CHECK (resumed_from IS DISTINCT FROM id),
  CHECK (part_b IS NOT NULL OR (part_b_start_order IS NULL AND part_b_order_source IS NULL AND part_b_planned_trials IS NULL))
);

CREATE INDEX IF NOT EXISTS bcat_threshold_runs_user_study
  ON public.bcat_threshold_runs (user_id, study_id);
-- resume: the participant's runs for this session
CREATE INDEX IF NOT EXISTS bcat_threshold_runs_user_schedule
  ON public.bcat_threshold_runs (user_id, schedule_id);

CREATE TABLE IF NOT EXISTS public.bcat_threshold_trials (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id                  uuid NOT NULL REFERENCES public.bcat_threshold_runs(id) ON DELETE CASCADE,
  user_id                 uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  study_id                uuid REFERENCES public.studies(id) ON DELETE SET NULL,
  schedule_id             uuid REFERENCES public.participant_schedule(id) ON DELETE SET NULL,
  is_test                 boolean NOT NULL DEFAULT false,   -- set from the run on insert
  schema                  text    NOT NULL,                 -- 'bcat_threshold_trial/1'
  seq                     integer NOT NULL CHECK (seq >= 1),   -- order shown in this run, practice and repeats included
  phase                   text    NOT NULL CHECK (phase IN ('practice', 'main', 'repeat')),
  trial_index             integer NOT NULL CHECK (trial_index >= 1),
  repeat_of               integer,                          -- trial_index of the interrupted trial this repeats
  trial_type              text    NOT NULL,
  cell                    text    NOT NULL CHECK (cell IN ('speeding', 'slowing', 'no_change')),
  placement               text    NOT NULL,
  direction               text    CHECK (direction IN ('speeding', 'slowing')),
  is_change               boolean NOT NULL,
  cell_trial_index        integer,
  magnitude               double precision NOT NULL,        -- |ln(changed / baseline pulse)|
  requested_magnitude     double precision,
  log_ratio               double precision,
  clamped                 boolean NOT NULL DEFAULT false,
  target_dprime           double precision,
  reference_threshold     double precision,
  changed_pulse_s         double precision,
  planned_pulses_s        jsonb,
  planned_boundaries_ms   jsonb,
  delivered_boundaries_ms jsonb,
  boundary_error_ms       jsonb,
  delivered_pulses_ms     jsonb,
  -- what the participant pressed, and what the engine was given (replay uses engine_response)
  response                text    CHECK (response IN ('slowed', 'same', 'sped_up')),
  response_key            text,
  rt_ms                   double precision,
  sent_to_engine          boolean NOT NULL,
  engine_response         text    CHECK (engine_response IN ('slowed', 'same', 'sped_up')),
  interrupted             boolean NOT NULL DEFAULT false,
  interruption_reason     text,                             -- the first loss
  interruption_reasons    jsonb,                            -- every loss, once each
  repeat_queued           boolean NOT NULL DEFAULT false,
  focus_events            jsonb   NOT NULL DEFAULT '[]'::jsonb,
  n_blur                  integer,
  n_hidden                integer,
  hidden_ms               double precision,
  fullscreen_at_onset     boolean,
  shown_fullscreen        boolean,
  fullscreen_exits        integer,
  fullscreen_return_shown boolean,
  posterior               jsonb,                            -- the engine's running summary after the update
  scoring                 jsonb,
  procedure_ms            double precision,
  key_events              jsonb   NOT NULL DEFAULT '[]'::jsonb,   -- raw key-down and key-up events
  key_repeats             integer,
  key_blurs               integer,
  key_summary             jsonb,
  compliant               boolean,                          -- null: not assessed (compliance_skip says why)
  compliance_skip         text,
  compliance_coverage     double precision,
  compliance_ws_presses   integer,
  compliance_ws_press_ms  double precision,
  noncompliant_streak     integer,
  reminder_shown          boolean NOT NULL DEFAULT false,
  reminder_page_shown     boolean NOT NULL DEFAULT false,
  -- the practice gate (practice rows): the set, and on the set's last row its verdict
  practice_set            integer CHECK (practice_set >= 1),
  practice_gate           jsonb,                            -- { set, window, n, mean, threshold, verdict, completed, passed }
  practice_completed      boolean,                          -- true on the row that completes practice; resume redoes practice without one
  -- the moving average during main trials (main rows)
  coverage_moving_avg     double precision,                 -- touch, breath, vision_hold: mean coverage of the last moving_window_n assessed main trials
  ws_press_moving_share   double precision,                 -- vision: share of them with any W or S press
  moving_window_n         integer,
  break_before            jsonb,                            -- the first main row after the break: { after_main, after_seq, shown, started_at, ended_at, duration_ms }
  lost_on_reload          boolean NOT NULL DEFAULT false,   -- the engine trial on screen when the page closed, recorded on resume
  -- Part B (Stage R); all NULL in a run without Part B
  part                    text    CHECK (part IN ('A', 'B')),   -- Part B runs: threshold trials (A) or rating trials (B)
  part_b_block            integer CHECK (part_b_block >= 1),    -- Part B main and repeat rows
  part_b_item             integer CHECK (part_b_item >= 1),     -- the Part B plan's item; a repeat keeps its original's; replay uses it
  part_b_trial_type       text    CHECK (part_b_trial_type IN ('threshold', 'large', 'no_change')),
  rating_order            text    CHECK (rating_order IN ('rating_first', 'detection_first')),   -- which question came first on this trial
  rating_value            double precision,                 -- line: 0 to part_b.rating.line_max; points: 1 to n_points
  rating_first_value      double precision,                 -- the value of the first placement
  rating_n_adjustments    integer CHECK (rating_n_adjustments >= 0),   -- placements after the first
  rating_onset_ms         double precision,                 -- trial clock (ms from fixation onset)
  rating_first_place_ms   double precision,                 -- from the rating's onset
  rating_confirm_ms       double precision,                 -- from the rating's onset
  rating_events           jsonb,                            -- [{ type: place | release | confirm, t, value }], t from the rating's onset
  detection_onset_ms      double precision,                 -- trial clock; = timing.question_onset_ms
  detection_rt_ms         double precision,                 -- = rt_ms
  part_a_readout          jsonb,                            -- the engine's readout when Part A ended, on the main row whose answer ended it
  part_b_intro            jsonb,                            -- the page between the parts (a break), on the first Part B row
  block_intro             jsonb,                            -- a block's opening line { block, order, resumed, shown, started_at, ended_at, duration_ms }
  timing                  jsonb,                            -- frame and boundary diagnostics
  wallclock_start         timestamptz,                      -- participant's clock
  extra                   jsonb   NOT NULL DEFAULT '{}'::jsonb,
  received_at             timestamptz NOT NULL DEFAULT now(),
  UNIQUE (run_id, seq),
  -- what replay relies on (records.js): only main trials reach the engine
  CHECK (sent_to_engine = (phase = 'main')),
  CHECK (sent_to_engine OR engine_response IS NULL),
  CHECK (phase <> 'repeat' OR repeat_of IS NOT NULL),
  CHECK (practice_set IS NULL OR phase = 'practice'),
  CHECK (NOT lost_on_reload OR (phase = 'main' AND interrupted AND engine_response IS NULL AND response IS NULL)),
  -- Part B: its facts only on Part B rows (all 15 columns only a Part B row may fill); a Part B main row names its
  -- plan item (replay rebuilds it from there)
  CHECK (COALESCE(part, '') = 'B' OR (part_b_block IS NULL AND part_b_item IS NULL AND part_b_trial_type IS NULL
         AND rating_order IS NULL AND rating_value IS NULL AND rating_first_value IS NULL AND rating_n_adjustments IS NULL
         AND rating_onset_ms IS NULL AND rating_first_place_ms IS NULL AND rating_confirm_ms IS NULL AND rating_events IS NULL
         AND detection_onset_ms IS NULL AND detection_rt_ms IS NULL AND part_b_intro IS NULL AND block_intro IS NULL)),
  -- Part A's readout sits on the Part A main row whose answer ended Part A, nowhere else
  CHECK (part_a_readout IS NULL OR (part = 'A' AND phase = 'main')),
  -- a repeat of a Part B trial keeps its original's plan item
  CHECK (NOT (COALESCE(part, '') = 'B' AND phase = 'repeat') OR part_b_item IS NOT NULL),
  CHECK (NOT (part = 'B' AND phase = 'main') OR (part_b_item IS NOT NULL AND part_b_trial_type IS NOT NULL AND rating_order IS NOT NULL)),
  CHECK (part_b_item IS NULL OR phase IN ('main', 'repeat'))
);

-- one row per engine trial in a run; repeats reuse the trial_index of the trial they repeat
CREATE UNIQUE INDEX IF NOT EXISTS bcat_threshold_trials_run_main_trial
  ON public.bcat_threshold_trials (run_id, trial_index) WHERE phase = 'main';
CREATE INDEX IF NOT EXISTS bcat_threshold_trials_user_study
  ON public.bcat_threshold_trials (user_id, study_id);
-- Part B: one main row per plan item in a run (a second guard for replay, as run_main_trial is)
CREATE UNIQUE INDEX IF NOT EXISTS bcat_threshold_trials_run_part_b_item
  ON public.bcat_threshold_trials (run_id, part_b_item) WHERE phase = 'main' AND part = 'B';

CREATE TABLE IF NOT EXISTS public.bcat_threshold_results (
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- rule 2, the database half: one result per run, and one per resume chain
  run_id                     uuid NOT NULL UNIQUE REFERENCES public.bcat_threshold_runs(id) ON DELETE CASCADE,
  root_run_id                uuid NOT NULL UNIQUE,          -- set on insert from the run
  user_id                    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  study_id                   uuid REFERENCES public.studies(id) ON DELETE SET NULL,
  schedule_id                uuid REFERENCES public.participant_schedule(id) ON DELETE SET NULL,
  is_test                    boolean NOT NULL DEFAULT false,   -- set from the run on insert
  schema                     text    NOT NULL,              -- 'bcat_threshold_result/1'
  completed_at               timestamptz NOT NULL,          -- participant's clock
  status                     text    NOT NULL,
  engine_mode                text,
  n_rows                     integer NOT NULL,
  n_practice                 integer NOT NULL,
  n_main                     integer NOT NULL,
  n_repeats                  integer NOT NULL,
  n_interrupted              integer NOT NULL,
  n_withheld                 integer NOT NULL,
  n_noncompliant             integer NOT NULL,
  n_compliance_not_assessed  integer NOT NULL,
  n_reminder_lines           integer NOT NULL,
  n_reminder_pages           integer NOT NULL,
  n_fullscreen_exits         integer,
  n_fullscreen_return_pages  integer,
  n_interrupted_fullscreen   integer,
  fullscreen                 jsonb,
  readout                    jsonb,                         -- the engine's whole readout (after the time limit: its abort readout, aborted true)
  -- the session's own rules (records.js, makeResultRecord)
  timed_out                  boolean NOT NULL DEFAULT false,
  elapsed_ms                 double precision,              -- from the first practice trial's start, across reloads
  time_limit_ms              double precision,
  practice_completed         boolean,
  practice_passed            boolean,                       -- null for vision (no gate)
  practice_sets              integer,
  practice_gate              jsonb,                         -- every set's verdict
  break_taken                boolean,
  break_after_main           integer,
  break_duration_ms          double precision,
  break_facts                jsonb,                         -- the break: { taken, due_after_main, after_main, after_seq, shown, started_at, ended_at, duration_ms }
  moving_window              integer,
  moving_n_full_windows      integer,
  coverage_moving_avg_min    double precision,              -- touch, breath, vision_hold: over full windows only
  exclusion_flag_coverage    boolean,                       -- a full window fell below config.compliance.min_coverage; null with none
  ws_press_moving_share_max  double precision,              -- vision: recorded, no threshold
  n_runs                     integer,                       -- runs in the resume chain this result closes
  -- Part B (Stage R); NULL in a run without Part B. `readout` is then the FINAL readout, after Part B
  part_a_readout             jsonb,                         -- the engine's readout when Part A ended
  part_b_start_order         text CHECK (part_b_start_order IN ('rating_first', 'detection_first')),
  n_part_b_main              integer,                       -- Part B main rows in the chain
  n_part_b_rated             integer,                       -- Part B rows (practice, main, repeat) with a confirmed rating
  part_b_intro               jsonb,                         -- the page between the parts (a break): { shown, started_at, ended_at, duration_ms }
  part_b_completed           boolean,                       -- every planned Part B trial was shown
  -- The readout's headline numbers as columns, computed by the database from
  -- `readout` so they cannot disagree with it. A value of the wrong JSON type
  -- gives NULL here, never a refused insert. Thresholds are on the readout's
  -- scale, |ln(changed / baseline pulse)|, at the d' in threshold_definition;
  -- the interval is the run's config.engine.sdt.credible_interval (0.95).
  threshold_definition       text GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{cells,speeding,threshold,definition}'::text[]) = 'string'
         THEN readout #>> '{cells,speeding,threshold,definition}'::text[] END) STORED,
  speeding_threshold         double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{cells,speeding,threshold,x}'::text[]) = 'number'
         THEN (readout #>> '{cells,speeding,threshold,x}'::text[])::double precision END) STORED,
  speeding_threshold_ci_low  double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{cells,speeding,threshold,x_ci_low}'::text[]) = 'number'
         THEN (readout #>> '{cells,speeding,threshold,x_ci_low}'::text[])::double precision END) STORED,
  speeding_threshold_ci_high double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{cells,speeding,threshold,x_ci_high}'::text[]) = 'number'
         THEN (readout #>> '{cells,speeding,threshold,x_ci_high}'::text[])::double precision END) STORED,
  speeding_threshold_pct     double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{cells,speeding,threshold_pct_pulse_change}'::text[]) = 'number'
         THEN (readout #>> '{cells,speeding,threshold_pct_pulse_change}'::text[])::double precision END) STORED,
  speeding_censored          boolean GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{flags,censored,speeding}'::text[]) = 'boolean'
         THEN (readout #>> '{flags,censored,speeding}'::text[])::boolean END) STORED,
  speeding_n_change_trials   integer GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{cells,speeding,n_change_trials}'::text[]) = 'number'
         THEN (readout #>> '{cells,speeding,n_change_trials}'::text[])::numeric::integer END) STORED,
  speeding_stop_reason       text GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{cells,speeding,stop_reason}'::text[]) = 'string'
         THEN readout #>> '{cells,speeding,stop_reason}'::text[] END) STORED,
  slowing_threshold          double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{cells,slowing,threshold,x}'::text[]) = 'number'
         THEN (readout #>> '{cells,slowing,threshold,x}'::text[])::double precision END) STORED,
  slowing_threshold_ci_low   double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{cells,slowing,threshold,x_ci_low}'::text[]) = 'number'
         THEN (readout #>> '{cells,slowing,threshold,x_ci_low}'::text[])::double precision END) STORED,
  slowing_threshold_ci_high  double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{cells,slowing,threshold,x_ci_high}'::text[]) = 'number'
         THEN (readout #>> '{cells,slowing,threshold,x_ci_high}'::text[])::double precision END) STORED,
  slowing_threshold_pct      double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{cells,slowing,threshold_pct_pulse_change}'::text[]) = 'number'
         THEN (readout #>> '{cells,slowing,threshold_pct_pulse_change}'::text[])::double precision END) STORED,
  slowing_censored           boolean GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{flags,censored,slowing}'::text[]) = 'boolean'
         THEN (readout #>> '{flags,censored,slowing}'::text[])::boolean END) STORED,
  slowing_n_change_trials    integer GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{cells,slowing,n_change_trials}'::text[]) = 'number'
         THEN (readout #>> '{cells,slowing,n_change_trials}'::text[])::numeric::integer END) STORED,
  slowing_stop_reason        text GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{cells,slowing,stop_reason}'::text[]) = 'string'
         THEN readout #>> '{cells,slowing,stop_reason}'::text[] END) STORED,
  quality_flag               boolean GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{flags,quality_flag}'::text[]) = 'boolean'
         THEN (readout #>> '{flags,quality_flag}'::text[])::boolean END) STORED,
  p_lapse_at_least_cutoff    double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{flags,p_lapse_at_least_cutoff}'::text[]) = 'number'
         THEN (readout #>> '{flags,p_lapse_at_least_cutoff}'::text[])::double precision END) STORED,
  n_trials_total             integer GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{n_trials_total}'::text[]) = 'number'
         THEN (readout #>> '{n_trials_total}'::text[])::numeric::integer END) STORED,
  n_missing_responses        integer GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{n_missing_responses}'::text[]) = 'number'
         THEN (readout #>> '{n_missing_responses}'::text[])::numeric::integer END) STORED,
  fa_n_no_change             integer GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{false_alarms,n_no_change}'::text[]) = 'number'
         THEN (readout #>> '{false_alarms,n_no_change}'::text[])::numeric::integer END) STORED,
  fa_n_false_alarms          integer GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{false_alarms,n_false_alarms}'::text[]) = 'number'
         THEN (readout #>> '{false_alarms,n_false_alarms}'::text[])::numeric::integer END) STORED,
  aborted                    boolean GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(readout #> '{aborted}'::text[]) = 'boolean'
         THEN (readout #>> '{aborted}'::text[])::boolean END) STORED,
  -- Part B runs: Part A's headline numbers, from part_a_readout as the ones above are from readout
  part_a_speeding_threshold  double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(part_a_readout #> '{cells,speeding,threshold,x}'::text[]) = 'number'
         THEN (part_a_readout #>> '{cells,speeding,threshold,x}'::text[])::double precision END) STORED,
  part_a_speeding_threshold_ci_low double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(part_a_readout #> '{cells,speeding,threshold,x_ci_low}'::text[]) = 'number'
         THEN (part_a_readout #>> '{cells,speeding,threshold,x_ci_low}'::text[])::double precision END) STORED,
  part_a_speeding_threshold_ci_high double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(part_a_readout #> '{cells,speeding,threshold,x_ci_high}'::text[]) = 'number'
         THEN (part_a_readout #>> '{cells,speeding,threshold,x_ci_high}'::text[])::double precision END) STORED,
  part_a_speeding_censored   boolean GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(part_a_readout #> '{flags,censored,speeding}'::text[]) = 'boolean'
         THEN (part_a_readout #>> '{flags,censored,speeding}'::text[])::boolean END) STORED,
  part_a_slowing_threshold   double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(part_a_readout #> '{cells,slowing,threshold,x}'::text[]) = 'number'
         THEN (part_a_readout #>> '{cells,slowing,threshold,x}'::text[])::double precision END) STORED,
  part_a_slowing_threshold_ci_low double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(part_a_readout #> '{cells,slowing,threshold,x_ci_low}'::text[]) = 'number'
         THEN (part_a_readout #>> '{cells,slowing,threshold,x_ci_low}'::text[])::double precision END) STORED,
  part_a_slowing_threshold_ci_high double precision GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(part_a_readout #> '{cells,slowing,threshold,x_ci_high}'::text[]) = 'number'
         THEN (part_a_readout #>> '{cells,slowing,threshold,x_ci_high}'::text[])::double precision END) STORED,
  part_a_slowing_censored    boolean GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(part_a_readout #> '{flags,censored,slowing}'::text[]) = 'boolean'
         THEN (part_a_readout #>> '{flags,censored,slowing}'::text[])::boolean END) STORED,
  part_a_quality_flag        boolean GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(part_a_readout #> '{flags,quality_flag}'::text[]) = 'boolean'
         THEN (part_a_readout #>> '{flags,quality_flag}'::text[])::boolean END) STORED,
  part_a_n_trials_total      integer GENERATED ALWAYS AS (
    CASE WHEN jsonb_typeof(part_a_readout #> '{n_trials_total}'::text[]) = 'number'
         THEN (part_a_readout #>> '{n_trials_total}'::text[])::numeric::integer END) STORED,
  extra                      jsonb   NOT NULL DEFAULT '{}'::jsonb,
  received_at                timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bcat_threshold_results_user_study
  ON public.bcat_threshold_results (user_id, study_id);

COMMENT ON COLUMN public.bcat_threshold_runs.is_test IS
  'Copied on insert from the participant''s study_enrollments.is_test; whatever the client sends is replaced.';
COMMENT ON COLUMN public.bcat_threshold_runs.resumed_from IS
  'The run this one continues after a reload (same seed, engine version, config hash, arm and mode). A run is continued at most once.';
COMMENT ON COLUMN public.bcat_threshold_runs.resume_index IS
  '0 for a fresh run, then 1, 2, ... along a resume chain. Set on insert from resumed_from.';
COMMENT ON COLUMN public.bcat_threshold_runs.resume_root_id IS
  'The first run of this resume chain (this run''s own id when it is not a resume). Set on insert.';
COMMENT ON COLUMN public.bcat_threshold_runs.extra IS
  'Top-level fields of the run record that have no column of their own yet. Record = columns + extra.';
COMMENT ON COLUMN public.bcat_threshold_trials.seq IS
  'Order of everything shown in this run, practice and repeats included, from 1.';
COMMENT ON COLUMN public.bcat_threshold_trials.response IS
  'The answer the participant gave. Replay does not use it: see engine_response.';
COMMENT ON COLUMN public.bcat_threshold_trials.engine_response IS
  'What the engine was given. NULL on a main trial whose answer was withheld (interrupted) and on every practice or repeat trial. Replay uses this.';
COMMENT ON COLUMN public.bcat_threshold_trials.extra IS
  'Top-level fields of the trial record that have no column of their own yet. Record = columns + extra.';
COMMENT ON COLUMN public.bcat_threshold_results.status IS
  'completed | timed_out (past config.session.max_total_ms) | practice_failed (the practice gate) | engine_changed (a resume refused) | interruption_cap (too many interrupted trials). Only completed completes the step.';
COMMENT ON COLUMN public.bcat_threshold_trials.lost_on_reload IS
  'The engine trial on screen (or about to be) when the page closed. Recorded on resume as interrupted (page_closed), unanswered, sent to the engine as unanswered, repeated once at the end as data only. A reload on a Part B block''s opening line or during a block''s repeats records the plan''s next item here although it was never shown (accepted as designed: one engine trial per such reload).';
COMMENT ON COLUMN public.bcat_threshold_results.root_run_id IS
  'The first run of the resume chain this result closes. Unique: one result per session.';
COMMENT ON COLUMN public.bcat_threshold_results.extra IS
  'Top-level fields of the result record that have no column of their own yet. Record = columns + extra.';
COMMENT ON COLUMN public.bcat_threshold_trials.part IS
  'Part B runs only (NULL otherwise): A = the adaptive threshold trials (detection only), B = the rating trials (detection question plus one rating).';
COMMENT ON COLUMN public.bcat_threshold_trials.part_b_item IS
  'Part B: the item of the run''s Part B plan (partB.js, rebuilt from the seed, config.part_b and part_b_start_order). Main rows in item order; a repeat keeps its original''s item. Replay uses it.';
COMMENT ON COLUMN public.bcat_threshold_trials.rating_order IS
  'Part B: which question came first on this trial (rating_first: the rating, then the detection question). The block''s order; a repeat keeps its original''s.';
COMMENT ON COLUMN public.bcat_threshold_trials.rating_value IS
  'Part B: the confirmed rating. Line scale 0 to config.part_b.rating.line_max (0.1 steps); points scale 1 to n_points. NULL when no rating was asked (Part A, a trial lost on reload). The scale started empty: no default value.';
COMMENT ON COLUMN public.bcat_threshold_trials.part_a_readout IS
  'Part B runs: the engine''s readout at the end of Part A, on the main row whose answer ended Part A (once per chain).';
COMMENT ON COLUMN public.bcat_threshold_results.readout IS
  'The engine''s readout at the end (after the time limit, its abort readout: aborted true). In a Part B run it is the final readout, after Part B: its counts include the Part B trials; Part A''s own is part_a_readout.';
COMMENT ON COLUMN public.bcat_threshold_results.part_a_readout IS
  'Part B runs: the engine''s readout when Part A ended (NULL in a run without Part B, and when the session ended before Part A did).';

-- ── 2. Facts the database sets on insert ──────────────────────────────────────

CREATE OR REPLACE FUNCTION public.bcat_threshold_runs_stamp()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_is_test boolean;
  v_parent  public.bcat_threshold_runs%ROWTYPE;
BEGIN
  NEW.received_at := pg_catalog.clock_timestamp();

  -- FIXED (PGlite check, 2026-11-19): refuse another account's user_id before the
  -- enrollment lookup, so the answer is 42501 whatever that account's enrollment
  -- is, and the trigger cannot be used to learn whether an account is enrolled in
  -- a study. auth.uid() is NULL for service_role requests, which are not checked.
  IF auth.uid() IS NOT NULL AND NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'bcat_threshold_runs: user_id is not this account'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- is_test is the enrollment's. A run outside an enrollment is refused: no
  -- trial can be saved before its run, so nothing collected is lost.
  SELECT e.is_test INTO v_is_test
    FROM public.study_enrollments e
   WHERE e.study_id = NEW.study_id
     AND e.profile_id = NEW.user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'bcat_threshold_runs: no enrollment for this account in study %', NEW.study_id
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.is_test := COALESCE(v_is_test, false);

  IF NEW.resumed_from IS NULL THEN
    NEW.resume_index   := 0;
    NEW.resume_root_id := NEW.id;
  ELSE
    SELECT * INTO v_parent
      FROM public.bcat_threshold_runs p
     WHERE p.id = NEW.resumed_from;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'bcat_threshold_runs: resumed_from % is not a saved run', NEW.resumed_from
        USING ERRCODE = 'foreign_key_violation';
    END IF;
    IF v_parent.user_id        IS DISTINCT FROM NEW.user_id
       OR v_parent.study_id    IS DISTINCT FROM NEW.study_id
       OR v_parent.schedule_id IS DISTINCT FROM NEW.schedule_id THEN
      RAISE EXCEPTION 'bcat_threshold_runs: a resumed run must belong to the same participant, study and session as run %', NEW.resumed_from
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF v_parent.seed           IS DISTINCT FROM NEW.seed
       OR v_parent.engine_version IS DISTINCT FROM NEW.engine_version
       OR v_parent.config_hash    IS DISTINCT FROM NEW.config_hash
       OR v_parent.arm            IS DISTINCT FROM NEW.arm
       OR v_parent.mode           IS DISTINCT FROM NEW.mode THEN
      RAISE EXCEPTION 'bcat_threshold_runs: a resumed run must keep the seed, engine version, config hash, arm and mode of run %', NEW.resumed_from
        USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM public.bcat_threshold_results r WHERE r.run_id = NEW.resumed_from) THEN
      RAISE EXCEPTION 'bcat_threshold_runs: run % already has its result and is not resumed', NEW.resumed_from
        USING ERRCODE = 'check_violation';
    END IF;
    NEW.resume_index   := v_parent.resume_index + 1;
    NEW.resume_root_id := v_parent.resume_root_id;
  END IF;

  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.bcat_threshold_child_stamp()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_run public.bcat_threshold_runs%ROWTYPE;
BEGIN
  NEW.received_at := pg_catalog.clock_timestamp();

  SELECT * INTO v_run
    FROM public.bcat_threshold_runs r
   WHERE r.id = NEW.run_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION '%: run % was never saved', TG_TABLE_NAME, NEW.run_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF NEW.user_id IS DISTINCT FROM v_run.user_id THEN
    RAISE EXCEPTION '%: run % belongs to another account', TG_TABLE_NAME, NEW.run_id
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- recorded once, on the run
  NEW.study_id    := v_run.study_id;
  NEW.schedule_id := v_run.schedule_id;
  NEW.is_test     := v_run.is_test;

  IF TG_TABLE_NAME = 'bcat_threshold_results' THEN
    -- The result closes the session, so it belongs to the last run of the chain.
    IF EXISTS (SELECT 1 FROM public.bcat_threshold_runs c WHERE c.resumed_from = NEW.run_id) THEN
      RAISE EXCEPTION 'bcat_threshold_results: run % was continued by a later run; the result goes on the last one', NEW.run_id
        USING ERRCODE = 'check_violation';
    END IF;
    NEW.root_run_id := v_run.resume_root_id;
  END IF;

  RETURN NEW;
END;
$fn$;

REVOKE ALL ON FUNCTION public.bcat_threshold_runs_stamp()  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bcat_threshold_child_stamp() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS bcat_threshold_stamp_trg ON public.bcat_threshold_runs;
CREATE TRIGGER bcat_threshold_stamp_trg BEFORE INSERT ON public.bcat_threshold_runs
  FOR EACH ROW EXECUTE FUNCTION public.bcat_threshold_runs_stamp();
DROP TRIGGER IF EXISTS bcat_threshold_stamp_trg ON public.bcat_threshold_trials;
CREATE TRIGGER bcat_threshold_stamp_trg BEFORE INSERT ON public.bcat_threshold_trials
  FOR EACH ROW EXECUTE FUNCTION public.bcat_threshold_child_stamp();
DROP TRIGGER IF EXISTS bcat_threshold_stamp_trg ON public.bcat_threshold_results;
CREATE TRIGGER bcat_threshold_stamp_trg BEFORE INSERT ON public.bcat_threshold_results
  FOR EACH ROW EXECUTE FUNCTION public.bcat_threshold_child_stamp();

-- ── 3. RLS: participants insert and read their own rows; the lab reads all ────
-- Reading own rows is needed: an insert returns its id, and a reload resumes by
-- reading the session's runs, their trials in seq order, and whether a result
-- exists. No UPDATE or DELETE policy: nobody changes or removes a row through
-- the API.

ALTER TABLE public.bcat_threshold_runs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bcat_threshold_trials  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bcat_threshold_results ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own rows: insert" ON public.bcat_threshold_runs;
CREATE POLICY "own rows: insert" ON public.bcat_threshold_runs
  FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "own rows: read" ON public.bcat_threshold_runs;
CREATE POLICY "own rows: read" ON public.bcat_threshold_runs
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "bcat_threshold_runs: lab read" ON public.bcat_threshold_runs;
CREATE POLICY "bcat_threshold_runs: lab read" ON public.bcat_threshold_runs
  FOR SELECT TO authenticated USING ((select public.my_role()) = 'lab');

DROP POLICY IF EXISTS "own rows: insert" ON public.bcat_threshold_trials;
CREATE POLICY "own rows: insert" ON public.bcat_threshold_trials
  FOR INSERT TO authenticated WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (SELECT 1 FROM public.bcat_threshold_runs r
                 WHERE r.id = bcat_threshold_trials.run_id AND r.user_id = (select auth.uid())));
DROP POLICY IF EXISTS "own rows: read" ON public.bcat_threshold_trials;
CREATE POLICY "own rows: read" ON public.bcat_threshold_trials
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "bcat_threshold_trials: lab read" ON public.bcat_threshold_trials;
CREATE POLICY "bcat_threshold_trials: lab read" ON public.bcat_threshold_trials
  FOR SELECT TO authenticated USING ((select public.my_role()) = 'lab');

DROP POLICY IF EXISTS "own rows: insert" ON public.bcat_threshold_results;
CREATE POLICY "own rows: insert" ON public.bcat_threshold_results
  FOR INSERT TO authenticated WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (SELECT 1 FROM public.bcat_threshold_runs r
                 WHERE r.id = bcat_threshold_results.run_id AND r.user_id = (select auth.uid())));
DROP POLICY IF EXISTS "own rows: read" ON public.bcat_threshold_results;
CREATE POLICY "own rows: read" ON public.bcat_threshold_results
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "bcat_threshold_results: lab read" ON public.bcat_threshold_results;
CREATE POLICY "bcat_threshold_results: lab read" ON public.bcat_threshold_results
  FOR SELECT TO authenticated USING ((select public.my_role()) = 'lab');

-- ── 4. Grants (new tables get none by default from 2026-10-30) ────────────────
-- Append-only: no UPDATE or DELETE for anyone through the API, and nothing for
-- anon. Clear whatever the project's defaults added first, as Foggy Valleys did.

REVOKE ALL ON public.bcat_threshold_runs, public.bcat_threshold_trials, public.bcat_threshold_results
  FROM anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.bcat_threshold_runs    TO authenticated;
GRANT SELECT, INSERT ON public.bcat_threshold_trials  TO authenticated;
GRANT SELECT, INSERT ON public.bcat_threshold_results TO authenticated;
GRANT SELECT, INSERT ON public.bcat_threshold_runs    TO service_role;
GRANT SELECT, INSERT ON public.bcat_threshold_trials  TO service_role;
GRANT SELECT, INSERT ON public.bcat_threshold_results TO service_role;

-- ── 5. Never overwrite (rule 5) ────────────────────────────────────────────────

DROP TRIGGER IF EXISTS forbid_response_overwrite_trg ON public.bcat_threshold_runs;
CREATE TRIGGER forbid_response_overwrite_trg BEFORE UPDATE ON public.bcat_threshold_runs
  FOR EACH ROW EXECUTE FUNCTION public.forbid_response_overwrite();
DROP TRIGGER IF EXISTS forbid_response_overwrite_trg ON public.bcat_threshold_trials;
CREATE TRIGGER forbid_response_overwrite_trg BEFORE UPDATE ON public.bcat_threshold_trials
  FOR EACH ROW EXECUTE FUNCTION public.forbid_response_overwrite();
DROP TRIGGER IF EXISTS forbid_response_overwrite_trg ON public.bcat_threshold_results;
CREATE TRIGGER forbid_response_overwrite_trg BEFORE UPDATE ON public.bcat_threshold_results
  FOR EACH ROW EXECUTE FUNCTION public.forbid_response_overwrite();
