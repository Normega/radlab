-- Ripple check-ins, step 1 of 2: new columns only. Safe to apply before the
-- frontend that uses them.
--
-- ripples.reminder_set_on: the day someone last chose their reminder settings on
--   /account. ripple_reminder pauses after 30 quiet days; without this, turning
--   reminders back on after a long silence would show "on" and send nothing.
-- ripple_checkins.noticed_in: "Where do you notice this feeling most?", one tap.
-- ripple_checkins.guess_next_label / guess_next_zone: how the person expects to
--   feel at their NEXT check-in, recorded on the check-in where they guessed.
--   Label is the wheel's; zone is its ring (0 mild, 1 moderate, 2 strong), null
--   for neutral.
-- All nullable: every question can be skipped, and older rows never had them.

BEGIN;

ALTER TABLE public.ripples
  ADD COLUMN reminder_set_on date;

ALTER TABLE public.ripple_checkins
  ADD COLUMN noticed_in text
    CHECK (noticed_in IN ('body', 'thoughts', 'around', 'unsure')),
  ADD COLUMN guess_next_label text
    CHECK (guess_next_label IN ('Good','Excited','Alert','Tense','Bad','Sad','Still','Calm','neutral')),
  ADD COLUMN guess_next_zone smallint
    CHECK (guess_next_zone BETWEEN 0 AND 2);

COMMIT;
