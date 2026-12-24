-- The scheduled jobs' access key moves out of the job text and into the vault.
--
-- Three pg_cron jobs (check_schedule, ripple_reminder, buddy_send) call Edge
-- Functions and must present the project's service key. It was written into each
-- job's command, and pg_cron copies the command into cron.job_run_details on
-- every run, so the key also sat in 27,321 rows of run history.
--
-- Now it is stored once, encrypted, in Supabase Vault as
-- 'edge_function_service_key' (dashboard: Integrations > Vault), and read at the
-- moment of the call by cron_call_function(). Nothing in this file is a secret:
-- the key is moved inside Postgres, from the job to the vault.
--
-- When the service key is changed, update it in ONE place (never in a file):
--   SELECT vault.update_secret(
--     (SELECT id FROM vault.secrets WHERE name = 'edge_function_service_key'), '<new key>');
--
-- Fails loudly: with no key in the vault the job errors, which cron records as
-- 'failed' and /admin/diagnostics shows, rather than sending an empty header.

BEGIN;

-- 1. The key, copied from the working job. Refuses to run on anything unexpected.
DO $$
DECLARE v_keys text[];
BEGIN
  IF EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'edge_function_service_key') THEN RETURN; END IF;
  SELECT array_agg(DISTINCT (regexp_match(command, 'sb_secret_[A-Za-z0-9_-]+'))[1]) INTO v_keys
    FROM cron.job WHERE command ~ 'sb_secret_';
  IF coalesce(array_length(v_keys, 1), 0) <> 1 THEN
    RAISE EXCEPTION 'expected one service key across the jobs, found %', coalesce(array_length(v_keys, 1), 0);
  END IF;
  PERFORM vault.create_secret(v_keys[1], 'edge_function_service_key',
    'Service key that scheduled jobs present to Edge Functions. Read only by cron_call_function().');
END $$;

-- 2. The one way a scheduled job calls an Edge Function.
CREATE OR REPLACE FUNCTION public.cron_call_function(p_name text, p_body jsonb DEFAULT '{}'::jsonb)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE v_key text;
BEGIN
  IF p_name !~ '^[a-z][a-z0-9_-]*$' THEN
    RAISE EXCEPTION 'cron_call_function: % is not a function name', p_name;
  END IF;
  SELECT decrypted_secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'edge_function_service_key';
  IF coalesce(v_key, '') = '' THEN
    RAISE EXCEPTION 'cron_call_function: the vault has no edge_function_service_key';
  END IF;
  RETURN net.http_post(
    url     := 'https://qajrlfqoicfcfhthsfay.supabase.co/functions/v1/' || p_name,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body    := p_body,
    -- check_schedule can take 25 s; at the default 5 s its answer was never recorded.
    timeout_milliseconds := 60000
  );
END;
$function$;
-- It holds the service key's power, so nobody but the database owner (who runs
-- the cron jobs) may call it: not the browser, and not the service role either.
REVOKE ALL ON FUNCTION public.cron_call_function(text, jsonb) FROM PUBLIC, anon, authenticated, service_role;

-- 3. The jobs. Same schedules, no key.
SELECT cron.alter_job((SELECT jobid FROM cron.job WHERE jobname = 'check-schedule-every-15min'),
  command => $cmd$SELECT public.cron_call_function('check_schedule')$cmd$);
SELECT cron.alter_job((SELECT jobid FROM cron.job WHERE jobname = 'ripple-reminders-hourly'),
  command => $cmd$SELECT public.cron_call_function('ripple_reminder')$cmd$);
SELECT cron.alter_job((SELECT jobid FROM cron.job WHERE jobname = 'buddy-send-hourly'),
  command => $cmd$SELECT public.cron_call_function('buddy_send')$cmd$);

-- 4. The old copies in the run history. The rows stay; only the key goes.
UPDATE cron.job_run_details
   SET command = regexp_replace(command, '(sb_secret_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_.-]{20,})', '<key removed 2026-12-23>', 'g')
 WHERE command ~ '(sb_secret_|eyJ)';

-- 5. /admin/diagnostics recognises the new arrangement, and stops calling the
--    jobs that only run SQL 'unrecognised' errors.
CREATE OR REPLACE FUNCTION public.admin_service_diagnostics()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now       timestamptz := now();
  v_today     date        := (now() AT TIME ZONE 'America/Toronto')::date;
  v_cron      jsonb;
  v_http_rows jsonb;
  v_retained  integer;
  v_oldest    timestamptz;
  v_non2xx    integer;
  v_email     jsonb;
  v_ripple    jsonb;
BEGIN
  -- Same gate as the rest of /admin/users' RPCs: hiding the sidebar link is
  -- tidiness, this is the actual boundary.
  IF NOT is_super_admin() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  -- ── Scheduled jobs ─────────────────────────────────────────────────────────
  WITH last_run AS (
    SELECT DISTINCT ON (jobid) jobid, start_time, status, return_message
      FROM cron.job_run_details
      ORDER BY jobid, start_time DESC
  ), j AS (
    SELECT
      c.jobid,
      c.jobname,
      c.schedule,
      c.active,
      coalesce(substring(c.command from 'cron_call_function\(''([a-zA-Z0-9_-]+)'''),
               substring(c.command from 'functions/v1/([a-zA-Z0-9_-]+)')) AS target,
      -- 'vault' is the only right answer for a job that calls an Edge Function.
      -- A job that only runs SQL carries no key and needs none.
      CASE WHEN c.command ~ '(sb_secret_|eyJ)' THEN 'key in job text'
           WHEN c.command ~ 'cron_call_function\(' THEN
             CASE WHEN EXISTS (SELECT 1 FROM vault.secrets s WHERE s.name = 'edge_function_service_key')
                  THEN 'vault' ELSE 'vault key missing' END
           WHEN c.command ~ 'http_post' THEN 'unrecognised'
           ELSE 'none needed' END                                    AS credential,
      -- Crude on purpose: '*/N * * * *' -> N minutes, '<m> * * * *' -> hourly,
      -- anything else -> no staleness opinion rather than a wrong one.
      CASE WHEN c.schedule ~ '^\*/\d+ '  THEN ((regexp_match(c.schedule, '^\*/(\d+) '))[1])::int
           WHEN c.schedule ~ '^\d+ \* '  THEN 60
           ELSE NULL END                                             AS expected_minutes,
      lr.start_time,
      lr.status                                                      AS run_status,
      lr.return_message
    FROM cron.job c
    LEFT JOIN last_run lr ON lr.jobid = c.jobid
  )
  SELECT jsonb_agg(x ORDER BY x->>'jobname') INTO v_cron
  FROM (
    SELECT jsonb_build_object(
      'jobname',            j.jobname,
      'schedule',           j.schedule,
      'active',             j.active,
      'target',             j.target,
      'credential',         j.credential,
      'expected_minutes',   j.expected_minutes,
      'last_run_at',        j.start_time,
      'minutes_since_run',  CASE WHEN j.start_time IS NULL THEN NULL
                                 ELSE floor(extract(epoch FROM (v_now - j.start_time)) / 60)::int END,
      'last_run_status',    j.run_status,
      'last_run_message',   left(coalesce(j.return_message, ''), 80),
      'has_signature',      EXISTS (SELECT 1 FROM diag_signatures() s WHERE s.target = j.target),
      'last_confirmed_2xx', (
        SELECT max(r.created) FROM net._http_response r
         WHERE r.status_code BETWEEN 200 AND 299
           AND diag_response_target(r.content) = j.target
      ),
      'verdict', CASE
        WHEN NOT j.active                                THEN 'off'
        WHEN j.credential NOT IN ('vault', 'none needed') THEN 'error'
        WHEN j.run_status IS DISTINCT FROM 'succeeded'   THEN 'error'
        WHEN j.expected_minutes IS NOT NULL
             AND j.start_time < v_now - make_interval(mins => j.expected_minutes * 3)
                                                         THEN 'stale'
        ELSE 'ok' END,
      'note', CASE
        WHEN NOT j.active                              THEN 'Job is disabled.'
        WHEN j.credential = 'key in job text'          THEN 'The service key is written into the job. Call cron_call_function() instead, which reads it from the vault.'
        WHEN j.credential = 'vault key missing'        THEN 'The vault has no secret named edge_function_service_key, so every run fails.'
        WHEN j.credential = 'unrecognised'             THEN 'Calls a URL without going through cron_call_function().'
        WHEN j.run_status IS DISTINCT FROM 'succeeded' THEN 'Last enqueue did not succeed.'
        ELSE NULL END
    ) AS x
    FROM j
  ) s;

  -- ── HTTP responses (short, ephemeral window) ───────────────────────────────
  SELECT count(*),
         min(created),
         count(*) FILTER (WHERE status_code IS NOT NULL
                            AND (status_code < 200 OR status_code >= 300))
    INTO v_retained, v_oldest, v_non2xx
    FROM net._http_response;

  SELECT jsonb_agg(x ORDER BY x->>'created' DESC) INTO v_http_rows
  FROM (
    SELECT jsonb_build_object(
      'created',      r.created,
      'status_code',  r.status_code,
      'error_msg',    r.error_msg,
      'target_guess', diag_response_target(r.content),
      'snippet',      left(coalesce(r.content, ''), 110)
    ) AS x
    FROM net._http_response r
    WHERE r.status_code IS NOT NULL      -- the paired null rows are enqueue artefacts
    ORDER BY r.created DESC
    LIMIT 20
  ) t;

  -- ── Durable outcome checks: the participant email engine ───────────────────
  SELECT jsonb_build_object(
    'sent_24h',       count(*) FILTER (WHERE status = 'sent'       AND sent_at > v_now - interval '24 hours' AND NOT is_test),
    'failed_24h',     count(*) FILTER (WHERE status = 'failed'     AND sent_at > v_now - interval '24 hours' AND NOT is_test),
    'suppressed_24h', count(*) FILTER (WHERE status = 'suppressed' AND sent_at > v_now - interval '24 hours' AND NOT is_test),
    'sent_7d',        count(*) FILTER (WHERE status = 'sent'       AND sent_at > v_now - interval '7 days'   AND NOT is_test),
    'failed_7d',      count(*) FILTER (WHERE status = 'failed'     AND sent_at > v_now - interval '7 days'   AND NOT is_test),
    'last_sent_at',   max(sent_at) FILTER (WHERE status = 'sent' AND NOT is_test)
  ) INTO v_email
  FROM message_log;

  v_email := v_email || jsonb_build_object(
    -- The canary. Step 0b does NOT sweep 'pending' (it only terminal-izes
    -- 'link_sent'/'unlocked'); what matters is that the send pass selects
    -- `scheduled_date <= today`, so a row still 'pending' with a past date is one
    -- the engine has not gotten to. Withdrawn enrollments are excluded because
    -- pass 0c skips them forever by design, leaving permanent residue — 48 rows
    -- across 4 withdrawn Liliana Live Test participants when this was written,
    -- which is exactly what made the first version of this canary read 48
    -- instead of 0.
    'overdue_pending',   (SELECT count(*) FROM participant_schedule ps
                           WHERE ps.status = 'pending' AND ps.scheduled_date < v_today
                             AND NOT EXISTS (SELECT 1 FROM study_enrollments se
                                              WHERE se.profile_id = ps.participant_id
                                                AND se.study_id   = ps.study_id
                                                AND se.status     = 'withdrawn')),
    -- Shown separately so the residue is visible without being alarming.
    'withdrawn_residue', (SELECT count(*) FROM participant_schedule ps
                           WHERE ps.status = 'pending' AND ps.scheduled_date < v_today
                             AND EXISTS (SELECT 1 FROM study_enrollments se
                                          WHERE se.profile_id = ps.participant_id
                                            AND se.study_id   = ps.study_id
                                            AND se.status     = 'withdrawn')),
    'due_today_pending', (SELECT count(*) FROM participant_schedule
                           WHERE status = 'pending' AND scheduled_date = v_today),
    'links_open',        (SELECT count(*) FROM participant_schedule WHERE status = 'link_sent')
  );

  -- ── Durable outcome checks: Ripple reminders ───────────────────────────────
  SELECT jsonb_build_object(
    'total',             count(*),
    'reminders_on',      count(*) FILTER (WHERE reminder_enabled),
    'ever_reminded',     count(*) FILTER (WHERE last_reminder_sent_on IS NOT NULL),
    'reminded_today',    count(*) FILTER (WHERE last_reminder_sent_on = v_today),
    'last_reminder_any', max(last_reminder_sent_on),
    'oldest_checkin',    min(last_checkin_on),
    'newest_checkin',    max(last_checkin_on)
  ) INTO v_ripple
  FROM ripples;

  RETURN jsonb_build_object(
    'generated_at', v_now,
    'today',        v_today,
    'cron',         coalesce(v_cron, '[]'::jsonb),
    'http', jsonb_build_object(
      'retained_rows',  v_retained,
      'oldest',         v_oldest,
      'non_2xx_count',  v_non2xx,
      'rows',           coalesce(v_http_rows, '[]'::jsonb)
    ),
    'email',  v_email,
    'ripple', v_ripple
  );
END;
$$;

-- Verify: no key left anywhere cron writes.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE command ~ '(sb_secret_|eyJ)')
     OR EXISTS (SELECT 1 FROM cron.job_run_details WHERE command ~ '(sb_secret_|eyJ)') THEN
    RAISE EXCEPTION 'a key is still in the cron tables';
  END IF;
END $$;

COMMIT;
