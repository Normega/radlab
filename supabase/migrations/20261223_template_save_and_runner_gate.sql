-- 2026-12-23. Two functions for the study admin (main radlab).
--
-- 1. save_session_template(): the Session Builder deleted a template's steps, then
--    inserted the new list, as two separate requests, and ignored an error from
--    the first. A failure in between left live participants an empty session. Now
--    one transaction: the whole list is replaced, or nothing changes.
-- 2. admin_session_block(): lets the in-lab runner (StudySessionRunner) ask the
--    hard gate, which signed-in accounts cannot call directly. It returns the
--    reason a session is closed, or NULL; it decides nothing itself.

BEGIN;

-- SECURITY INVOKER: the tables' own row policies (lab write) decide who may save.
CREATE OR REPLACE FUNCTION public.save_session_template(
  p_id uuid, p_label text, p_description text, p_folder text, p_nodes jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  v_id uuid := p_id;
  v_n  int;
BEGIN
  IF COALESCE(btrim(p_label), '') = '' THEN RAISE EXCEPTION 'Label is required.'; END IF;
  IF jsonb_typeof(COALESCE(p_nodes, '[]'::jsonb)) <> 'array' THEN RAISE EXCEPTION 'steps must be a list'; END IF;

  IF v_id IS NULL THEN
    INSERT INTO session_templates (label, description, folder)
    VALUES (btrim(p_label), NULLIF(btrim(p_description), ''), NULLIF(btrim(p_folder), ''))
    RETURNING id INTO v_id;
  ELSE
    UPDATE session_templates
       SET label = btrim(p_label), description = NULLIF(btrim(p_description), ''), folder = NULLIF(btrim(p_folder), '')
     WHERE id = v_id;
    -- Zero rows means the template is gone or this account may not edit it.
    IF NOT FOUND THEN RAISE EXCEPTION 'This session template could not be saved: it no longer exists, or you do not have access to edit it.'; END IF;
    DELETE FROM session_template_nodes WHERE session_template_id = v_id;
  END IF;

  -- Every column a step carries (src/lib/templateNodes.js). A new one goes here too.
  INSERT INTO session_template_nodes
    (session_template_id, order_index, label, activity_id, questionnaire_id, module_id, shuffle_group, show_if, debrief_form_id)
  SELECT v_id, (n.ord - 1)::int, r.label, r.activity_id, r.questionnaire_id, r.module_id, r.shuffle_group,
         NULLIF(r.show_if, 'null'::jsonb), r.debrief_form_id
    FROM jsonb_array_elements(COALESCE(p_nodes, '[]'::jsonb)) WITH ORDINALITY AS n(node, ord)
   CROSS JOIN LATERAL jsonb_populate_record(NULL::session_template_nodes, n.node) AS r;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> jsonb_array_length(COALESCE(p_nodes, '[]'::jsonb)) THEN
    RAISE EXCEPTION 'Not every step was saved, so nothing was changed.';
  END IF;

  RETURN v_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.save_session_template(uuid, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_session_template(uuid, text, text, text, jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_session_block(p_schedule_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT (COALESCE(public.my_role(), '') = 'lab' OR public.is_super_admin()) THEN
    RAISE EXCEPTION 'forbidden: lab only';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM participant_schedule WHERE id = p_schedule_id) THEN
    RAISE EXCEPTION 'no such session row';
  END IF;
  RETURN public.schedule_row_block_reason(p_schedule_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_session_block(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_session_block(uuid) TO authenticated, service_role;

COMMIT;
