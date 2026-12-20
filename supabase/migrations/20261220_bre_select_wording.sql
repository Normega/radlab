-- Breath Attention and Emotional Recovery: two questionnaire instructions still said to write or enter
-- a number "next to" each item, as on paper. Participants select it on screen (Yasseen's pilot notes,
-- Dec 19, 2026), so they now say "select". Norm, Dec 20, 2026. Items, scales and scoring are unchanged.
--
-- Both questionnaires are used only by this study's session template (BreathAttention_ER_single_session)
-- and no real participant has answered yet (recruitment has not started). Each update is guarded on the
-- old text, so it changes nothing if run again or if the text was already edited.

BEGIN;

-- ASI-3 (shown as "Body sensations")
UPDATE public.questionnaires
   SET definition = jsonb_set(definition, '{instructions}', to_jsonb(
         'Select the number from the scale that best describes how typical or characteristic each item is of you. You should make your ratings in terms of how much you agree or disagree with the statement as a general description of yourself.'::text)),
       updated_at = now()
 WHERE id = '06bc2a95-a73c-4802-80d4-1cf2185f74fd'
   AND definition->>'instructions' = 'Enter the number from the scale below that best describes how typical or characteristic each item is of you, putting the number next to the item. You should make your ratings in terms of how much you agree or disagree with the statement as a general description of yourself.';

-- BFI-2 Negative Emotionality + Open-Mindedness (shown as "Characteristics")
UPDATE public.questionnaires
   SET definition = jsonb_set(definition, '{instructions}', to_jsonb(
         'Here are a number of characteristics that may or may not apply to you. For example, do you agree that you are someone who likes to spend time with others? Please select a number for each statement to indicate the extent to which you agree or disagree with that statement.'::text)),
       updated_at = now()
 WHERE id = 'ae1e01fe-cd00-46de-a286-1c2ffe5309d4'
   AND definition->>'instructions' = 'Here are a number of characteristics that may or may not apply to you. For example, do you agree that you are someone who likes to spend time with others? Please write a number next to each statement to indicate the extent to which you agree or disagree with that statement.';

COMMIT;
