-- Additive and nullable (no default, no backfill); safe to apply before merging the app change.
-- Time-weighted MET of the workout's lifting sets (contracts §11). Null means "use 5.0" (MET.lifting).
alter table public.workouts add column lifting_met numeric check (lifting_met is null or lifting_met > 0);
