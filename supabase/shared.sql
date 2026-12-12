-- Shared to-do lists (e.g. a family Shopping list). Run in Supabase → SQL Editor → New query → Run,
-- after schema.sql and photos.sql. Safe to run again.
--
-- A list has members; every member can see and change its tasks. People join with the list's
-- invite code (or a link containing it). Changes reach other members live (Realtime).

create table if not exists public.shared_lists (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  owner_id    uuid not null references auth.users (id) on delete cascade,
  invite_code text not null unique default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)),
  created_at  timestamptz not null default now()
);

create table if not exists public.shared_list_members (
  list_id      uuid not null references public.shared_lists (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  display_name text,
  joined_at    timestamptz not null default now(),
  primary key (list_id, user_id)
);

create table if not exists public.shared_todos (
  list_id    uuid not null references public.shared_lists (id) on delete cascade,
  id         text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (list_id, id)
);

-- Membership check used by the policies (security definer, so policies don't recurse).
create or replace function public.is_list_member(p_list uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.shared_list_members m where m.list_id = p_list and m.user_id = auth.uid());
$$;

-- Same check for a storage folder name (text, so other folders never fail a uuid cast).
create or replace function public.is_list_member_path(p_folder text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.shared_list_members m where m.list_id::text = p_folder and m.user_id = auth.uid());
$$;

alter table public.shared_lists enable row level security;
alter table public.shared_list_members enable row level security;
alter table public.shared_todos enable row level security;

drop policy if exists "members read list" on public.shared_lists;
create policy "members read list" on public.shared_lists for select to authenticated using (public.is_list_member(id));
drop policy if exists "owner renames list" on public.shared_lists;
create policy "owner renames list" on public.shared_lists for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists "owner deletes list" on public.shared_lists;
create policy "owner deletes list" on public.shared_lists for delete to authenticated using (owner_id = (select auth.uid()));

drop policy if exists "members see members" on public.shared_list_members;
create policy "members see members" on public.shared_list_members for select to authenticated using (public.is_list_member(list_id));
drop policy if exists "leave or remove" on public.shared_list_members;
create policy "leave or remove" on public.shared_list_members for delete to authenticated
  using (user_id = (select auth.uid())
         or exists (select 1 from public.shared_lists l where l.id = list_id and l.owner_id = (select auth.uid())));

drop policy if exists "members read tasks" on public.shared_todos;
create policy "members read tasks" on public.shared_todos for select to authenticated using (public.is_list_member(list_id));
drop policy if exists "members add tasks" on public.shared_todos;
create policy "members add tasks" on public.shared_todos for insert to authenticated with check (public.is_list_member(list_id));
drop policy if exists "members change tasks" on public.shared_todos;
create policy "members change tasks" on public.shared_todos for update to authenticated
  using (public.is_list_member(list_id)) with check (public.is_list_member(list_id));
drop policy if exists "members delete tasks" on public.shared_todos;
create policy "members delete tasks" on public.shared_todos for delete to authenticated using (public.is_list_member(list_id));

revoke all on public.shared_lists, public.shared_list_members, public.shared_todos from anon;
grant select, update, delete on public.shared_lists to authenticated;
grant select, delete on public.shared_list_members to authenticated;
grant select, insert, update, delete on public.shared_todos to authenticated;

-- Create a list (you become its owner and first member).
create or replace function public.create_shared_list(p_name text, p_display_name text)
returns public.shared_lists
language plpgsql
security definer
set search_path = ''
as $$
declare r public.shared_lists;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.shared_lists (name, owner_id) values (trim(p_name), auth.uid()) returning * into r;
  insert into public.shared_list_members (list_id, user_id, display_name) values (r.id, auth.uid(), p_display_name);
  return r;
end;
$$;

-- Join a list with its invite code. Returns the list id.
create or replace function public.join_shared_list(p_code text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id into v_id from public.shared_lists where invite_code = upper(trim(p_code));
  if v_id is null then raise exception 'No list found for that code'; end if;
  insert into public.shared_list_members (list_id, user_id, display_name) values (v_id, auth.uid(), p_display_name)
  on conflict (list_id, user_id) do update set display_name = excluded.display_name;
  return v_id;
end;
$$;

-- Owner: make a new invite code (the old link stops working).
create or replace function public.reset_shared_invite(p_list uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare v_code text := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
begin
  update public.shared_lists set invite_code = v_code where id = p_list and owner_id = auth.uid();
  if not found then raise exception 'Only the owner can do that'; end if;
  return v_code;
end;
$$;

revoke all on function public.create_shared_list(text, text) from public, anon;
revoke all on function public.join_shared_list(text, text) from public, anon;
revoke all on function public.reset_shared_invite(uuid) from public, anon;
revoke all on function public.is_list_member(uuid) from public, anon;
revoke all on function public.is_list_member_path(text) from public, anon;
grant execute on function public.create_shared_list(text, text) to authenticated;
grant execute on function public.join_shared_list(text, text) to authenticated;
grant execute on function public.reset_shared_invite(uuid) to authenticated;
grant execute on function public.is_list_member(uuid) to authenticated;
grant execute on function public.is_list_member_path(text) to authenticated;

-- Live updates for list members.
do $$
begin
  alter publication supabase_realtime add table public.shared_todos;
exception when duplicate_object then null;
end $$;

-- Photos on shared tasks live under shared/<list id>/... and are open to that list's members.
drop policy if exists "todo photos: shared read" on storage.objects;
create policy "todo photos: shared read" on storage.objects for select to authenticated
  using (bucket_id = 'todo-photos' and (storage.foldername(name))[1] = 'shared'
         and public.is_list_member_path((storage.foldername(name))[2]));
drop policy if exists "todo photos: shared add" on storage.objects;
create policy "todo photos: shared add" on storage.objects for insert to authenticated
  with check (bucket_id = 'todo-photos' and (storage.foldername(name))[1] = 'shared'
              and public.is_list_member_path((storage.foldername(name))[2]));
drop policy if exists "todo photos: shared delete" on storage.objects;
create policy "todo photos: shared delete" on storage.objects for delete to authenticated
  using (bucket_id = 'todo-photos' and (storage.foldername(name))[1] = 'shared'
         and public.is_list_member_path((storage.foldername(name))[2]));
