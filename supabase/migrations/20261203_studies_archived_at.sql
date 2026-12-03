-- Archive studies off the /admin/studies list (Norm, 2026-12-03: "the list is getting crowded").
--
-- Archiving only HIDES a study. It never stops one: `active` remains the only switch
-- (CLAUDE.md, "Disabling a study"). In August, "archiving" a study changed only a label
-- while the cron kept emailing its participants. So an archived study must already be
-- off, and the database holds that rule, not just the button:
--   * you can archive only a study with active = false;
--   * you cannot switch an archived study back on (unarchive it first).
-- Norm chose this over "archive also stops the study" (2026-12-03).
--
-- Adds a column to an existing table, so no new grants are needed (the table's grants
-- cover new columns). Existing lab RLS ("studies: lab full access") covers the write.

ALTER TABLE public.studies
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

COMMENT ON COLUMN public.studies.archived_at IS
  'Set when a lab member archives the study (hidden from /admin/studies by default). '
  'Hide only: never stops a study. CHECK studies_archived_must_be_inactive keeps archived studies off.';

ALTER TABLE public.studies
  ADD CONSTRAINT studies_archived_must_be_inactive
  CHECK (archived_at IS NULL OR active = false);
