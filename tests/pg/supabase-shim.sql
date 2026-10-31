-- Minimal stand-in for the parts of Supabase that the NyaStrength migration relies on, so the
-- migration can be tested on plain Postgres: the anon/authenticated roles, auth.users, and
-- auth.uid() reading the JWT claims that PostgREST sets for each request.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
end;
$$;

create schema auth;
create table auth.users (id uuid primary key, email text unique);

create function auth.uid() returns uuid
language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
