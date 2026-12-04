-- Study 4: the Aptitude Suite lead-in lists the three tasks in the order the game lays them out
-- (Unscramble, Word Probe, Word Storm). Sandy's pilot feedback, 2026-12-04.
-- Display `s4_aptitude_instructions` belongs to Study 4 only. Data only; guarded on the current text.
BEGIN;

DO $$
BEGIN
  IF (SELECT blocks->0->>'text' FROM public.displays WHERE slug = 's4_aptitude_instructions')
     NOT LIKE '%unscrambling letters into a word, naming as many items in a category as you can, and guessing a hidden 5-letter word.%' THEN
    RAISE EXCEPTION 's4_aptitude_instructions text is not the expected 2026-11 version; not changed';
  END IF;
END $$;

UPDATE public.displays
   SET blocks = jsonb_set(blocks, '{0,text}', to_jsonb(replace(blocks->0->>'text',
         'unscrambling letters into a word, naming as many items in a category as you can, and guessing a hidden 5-letter word.',
         'unscrambling letters into a word, guessing a hidden 5-letter word, and naming as many items in a category as you can.'))),
       updated_at = now()
 WHERE slug = 's4_aptitude_instructions';

COMMIT;
