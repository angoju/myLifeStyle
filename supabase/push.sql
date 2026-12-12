-- Phone notifications (Web Push). Paste into Supabase → SQL Editor → New query → Run,
-- after schema.sql. Safe to run more than once.

-- One row per phone/browser that turned on notifications.
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  tz         text not null default 'Asia/Kolkata',
  last_check timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Nobody reads the table directly; everything goes through the functions below.
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- The reminder sender (the Cloudflare Worker) proves itself with a random token.
-- Only its SHA-256 hash is stored here; the token itself is a Worker secret.
create table if not exists public.push_sender (token_hash text primary key);
alter table public.push_sender enable row level security;
revoke all on public.push_sender from anon, authenticated;
insert into public.push_sender (token_hash)
values ('565060bc45e517ec080ad9121ec6fd449b54b0172f329ca141a66cb129bd825d')
on conflict do nothing;

create or replace function public.push_sender_ok(p_token text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.push_sender
    where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
  );
$$;
revoke all on function public.push_sender_ok(text) from public, anon, authenticated;

-- Signed-in user: register this device (moves it over if another account used it before).
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_tz text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, tz, last_check)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, coalesce(nullif(p_tz, ''), 'Asia/Kolkata'), now())
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        tz = excluded.tz, last_check = now();
end;
$$;

-- Signed-in user: turn notifications off on this device.
create or replace function public.remove_push_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

revoke all on function public.save_push_subscription(text, text, text, text) from public, anon;
revoke all on function public.remove_push_subscription(text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
grant execute on function public.remove_push_subscription(text) to authenticated;

-- Sender: every device with its owner's habits, settings, open to-dos (with a reminder, or due by
-- tomorrow, for the daily summary) and the last 2 days of logs.
-- Dropped first because the list of returned columns grew (to-dos were added in Dec 2026).
drop function if exists public.push_jobs(text);
create function public.push_jobs(p_token text)
returns table (id uuid, endpoint text, p256dh text, auth text, tz text, last_check timestamptz,
               habits jsonb, settings jsonb, logs jsonb, todos jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.push_sender_ok(p_token) then raise exception 'forbidden'; end if;
  return query
    select s.id, s.endpoint, s.p256dh, s.auth, s.tz, s.last_check,
           coalesce(d.habits, '[]'::jsonb), d.settings,
           coalesce((select jsonb_agg(l) from jsonb_array_elements(coalesce(d.logs, '[]'::jsonb)) l
                     where l->>'date' >= to_char(now() - interval '2 days', 'YYYY-MM-DD')), '[]'::jsonb),
           coalesce((select jsonb_agg(t) from jsonb_array_elements(coalesce(d.todos, '[]'::jsonb)) t
                     where coalesce((t->>'done')::boolean, false) = false
                       and coalesce((t->>'deleted')::boolean, false) = false
                       and ((t->>'remind')::boolean is true                       -- reminders
                            or (t->>'dueDate') <= to_char(now() + interval '1 day', 'YYYY-MM-DD'))), -- daily summary
                    '[]'::jsonb)
    from public.push_subscriptions s
    left join public.user_data d on d.user_id = s.user_id;
end;
$$;

-- Sender: remember how far each device has been checked.
create or replace function public.push_mark_checked(p_token text, p_ids uuid[], p_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.push_sender_ok(p_token) then raise exception 'forbidden'; end if;
  update public.push_subscriptions set last_check = p_at where id = any(p_ids);
end;
$$;

-- Sender: forget devices whose subscription has expired (push service answered 404/410).
create or replace function public.push_drop(p_token text, p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.push_sender_ok(p_token) then raise exception 'forbidden'; end if;
  delete from public.push_subscriptions where id = any(p_ids);
end;
$$;

revoke all on function public.push_jobs(text) from public;
revoke all on function public.push_mark_checked(text, uuid[], timestamptz) from public;
revoke all on function public.push_drop(text, uuid[]) from public;
grant execute on function public.push_jobs(text) to anon;
grant execute on function public.push_mark_checked(text, uuid[], timestamptz) to anon;
grant execute on function public.push_drop(text, uuid[]) to anon;
grant usage on schema public to anon, authenticated;
