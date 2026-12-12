-- Error monitoring and security hardening. Run in Supabase → SQL Editor → New query → Run.
-- Safe to run again.

-- 1) App errors: the app reports crashes it sees on people's phones here, and the admin page
--    shows the latest ones. Only signed-in users can report, at most 30 an hour each.
create table if not exists public.client_errors (
  id       bigint generated always as identity primary key,
  user_id  uuid references auth.users (id) on delete set null,
  at       timestamptz not null default now(),
  message  text not null,
  stack    text,
  url      text,
  version  text,
  agent    text
);
create index if not exists client_errors_at on public.client_errors (at desc);
create index if not exists client_errors_user_at on public.client_errors (user_id, at desc);
alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;

create or replace function public.log_client_error(p_message text, p_stack text, p_url text, p_version text, p_agent text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then return; end if;
  if (select count(*) from public.client_errors where user_id = auth.uid() and at > now() - interval '1 hour') >= 30 then return; end if;
  insert into public.client_errors (user_id, message, stack, url, version, agent)
  values (auth.uid(), left(coalesce(p_message, '?'), 500), left(p_stack, 4000), left(p_url, 300), left(p_version, 40), left(p_agent, 300));
  -- Keep 90 days.
  delete from public.client_errors where at < now() - interval '90 days';
end;
$$;

create or replace function public.admin_recent_errors()
returns table (at timestamptz, email text, message text, stack text, url text, version text, agent text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select e.at, u.email::text, e.message, e.stack, e.url, e.version, e.agent
    from public.client_errors e left join auth.users u on u.id = e.user_id
    order by e.at desc limit 100;
end;
$$;

revoke all on function public.log_client_error(text, text, text, text, text) from public, anon;
revoke all on function public.admin_recent_errors() from public, anon;
grant execute on function public.log_client_error(text, text, text, text, text) to authenticated;
grant execute on function public.admin_recent_errors() to authenticated;

-- 2) Size limits, so one account can't fill the database (normal accounts use well under 1 MB).
--    NOT VALID: existing rows aren't checked, new writes are.
alter table public.user_data drop constraint if exists user_data_size_limit;
alter table public.user_data add constraint user_data_size_limit check (
  pg_column_size(habits) + pg_column_size(logs) + coalesce(pg_column_size(categories), 0)
  + coalesce(pg_column_size(settings), 0) + pg_column_size(migrations) + pg_column_size(todos) < 8 * 1024 * 1024
) not valid;
