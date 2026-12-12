-- Calendar feed: a private link (https://the1243.com/api/cal/<token>.ics) that Google Calendar
-- or the iPhone Calendar app subscribe to, showing your habits and to-dos.
-- Run once in Supabase → SQL Editor → New query → Run. Safe to run again.

create table if not exists public.calendar_feeds (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  token      text not null unique,
  tz         text not null default 'Asia/Kolkata',
  created_at timestamptz not null default now()
);
alter table public.calendar_feeds enable row level security;
revoke all on public.calendar_feeds from anon, authenticated;

-- The signed-in user's feed token, made on first use. p_reset makes a new one (the old link stops working).
create or replace function public.my_calendar_feed(p_tz text, p_reset boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare v_token text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_reset then delete from public.calendar_feeds where user_id = auth.uid(); end if;
  insert into public.calendar_feeds (user_id, token, tz)
  values (auth.uid(), replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), coalesce(nullif(p_tz, ''), 'Asia/Kolkata'))
  on conflict (user_id) do update set tz = excluded.tz
  returning token into v_token;
  return v_token;
end;
$$;

-- Turns the feed off.
create or replace function public.stop_calendar_feed()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.calendar_feeds where user_id = auth.uid();
$$;

-- Used by the Worker when a calendar app fetches the link: habits, open and recent to-dos, time zone.
-- Only someone with the exact (64 character) token gets anything back.
create or replace function public.calendar_feed_data(p_token text)
returns table (habits jsonb, todos jsonb, tz text)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(d.habits, '[]'::jsonb),
         coalesce((select jsonb_agg(t) from jsonb_array_elements(coalesce(d.todos, '[]'::jsonb)) t
                   where coalesce((t->>'deleted')::boolean, false) = false
                     and t->>'dueDate' is not null
                     and t->>'dueDate' >= to_char(now() - interval '30 days', 'YYYY-MM-DD')), '[]'::jsonb),
         f.tz
  from public.calendar_feeds f
  left join public.user_data d on d.user_id = f.user_id
  where length(coalesce(p_token, '')) = 64 and f.token = p_token;
$$;

revoke all on function public.my_calendar_feed(text, boolean) from public, anon;
revoke all on function public.stop_calendar_feed() from public, anon;
revoke all on function public.calendar_feed_data(text) from public;
grant execute on function public.my_calendar_feed(text, boolean) to authenticated;
grant execute on function public.stop_calendar_feed() to authenticated;
grant execute on function public.calendar_feed_data(text) to anon;
