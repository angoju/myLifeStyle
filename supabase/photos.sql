-- Photos on to-do tasks. Run once in Supabase → SQL Editor → New query → Run. Safe to run again.
-- A private bucket; each person can only read and write files in their own folder
-- (<their user id>/...). Members of a shared list can also read and add photos in that list's
-- folder once supabase/shared.sql has been run.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('todo-photos', 'todo-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "todo photos: read own" on storage.objects;
create policy "todo photos: read own" on storage.objects for select to authenticated
  using (bucket_id = 'todo-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "todo photos: add own" on storage.objects;
create policy "todo photos: add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'todo-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "todo photos: delete own" on storage.objects;
create policy "todo photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'todo-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
