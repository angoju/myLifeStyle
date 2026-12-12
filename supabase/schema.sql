-- MyLifeStyle database setup. Paste into Supabase → SQL Editor → New query → Run.
-- Safe to run more than once.

-- One row per user holding their habits, logs, categories and settings.
create table if not exists public.user_data (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  habits     jsonb not null default '[]'::jsonb,
  logs       jsonb not null default '[]'::jsonb,
  categories jsonb,
  settings   jsonb,
  migrations jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- To-do list (added Dec 2026).
alter table public.user_data add column if not exists todos jsonb not null default '[]'::jsonb;

-- Row level security: a signed-in user can only see and change their own row.
alter table public.user_data enable row level security;

drop policy if exists "Users read own data" on public.user_data;
create policy "Users read own data" on public.user_data
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users insert own data" on public.user_data;
create policy "Users insert own data" on public.user_data
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Users update own data" on public.user_data;
create policy "Users update own data" on public.user_data
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Users delete own data" on public.user_data;
create policy "Users delete own data" on public.user_data
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.user_data from anon;
grant select, insert, update, delete on public.user_data to authenticated;
grant usage on schema public to authenticated;

-- Lets a signed-in user delete their own account (their data row goes with it).
create or replace function public.delete_user()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = auth.uid();
$$;

revoke all on function public.delete_user() from public, anon;
grant execute on function public.delete_user() to authenticated;
