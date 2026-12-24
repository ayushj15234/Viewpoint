-- A photo and a short bio, so people know who they are following.
alter table public.profiles
  add column bio text not null default '' check (char_length(bio) <= 150),
  -- The photo's place in the storage bucket below, always inside the person's own folder.
  add column photo_path text check (photo_path ~ ('^' || id::text || '/[0-9a-f-]+\.jpg$'));
grant update (bio, photo_path) on public.profiles to authenticated;

-- Like a private Instagram account: signed-in people see each other's name, photo and bio.
-- Hikes keep their own rule and stay limited to approved followers.
drop policy "Read your own profile" on public.profiles;
create policy "Signed-in people see profiles" on public.profiles
  for select to authenticated using (true);

-- Private: a photo only opens for someone who is signed in. The app sends small JPEGs, and nothing else is accepted.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 512 * 1024, array['image/jpeg']);

create policy "Signed-in people see profile photos" on storage.objects
  for select to authenticated using (bucket_id = 'avatars');
create policy "Add a photo to your own folder" on storage.objects
  for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Remove your own photo" on storage.objects
  for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
