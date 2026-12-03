-- ============================================================================
-- APPLIED 2026-12-03 (MCP apply_migration, on Norm's OK, after the code reached main). Written on branch bcat-welcome; to be applied AFTER the code that reads the
-- column is merged to main (CLAUDE.md, "merge first, deploy second"). The code tolerates the column being absent or
-- NULL, so merging first changes nothing any participant sees.
-- ============================================================================
--
-- A study's welcome page, shown before anything else in the session (Norm, 2026-12-03, for the BCAT two-part pool
-- study "Sensory Attention Study"): the time it takes, that it needs a computer with a keyboard, a quiet place; and a
-- phone, tablet or small-screen visitor is stopped there, before the consent form, instead of after it in the task.
--
--   1. studies.welcome_page (text, NULL): the name of a welcome page defined in code, src/lib/welcomePages.js. The
--      words live in code (reviewed and versioned with the other participant text); the column only says which page a
--      study shows. NULL, which every existing study gets, shows nothing: no study's sessions change but the one below.
--      SessionEntry reads it under the participant's own session ("studies: enrolled participant read"), after the
--      hard gates and before the screener and consent, and only while the enrollment has no consent_date. It is not a
--      gate and is not in schedule_row_block_reason: a failed read shows no page and the session goes on.
--   2. The BCAT two-part pool study (d8356aff..., "Sensory Attention Study") shows page 'bcat_pool'.
--
-- Additive only: one nullable column, no default, no backfill; one UPDATE of one study row. No response, enrollment,
-- schedule or link row is touched. get_session_by_token is unchanged. Reversible:
--   UPDATE public.studies SET welcome_page = NULL WHERE id = 'd8356aff-e801-5ab1-865c-16613bd686e5';
--   ALTER TABLE public.studies DROP COLUMN welcome_page;

BEGIN;

ALTER TABLE public.studies ADD COLUMN IF NOT EXISTS welcome_page text
  CHECK (welcome_page IS NULL OR welcome_page ~ '^[a-z0-9_]+$');
COMMENT ON COLUMN public.studies.welcome_page IS
  'Name of a welcome page defined in src/lib/welcomePages.js, shown by SessionEntry before the screener and consent (until consent is recorded). NULL: none. 20261203_study_welcome_page.sql.';

UPDATE public.studies SET welcome_page = 'bcat_pool' WHERE id = 'd8356aff-e801-5ab1-865c-16613bd686e5';

DO $$ BEGIN
  IF (SELECT count(*) FROM public.studies WHERE welcome_page IS NOT NULL) <> 1 THEN
    RAISE EXCEPTION 'study welcome page: expected exactly one study with a welcome page';
  END IF;
END $$;

COMMIT;
