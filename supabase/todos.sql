-- To-do list: run in Supabase → SQL Editor → New query → Run. Safe to run again
-- (re-run it after updates: Dec 2026 added the daily summary).
-- Adds a todos column to each user's data row (synced across devices) and lets the
-- reminder sender see to-dos, so their reminders reach the phone even when the app is closed.
-- Until this runs, the app still works: to-dos just stay on the device they were made on.

alter table public.user_data add column if not exists todos jsonb not null default '[]'::jsonb;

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

revoke all on function public.push_jobs(text) from public;
grant execute on function public.push_jobs(text) to anon;
