-- Delete the "Liliana Study 3 — Live Test" study (bf080651-7967-48f6-ae7e-10d25ff123d4).
--
-- Norm's decision, 2026-12-03: he pressed Delete on /admin/studies and it failed with
--   update or delete on table "study_enrollments" violates foreign key constraint
--   "liliana_demographics_enrollment_id_fkey" on table "liliana_demographics"
-- liliana_demographics.enrollment_id has no ON DELETE action, and lab users can read
-- that table but have no DELETE policy on it, so the button can never clear it.
--
-- What it held: the July–September pre-launch clone of the dry-run graph, used to test
-- the study before Liliana Study 3 and its paid route went live. 23 enrollments, all
-- test accounts (sequential 9091xx ids, SIM_, %survey_code placeholders), 370 schedule
-- rows, 0 active links, 0 child studies, 4 liliana_demographics rows. No code in src/,
-- supabase/functions/, api/ or scripts/ references the id. The real studies
-- ("Liliana Study 3", "Liliana Study 3 — Paid") are untouched.
--
-- Rehearsed first in a rolled-back transaction: 4 demographics rows removed, then the
-- study delete cascades cleanly and leaves no profile pointing at it.
--
-- service_role claims: deleting the study sets profiles.study_id to NULL (ON DELETE
-- SET NULL), and prevent_self_privilege_escalation() refuses that change unless the
-- caller is lab, super_admin or service_role.

SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);

DELETE FROM public.liliana_demographics d
 USING public.study_enrollments e
 WHERE e.id = d.enrollment_id
   AND e.study_id = 'bf080651-7967-48f6-ae7e-10d25ff123d4';

DELETE FROM public.studies
 WHERE id = 'bf080651-7967-48f6-ae7e-10d25ff123d4'
   AND name = 'Liliana Study 3 — Live Test';
