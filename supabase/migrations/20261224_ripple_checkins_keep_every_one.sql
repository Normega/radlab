-- Ripple check-ins, step 2 of 2: a day can hold more than one check-in.
--
-- UNIQUE (user_id, local_date) made "Check in again" overwrite the day's earlier
-- check-in. Apply only AFTER the frontend that inserts by id is live: the old one
-- upserts ON CONFLICT (user_id, local_date), which errors once this is gone.
-- No rows change. The index replaces the one the constraint provided.

BEGIN;

CREATE INDEX ripple_checkins_user_day_idx
  ON public.ripple_checkins (user_id, local_date DESC, created_at DESC);

ALTER TABLE public.ripple_checkins
  DROP CONSTRAINT ripple_checkins_user_id_local_date_key;

COMMIT;
