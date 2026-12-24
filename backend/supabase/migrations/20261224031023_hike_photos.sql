-- Photos on a hike: their places in the storage bucket below, in the order they were added.
-- They always sit inside the owner's folder, and a hike holds at most five.
alter table public.hikes
  add column photos text[] not null default '{}'
    check (cardinality(photos) <= 5 and array_position(photos, null) is null)
    check (array_to_string(photos, ',') ~ ('^(' || user_id::text || '/[0-9a-f-]+\.jpg(,|$))*$'));

-- Private: the app sends JPEGs that are already shrunk, and nothing else is accepted.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hike-photos', 'hike-photos', false, 1024 * 1024, array['image/jpeg']);

-- Someone else's photo opens only while it is on a hike they can read. The hikes table's own rules decide that,
-- so photos and hikes can never end up with different audiences.
create policy "See your own hike photos and those on hikes you can read" on storage.objects
  for select to authenticated using (
    bucket_id = 'hike-photos' and (
      (storage.foldername(objects.name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.hikes
        where hikes.user_id::text = (storage.foldername(objects.name))[1] and objects.name = any (hikes.photos)
      )
    )
  );
create policy "Add hike photos to your own folder" on storage.objects
  for insert to authenticated with check (bucket_id = 'hike-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Remove your own hike photos" on storage.objects
  for delete to authenticated using (bucket_id = 'hike-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
