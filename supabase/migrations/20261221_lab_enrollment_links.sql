-- In-lab enrollment for studies that run from a session link, and test participants kept out of the
-- randomization. Norm, 2026-12-21, at the first Breath Attention lab session: participants are enrolled by
-- the RA in the lab (study page -> Enroll New Participant), not through SONA, so that screen must start a
-- session that works; and it records the SONA ID, or "Test participant" instead, which must not use the real
-- randomization.
--
-- 1. admin_session_link(schedule_id): the session link for one participant's session row, for the RA to
--    open on the lab computer. Studies with mid-session assignment slots (studies.assignment_slot_rules;
--    Breath Attention) cannot run in the old admin runner (StudySessionRunner), which has no slot rules and
--    is signed in as the RA, so route_by_score / draw_assignment cannot work there. EnrollmentPanel opens
--    the participant's own link instead: the same path, hard gates and resume as every other session.
--    Like every path that hands out a session link it asks schedule_row_block_reason first and mints
--    nothing if the session is closed; an error in the check raises, so it fails closed
--    (CLAUDE.md "Hard gates", rule 1-2; supabase/functions/hardGates.test.mjs checks the order).
--
-- 2. draw_assignment: a participant whose enrollment in the study is flagged is_test now gets an arm at
--    random, recorded with draw_index NULL, instead of the next draw of the study's sequence. Until now the
--    test flag kept a participant out of baseline_cap and marked their data, but they still consumed real
--    draws. draw_index NULL rows are already ignored by the max(draw_index)+1 that numbers real draws (the
--    preset cells of scripts/bre/make_test_link.mjs rely on the same thing), so real participants' sequence
--    is untouched. route_by_score is a rule, not randomization, and is unchanged: a test participant is
--    routed by their own scores.

-- ── 1. admin_session_link ────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_session_link(p_schedule_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_row     participant_schedule%rowtype;
  v_reason  text;
  v_hours   int;
  v_link    uuid;
  v_token   text;
  v_expires timestamptz;
BEGIN
  IF NOT (public.my_role() = 'lab' OR public.is_super_admin()) THEN
    RAISE EXCEPTION 'forbidden: lab only';
  END IF;

  SELECT * INTO v_row FROM participant_schedule WHERE id = p_schedule_id;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'no such session row';
  END IF;
  IF v_row.completed_at IS NOT NULL THEN
    RAISE EXCEPTION 'this session is already complete';
  END IF;

  -- The gate, before any link exists. An error in it propagates: nothing is minted.
  v_reason := public.schedule_row_block_reason(p_schedule_id);
  IF v_reason IS NOT NULL THEN
    RAISE EXCEPTION 'No link was made: the session is closed (%).', v_reason;
  END IF;

  -- The row's live link if it has one (a reopened tab resumes from the same token), else a new one.
  SELECT id, token, expires_at INTO v_link, v_token, v_expires
    FROM participant_links
   WHERE schedule_id = p_schedule_id AND status = 'active' AND expires_at > now()
   ORDER BY created_at DESC NULLS LAST
   LIMIT 1;

  IF v_link IS NULL THEN
    SELECT COALESCE(st.link_expires_hours, 48) INTO v_hours
      FROM study_sessions st WHERE st.id = v_row.study_session_id;

    INSERT INTO participant_links (schedule_id, participant_id, study_id, status, expires_at)
    VALUES (p_schedule_id, v_row.participant_id, v_row.study_id, 'active',
            now() + make_interval(hours => COALESCE(v_hours, 48)))
    RETURNING id, token, expires_at INTO v_link, v_token, v_expires;

    UPDATE participant_schedule
       SET link_id = v_link,
           status  = CASE WHEN status = 'pending' THEN 'link_sent' ELSE status END
     WHERE id = p_schedule_id;
  END IF;

  RETURN jsonb_build_object('token', v_token, 'expires_at', v_expires);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_session_link(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_session_link(uuid) TO authenticated, service_role;

-- ── 2. draw_assignment: test participants draw outside the sequence ───────────────────────────────────
-- Identical to the live definition except the block marked 20261221.
CREATE OR REPLACE FUNCTION public.draw_assignment(p_study_id uuid, p_slot_key text, p_participant_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_participant uuid;
  v_existing    participant_assignments%rowtype;
  v_arms        jsonb;
  v_kind        text := 'randomize';
  v_node        jsonb;
  v_seed        text;
  v_draw_index  int;
  v_n           int;
  v_cycle       int;
  v_pos         int;
  v_indices     int[];
  v_i           int;
  v_j           int;
  v_tmp         int;
  v_value       jsonb;
begin
  if p_participant_id is not null then
    if auth.role() <> 'service_role' then
      raise exception 'draw_assignment: p_participant_id override requires service_role';
    end if;
    v_participant := p_participant_id;
  else
    v_participant := auth.uid();
    if v_participant is null then
      raise exception 'draw_assignment: not authenticated';
    end if;
  end if;

  select * into v_existing
    from participant_assignments
    where study_id = p_study_id
      and participant_id = v_participant
      and node_id = p_slot_key;
  if found then
    return jsonb_build_object('value', v_existing.value, 'draw_index', v_existing.draw_index);
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_study_id::text || ':' || p_slot_key, 0));

  select * into v_existing
    from participant_assignments
    where study_id = p_study_id
      and participant_id = v_participant
      and node_id = p_slot_key;
  if found then
    return jsonb_build_object('value', v_existing.value, 'draw_index', v_existing.draw_index);
  end if;

  -- Slots set mid-session (studies.assignment_slot_rules, 20261123_route_by_score_lazy_draws.sql).
  declare
    v_rule jsonb;
    v_cond jsonb;
  begin
    select assignment_slot_rules -> p_slot_key into v_rule from studies where id = p_study_id;
    if v_rule ->> 'assign' = 'rule' then
      raise exception 'draw_assignment: slot "%" is set by a rule (route_by_score), not drawn', p_slot_key;
    end if;
    if v_rule ? 'draw_if' then
      select value into v_cond from participant_assignments
       where study_id = p_study_id and participant_id = v_participant
         and node_id = v_rule -> 'draw_if' ->> 'slot';
      if v_cond is null or not ((v_rule -> 'draw_if' -> 'in') @> jsonb_build_array(v_cond)) then
        raise exception 'draw_assignment: slot "%" is not drawn for this participant (draw_if)', p_slot_key;
      end if;
    end if;
  end;

  select assignment_slots -> p_slot_key into v_arms
    from studies where id = p_study_id;

  if v_arms is null then
    select elem into v_node
      from studies s, jsonb_array_elements(s.design_graph -> 'nodes') elem
      where s.id = p_study_id and elem ->> 'id' = p_slot_key;

    if v_node is null then
      raise exception 'draw_assignment: slot "%" not found in assignment_slots or design_graph', p_slot_key;
    end if;

    if v_node ->> 'type' = 'randomize' then
      v_kind := 'randomize';
      select jsonb_agg(arm -> 'group') into v_arms
        from jsonb_array_elements(v_node -> 'arms') arm,
             generate_series(1, coalesce((arm ->> 'weight')::int, 1));

    elsif v_node ->> 'type' = 'counterbalance' then
      v_kind := 'counterbalance';

      if jsonb_array_length(v_node -> 'block_ids') > 6 then
        raise exception 'draw_assignment: counterbalance "%" has more than 6 blocks (% ! permutations) — reduce block count', p_slot_key, jsonb_array_length(v_node -> 'block_ids');
      end if;

      with recursive perms as (
        select jsonb_build_array(elem) as perm, jsonb_build_array(elem) as used
          from jsonb_array_elements(v_node -> 'block_ids') elem
        union all
        select p.perm || elem, p.used || elem
          from perms p, jsonb_array_elements(v_node -> 'block_ids') elem
          where not (p.used @> jsonb_build_array(elem))
            and jsonb_array_length(p.perm) < jsonb_array_length(v_node -> 'block_ids')
      )
      select jsonb_agg(perm) into v_arms
        from perms
        where jsonb_array_length(perm) = jsonb_array_length(v_node -> 'block_ids');

    else
      raise exception 'draw_assignment: node "%" is not a randomize or counterbalance node', p_slot_key;
    end if;
  end if;

  if v_arms is null or jsonb_typeof(v_arms) <> 'array' or jsonb_array_length(v_arms) < 2 then
    raise exception 'draw_assignment: slot "%" has no valid arms (need a jsonb array of >= 2)', p_slot_key;
  end if;

  -- 20261221: a test participant (every enrollment of theirs in this study is_test) gets an arm at random,
  -- outside the sequence: draw_index NULL, which the max(draw_index)+1 below ignores.
  if exists (select 1 from study_enrollments e
              where e.study_id = p_study_id and e.profile_id = v_participant)
     and not exists (select 1 from study_enrollments e
                      where e.study_id = p_study_id and e.profile_id = v_participant
                        and e.is_test is not true) then
    v_value := v_arms -> floor(random() * jsonb_array_length(v_arms))::int;
    begin
      insert into participant_assignments
        (participant_id, study_id, node_id, kind, value, draw_index)
      values
        (v_participant, p_study_id, p_slot_key, v_kind, v_value, null);
    exception when unique_violation then
      select * into v_existing
        from participant_assignments
        where study_id = p_study_id
          and participant_id = v_participant
          and node_id = p_slot_key;
      if found then
        return jsonb_build_object('value', v_existing.value, 'draw_index', v_existing.draw_index);
      end if;
      raise;
    end;
    return jsonb_build_object('value', v_value, 'draw_index', null);
  end if;

  select coalesce(design_seed, p_study_id::text) into v_seed
    from studies where id = p_study_id;

  select coalesce(max(draw_index), -1) + 1 into v_draw_index
    from participant_assignments
    where study_id = p_study_id and node_id = p_slot_key
      and draw_index is not null;

  v_n     := jsonb_array_length(v_arms);
  v_cycle := v_draw_index / v_n;
  v_pos   := v_draw_index % v_n;

  v_indices := array(select generate_series(0, v_n - 1));
  for v_i in reverse v_n - 1 .. 1 loop
    v_j := (('x' || substr(md5(v_seed || ':' || p_slot_key || ':' || v_cycle || ':' || v_i), 1, 6))::bit(24)::int) % (v_i + 1);
    v_tmp                  := v_indices[v_i + 1];
    v_indices[v_i + 1]     := v_indices[v_j + 1];
    v_indices[v_j + 1]     := v_tmp;
  end loop;

  v_value := v_arms -> v_indices[v_pos + 1];

  begin
    insert into participant_assignments
      (participant_id, study_id, node_id, kind, value, draw_index)
    values
      (v_participant, p_study_id, p_slot_key, v_kind, v_value, v_draw_index);
  exception when unique_violation then
    select * into v_existing
      from participant_assignments
      where study_id = p_study_id
        and participant_id = v_participant
        and node_id = p_slot_key;
    if found then
      return jsonb_build_object('value', v_existing.value, 'draw_index', v_existing.draw_index);
    end if;
    raise;
  end;

  return jsonb_build_object('value', v_value, 'draw_index', v_draw_index);
end;
$function$;
