-- Per-workout weight unit ('kg' or 'lb'; null = the user's default). Weights stay in kg.
-- Safe to run on a project that already has data. Older app versions ignore the column.
alter table public.workout_sessions
  add column if not exists unit text
  constraint workout_sessions_unit check (unit is null or unit in ('kg', 'lb'));
