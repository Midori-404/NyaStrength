-- NyaStrength: cloud backup and sync schema for Supabase (Postgres 15+).
--
-- Model
--  * The phone's SQLite database is the source of truth; this schema mirrors the SYNCED
--    tables so a user's data can be backed up and shared between their devices.
--  * Every row is owned by one user. The primary key is (user_id, id): ids are generated on
--    the device, and deterministic ids (e.g. a favourite) can never collide between users.
--  * Built-in exercises and measurement types are app data with the same deterministic ids
--    everywhere, so they are NOT stored here; references to them are not foreign keys.
--  * Personal records and badges are derived from history and rebuilt on each device, so
--    they are not stored here either.
--  * Rows are never hard-deleted by sync: deleted_at is a tombstone. Deleting the account
--    deletes everything (ON DELETE CASCADE from auth.users).
--  * server_rev comes from one global sequence, assigned by a trigger while holding a
--    per-user advisory lock. Each user's writes are therefore serialised and their
--    server_rev order matches commit order, so the pull cursor can never skip a row.
--  * Conflicts: last write wins on updated_at (set by the device); on a tie the write that
--    reaches the server last wins.

-- ---------------------------------------------------------------------------------------------
-- Revision counter
-- ---------------------------------------------------------------------------------------------

create sequence if not exists public.sync_rev_seq as bigint;

create or replace function public.sync_stamp() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('nyastrength:' || new.user_id::text, 0));
  new.server_rev := nextval('public.sync_rev_seq');
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Tables (parent before child)
-- ---------------------------------------------------------------------------------------------

create table public.profiles (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  display_name text check (display_name is null or length(display_name) <= 100),
  unit_system text not null default 'kg' check (unit_system in ('kg', 'lb')),
  height_cm double precision check (height_cm is null or height_cm between 50 and 300),
  birth_year integer check (birth_year is null or birth_year between 1900 and 2100),
  default_rest_seconds integer not null default 120 check (default_rest_seconds between 0 and 3600),
  e1rm_formula text not null default 'epley' check (e1rm_formula in ('epley', 'brzycki')),
  suggestions_enabled boolean not null default true,
  week_starts_on integer not null default 1 check (week_starts_on in (0, 1, 6)),
  equipment jsonb not null,
  training_prefs jsonb not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_rev bigint not null,
  primary key (user_id, id),
  -- One profile per user: its id is the user's id.
  constraint profiles_id_is_user check (id = user_id)
);

create table public.exercises (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  slug text not null,
  name text not null check (length(btrim(name)) between 1 and 100),
  primary_muscle text not null check (primary_muscle in ('chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'abdominals', 'obliques', 'lower_back')),
  secondary_muscles jsonb not null default '[]',
  equipment text not null check (equipment in ('barbell', 'dumbbell', 'machine', 'cable', 'smith_machine', 'bodyweight', 'resistance_band', 'kettlebell', 'other')),
  category text not null check (category in ('compound', 'isolation')),
  movement_pattern text not null check (movement_pattern in ('horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull', 'squat', 'hinge', 'lunge', 'carry', 'core', 'isolation', 'olympic')),
  load_type text not null default 'weight_reps' check (load_type in ('weight_reps', 'bodyweight_reps', 'weighted_bodyweight', 'assisted_bodyweight', 'duration')),
  instructions jsonb not null default '[]',
  image_key text,
  is_unilateral boolean not null default false,
  increment_kg double precision check (increment_kg is null or increment_kg > 0),
  archived_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_rev bigint not null,
  primary key (user_id, id)
);

create table public.exercise_favorites (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  exercise_id uuid not null, -- built-in or custom exercise
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_rev bigint not null,
  primary key (user_id, id)
);

create table public.workout_programs (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 100),
  split_type text not null default 'custom' check (split_type in ('ppl', 'upper_lower', 'full_body', 'bro_split', 'custom')),
  notes text,
  sort_order integer not null default 0,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_rev bigint not null,
  primary key (user_id, id)
);

create table public.workout_templates (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  program_id uuid,
  name text not null check (length(btrim(name)) between 1 and 100),
  day_label text,
  notes text,
  sort_order integer not null default 0,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_rev bigint not null,
  primary key (user_id, id),
  foreign key (user_id, program_id) references public.workout_programs (user_id, id)
    on delete cascade deferrable initially deferred
);

create table public.workout_template_exercises (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  template_id uuid not null,
  exercise_id uuid not null,
  position integer not null check (position >= 0),
  superset_group_id text,
  rest_seconds integer check (rest_seconds is null or rest_seconds between 0 and 3600),
  instructions text,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_rev bigint not null,
  primary key (user_id, id),
  foreign key (user_id, template_id) references public.workout_templates (user_id, id)
    on delete cascade deferrable initially deferred
);

create table public.workout_template_sets (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  template_exercise_id uuid not null,
  position integer not null check (position >= 0),
  set_type text not null default 'working' check (set_type in ('warmup', 'working', 'dropset', 'failure')),
  target_reps_min integer check (target_reps_min is null or target_reps_min between 0 and 1000),
  target_reps_max integer check (target_reps_max is null or target_reps_max between 0 and 1000),
  target_weight_kg double precision check (target_weight_kg is null or target_weight_kg between 0 and 2000),
  target_duration_seconds integer check (target_duration_seconds is null or target_duration_seconds between 0 and 86400),
  target_rir integer check (target_rir is null or target_rir between 0 and 10),
  target_rpe double precision check (target_rpe is null or (target_rpe between 1 and 10 and target_rpe * 2 = trunc(target_rpe * 2))),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_rev bigint not null,
  primary key (user_id, id),
  check (target_reps_min is null or target_reps_max is null or target_reps_min <= target_reps_max),
  foreign key (user_id, template_exercise_id) references public.workout_template_exercises (user_id, id)
    on delete cascade deferrable initially deferred
);

create table public.workout_sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  template_id uuid,
  name text not null check (length(btrim(name)) between 1 and 100),
  status text not null default 'active' check (status in ('active', 'paused', 'completed')),
  started_at timestamptz not null,
  ended_at timestamptz,
  paused_at timestamptz,
  total_paused_ms bigint not null default 0 check (total_paused_ms >= 0),
  bodyweight_kg double precision,
  total_volume_kg double precision not null default 0,
  total_sets integer not null default 0,
  total_reps integer not null default 0,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_rev bigint not null,
  primary key (user_id, id),
  check (ended_at is null or ended_at >= started_at),
  check (status <> 'completed' or ended_at is not null),
  check (status <> 'paused' or paused_at is not null),
  foreign key (user_id, template_id) references public.workout_templates (user_id, id)
    on delete cascade deferrable initially deferred
);

create table public.workout_session_exercises (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  session_id uuid not null,
  exercise_id uuid not null,
  template_exercise_id uuid,
  position integer not null check (position >= 0),
  superset_group_id text,
  rest_seconds integer check (rest_seconds is null or rest_seconds between 0 and 3600),
  skipped boolean not null default false,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_rev bigint not null,
  primary key (user_id, id),
  foreign key (user_id, session_id) references public.workout_sessions (user_id, id)
    on delete cascade deferrable initially deferred,
  foreign key (user_id, template_exercise_id) references public.workout_template_exercises (user_id, id)
    on delete cascade deferrable initially deferred
);

create table public.workout_sets (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  session_exercise_id uuid not null,
  position integer not null check (position >= 0),
  set_type text not null default 'working' check (set_type in ('warmup', 'working', 'dropset', 'failure')),
  weight_kg double precision check (weight_kg is null or weight_kg between 0 and 2000),
  reps integer check (reps is null or reps between 0 and 1000),
  duration_seconds integer check (duration_seconds is null or duration_seconds between 0 and 86400),
  rir integer check (rir is null or rir between 0 and 10),
  rpe double precision check (rpe is null or (rpe between 1 and 10 and rpe * 2 = trunc(rpe * 2))),
  is_completed boolean not null default false,
  completed_at timestamptz,
  target_reps_min integer,
  target_reps_max integer,
  target_weight_kg double precision,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_rev bigint not null,
  primary key (user_id, id),
  check (not is_completed or completed_at is not null),
  foreign key (user_id, session_exercise_id) references public.workout_session_exercises (user_id, id)
    on delete cascade deferrable initially deferred
);

create table public.workout_notes (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  session_id uuid not null,
  session_exercise_id uuid,
  category text not null default 'general' check (category in ('performance', 'fatigue', 'technique', 'injury', 'general')),
  body text not null check (length(body) between 1 and 5000),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_rev bigint not null,
  primary key (user_id, id),
  foreign key (user_id, session_id) references public.workout_sessions (user_id, id)
    on delete cascade deferrable initially deferred,
  foreign key (user_id, session_exercise_id) references public.workout_session_exercises (user_id, id)
    on delete cascade deferrable initially deferred
);

create table public.body_metric_types (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  key text,
  name text not null check (length(btrim(name)) between 1 and 60),
  kind text not null check (kind in ('mass', 'length', 'percent', 'other')),
  sort_order integer not null default 0,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_rev bigint not null,
  primary key (user_id, id)
);

create table public.body_metrics (
  user_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  type_id uuid not null, -- built-in or custom measurement type
  value double precision not null check (value >= 0 and value < 100000),
  measured_at timestamptz not null,
  note text,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_rev bigint not null,
  primary key (user_id, id)
);

-- ---------------------------------------------------------------------------------------------
-- Synced table list (parent before child), triggers, indexes and row-level security
-- ---------------------------------------------------------------------------------------------

create or replace function public.sync_tables() returns text[]
language sql immutable
set search_path = ''
as $$
  select array[
    'profiles', 'exercises', 'exercise_favorites', 'workout_programs', 'workout_templates',
    'workout_template_exercises', 'workout_template_sets', 'workout_sessions',
    'workout_session_exercises', 'workout_sets', 'workout_notes', 'body_metric_types',
    'body_metrics'
  ]::text[];
$$;

do $$
declare
  t text;
begin
  foreach t in array public.sync_tables() loop
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function public.sync_stamp()',
      t || '_sync_stamp', t);
    execute format('create index %I on public.%I (user_id, server_rev)', t || '_rev_idx', t);
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_owner', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

create index workout_sessions_started_idx on public.workout_sessions (user_id, started_at desc);
create index workout_session_exercises_exercise_idx on public.workout_session_exercises (user_id, exercise_id);
create index workout_notes_category_idx on public.workout_notes (user_id, category);
create index body_metrics_type_idx on public.body_metrics (user_id, type_id, measured_at);

grant usage on sequence public.sync_rev_seq to authenticated;

-- ---------------------------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------------------------

-- Upload changed rows: { "<table>": [ {row}, ... ], ... }. Rows carry every column except
-- user_id (taken from the caller's JWT) and server_rev (assigned here). Runs as the caller, so
-- row-level security applies. Idempotent: re-sending a batch changes nothing that matters.
create or replace function public.sync_push(changes jsonb) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  t text;
  batch jsonb;
  cols text;
  updates text;
  n integer;
  applied integer := 0;
  rejected integer := 0;
  received integer := 0;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if changes is null or jsonb_typeof(changes) <> 'object' then
    raise exception 'changes must be a JSON object' using errcode = '22023';
  end if;
  -- Serialise this user's writes (also taken per row by sync_stamp; taking it first avoids
  -- lock upgrades) and check foreign keys only at commit, so order within a batch is free.
  perform pg_advisory_xact_lock(hashtextextended('nyastrength:' || uid::text, 0));
  set constraints all deferred;

  foreach t in array public.sync_tables() loop
    batch := changes -> t;
    continue when batch is null or jsonb_typeof(batch) <> 'array' or jsonb_array_length(batch) = 0;
    if jsonb_array_length(batch) > 1000 then
      raise exception 'Too many rows for % (max 1000 per call)', t using errcode = '54000';
    end if;
    received := received + jsonb_array_length(batch);

    select string_agg(format('%I', column_name), ', ' order by ordinal_position),
           string_agg(format('%1$I = excluded.%1$I', column_name), ', ' order by ordinal_position)
      into cols, updates
      from information_schema.columns
     where table_schema = 'public' and table_name = t
       and column_name not in ('user_id', 'server_rev');

    execute format(
      'insert into public.%1$I as cur (user_id, %2$s)
         select $1, %2$s from jsonb_populate_recordset(null::public.%1$I, $2)
       on conflict (user_id, id) do update set %3$s
         where cur.updated_at <= excluded.updated_at',
      t, cols, updates)
      using uid, batch;
    get diagnostics n = row_count;
    applied := applied + n;

    -- Rows that lost (the server's copy is newer) get a new revision, so the device that sent
    -- the stale copy downloads the winner on its next pull instead of keeping its own version.
    execute format(
      'update public.%1$I as cur set server_rev = cur.server_rev
         from jsonb_populate_recordset(null::public.%1$I, $2) as inc
        where cur.user_id = $1 and cur.id = inc.id and cur.updated_at > inc.updated_at',
      t)
      using uid, batch;
    get diagnostics n = row_count;
    rejected := rejected + n;
  end loop;

  return jsonb_build_object('received', received, 'applied', applied, 'rejected', rejected);
end;
$$;

-- Download rows changed after `since` (tombstones included), oldest first, at most max_rows.
-- Returns { rows: [{ table, row }], cursor, has_more }. Pass `cursor` back as `since`.
create or replace function public.sync_pull(since bigint, max_rows integer default 1000)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  q text;
  result jsonb;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if max_rows is null or max_rows < 1 or max_rows > 5000 then
    raise exception 'max_rows must be between 1 and 5000' using errcode = '22023';
  end if;

  select string_agg(
           format('select %1$L as t, x.server_rev as rev, to_jsonb(x) - ''user_id'' as r
                     from public.%1$I x where x.user_id = $1 and x.server_rev > $2', t),
           ' union all ')
    into q
    from unnest(public.sync_tables()) as t;

  execute format(
    'with page as (select * from (%s) u order by rev limit $3)
     select jsonb_build_object(
       ''rows'', coalesce(jsonb_agg(jsonb_build_object(''table'', t, ''row'', r) order by rev), ''[]''::jsonb),
       ''cursor'', coalesce(max(rev), $2),
       ''has_more'', count(*) = $3)
     from page', q)
    into result
    using uid, coalesce(since, 0), max_rows;
  return result;
end;
$$;

-- Permanently delete the caller's account and, by cascade, all of their data.
create or replace function public.delete_my_account() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke execute on function public.sync_push(jsonb) from public, anon;
revoke execute on function public.sync_pull(bigint, integer) from public, anon;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.sync_push(jsonb) to authenticated;
grant execute on function public.sync_pull(bigint, integer) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
