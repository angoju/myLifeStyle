-- Admin page: lets the app owner see every account and suspend or delete one.
-- Paste into Supabase → SQL Editor → New query → Run, after schema.sql and push.sql.
-- Safe to run more than once.
--
-- How it stays safe: no secret key lives in the app or the Worker. Every admin action is a
-- database function that first checks that the signed-in user (auth.uid(), taken from their
-- verified login token) is listed in public.app_admins. Nobody can read or change that
-- table from the app; only someone with the Supabase dashboard can add an admin.

-- Who is an admin.
create table if not exists public.app_admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;

-- What admins did, newest first in the app.
create table if not exists public.admin_audit (
  id           bigint generated always as identity primary key,
  admin_id     uuid,
  action       text not null,
  target_id    uuid,
  target_email text,
  at           timestamptz not null default now()
);
alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon, authenticated;

-- True when the signed-in user is an admin. The app uses it to show the Admin row.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid());
$$;

-- Every account with what it has stored, for the admin page.
create or replace function public.admin_list_users()
returns table (
  id uuid, email text, name text, provider text,
  created_at timestamptz, last_sign_in_at timestamptz, email_confirmed_at timestamptz,
  banned_until timestamptz, is_admin boolean,
  habits int, logs int, last_log_date text, synced_at timestamptz, devices int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select u.id, u.email::text,
           coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', split_part(u.email, '@', 1))::text,
           coalesce(u.raw_app_meta_data->>'provider', 'email')::text,
           u.created_at, u.last_sign_in_at, u.email_confirmed_at, u.banned_until,
           exists (select 1 from public.app_admins a where a.user_id = u.id),
           -- Users write these columns themselves, so don't assume they are arrays.
           case when jsonb_typeof(d.habits) = 'array' then jsonb_array_length(d.habits) else 0 end,
           case when jsonb_typeof(d.logs) = 'array' then jsonb_array_length(d.logs) else 0 end,
           (select max(l->>'date') from jsonb_array_elements(case when jsonb_typeof(d.logs) = 'array' then d.logs else '[]'::jsonb end) l
             where jsonb_typeof(l) = 'object'),
           d.updated_at,
           (select count(*)::int from public.push_subscriptions s where s.user_id = u.id)
    from auth.users u
    left join public.user_data d on d.user_id = u.id
    order by u.created_at desc;
end;
$$;

-- Suspend (block sign-in and sign out everywhere) or restore an account.
-- Ending their sessions stops token refresh, so an access token they already hold
-- stops working when it expires (within the project's JWT expiry, 1 hour by default).
create or replace function public.admin_set_suspended(p_user uuid, p_suspended boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_email text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if exists (select 1 from public.app_admins where user_id = p_user) then raise exception 'Admins cannot be suspended here.'; end if;
  update auth.users
     set banned_until = case when p_suspended then now() + interval '100 years' else null end
   where id = p_user
   returning email into v_email;
  if v_email is null then raise exception 'User not found.'; end if;
  if p_suspended then delete from auth.sessions where user_id = p_user; end if;
  insert into public.admin_audit (admin_id, action, target_id, target_email)
  values (auth.uid(), case when p_suspended then 'suspend' else 'restore' end, p_user, v_email);
end;
$$;

-- Delete an account. Their habits, history and phone notifications go with it.
create or replace function public.admin_delete_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_email text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if exists (select 1 from public.app_admins where user_id = p_user) then raise exception 'Admins cannot be deleted here.'; end if;
  delete from auth.users where id = p_user returning email into v_email;
  if v_email is null then raise exception 'User not found.'; end if;
  insert into public.admin_audit (admin_id, action, target_id, target_email)
  values (auth.uid(), 'delete', p_user, v_email);
end;
$$;

-- The last 30 admin actions.
create or replace function public.admin_recent_actions()
returns table (action text, target_email text, at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select a.action, a.target_email, a.at from public.admin_audit a order by a.at desc limit 30;
end;
$$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.admin_list_users() from public, anon;
revoke all on function public.admin_set_suspended(uuid, boolean) from public, anon;
revoke all on function public.admin_delete_user(uuid) from public, anon;
revoke all on function public.admin_recent_actions() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_set_suspended(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;
grant execute on function public.admin_recent_actions() to authenticated;

-- Make yourself the admin: put the email you sign in with below, then run this line too.
-- insert into public.app_admins (user_id) select id from auth.users where email = 'you@example.com' on conflict do nothing;
