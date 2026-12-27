-- Breath Attention: a one-line reminder at the top of each page of two questionnaires, so what the items refer
-- to stays on screen. Pilot feedback (Dec 26 notes, read Dec 27; Norm approved "fixes 1-6" the same day).
--
-- * How you think about problems (PTQ, slug ptq, 3 pages): the items say "them" and "it" for negative experiences
--   or problems. On paper the instruction stays above the items; here it is on the card before the first page
--   and then scrolls away, so a tester read the items as being about thoughts in general. Each page now opens
--   with the instruction's own words. Item wording is unchanged.
-- * How you pay attention (bre-sfs, 1 page): one item says "the sensing mode", defined only on the screen
--   before ("Two ways of noticing"). The page now opens with that screen's own definitions, shortened. The
--   Sense Foraging Scale's own instructions define both modes on the same screen, so this matches how the
--   scale has been given elsewhere.
--
-- Display only: an `information` component records no response (responseIsComplete returns true for it) and
-- is the same block legacyToStacked.js already puts at the top of every converted page. Each questionnaire is
-- used by one session-template node, both in the Breath Attention template; the block refuses otherwise. No
-- real participant has answered either (recruitment has not started). Idempotent: a page that already opens
-- with the reminder is left alone.

DO $$
DECLARE
  v_tpl  uuid := '31af220c-e230-4648-b785-982c16928de0';   -- BreathAttention_ER_single_session
  v_ptq  text := 'Rate the extent to which each statement applies to you when you think about negative experiences or problems.';
  v_sfs  text := 'A reminder: in the sensing mode, you look, listen, smell, taste or feel just out of curiosity, taking in whatever is there. In the doing mode, you look or listen to accomplish something.';
  v_slug text;
  v_body text;
BEGIN
  FOR v_slug, v_body IN SELECT * FROM (VALUES ('ptq', v_ptq), ('bre-sfs', v_sfs)) v(s, b) LOOP
    IF EXISTS (
      SELECT 1 FROM session_template_nodes n JOIN questionnaires q ON q.id = n.questionnaire_id
       WHERE q.slug = v_slug AND n.session_template_id <> v_tpl
    ) THEN
      RAISE EXCEPTION '% is used outside the Breath Attention template; not changing it', v_slug;
    END IF;

    UPDATE questionnaires q
       SET definition = jsonb_set(q.definition, '{pages}', (
             SELECT jsonb_agg(
                      CASE WHEN p->'components'->0->>'id' = (p->>'id') || '_reminder' THEN p
                           ELSE jsonb_set(p, '{components}',
                                  jsonb_build_array(jsonb_build_object(
                                    'id', (p->>'id') || '_reminder', 'type', 'information',
                                    'title', '', 'body', v_body, 'image_url', '', 'image_alt', ''))
                                  || (p->'components'))
                      END ORDER BY ord)
               FROM jsonb_array_elements(q.definition->'pages') WITH ORDINALITY AS t(p, ord))),
           updated_at = now()
     WHERE q.slug = v_slug;
  END LOOP;
END $$;
