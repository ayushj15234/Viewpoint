-- Accounts, hikes and follows. Row level security (RLS) decides which rows each person can read or change,
-- and holds even if the app has a bug. Signed-out visitors get no access to any table.

-- One row per account, created by the trigger below.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 50),
  created_at timestamptz not null default now()
);

create table public.hikes (
  -- Made by the app, so sending the same hike twice never stores it twice.
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 300),
  location text check (char_length(location) <= 300),
  difficulty smallint not null check (difficulty between 1 and 5),
  sentiment text not null check (sentiment in ('Loved it', 'It was okay', 'Not for me')),
  notes text not null default '' check (char_length(notes) <= 5000),
  duration_minutes double precision check (duration_minutes > 0 and duration_minutes < 'Infinity'),
  length_miles double precision check (length_miles > 0 and length_miles < 'Infinity'),
  hiked_on date check (hiked_on >= '1900-01-01'),
  -- Place within the hikes that share a rating, smallest first. A hike placed between two others gets a
  -- number between theirs, so ranking one hike changes one row.
  rank_order double precision not null check (rank_order > '-Infinity' and rank_order < 'Infinity'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index hikes_user_id_idx on public.hikes (user_id);

-- One person asking to see another's hikes. It starts as pending, and only the person being followed can accept.
create table public.follows (
  follower_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  followed_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);
create index follows_followed_id_idx on public.follows (followed_id);

alter table public.profiles enable row level security;
alter table public.hikes enable row level security;
alter table public.follows enable row level security;

-- Start from nothing, then allow only what the app needs.
revoke all on public.profiles, public.hikes, public.follows from anon, authenticated;
grant select, update (display_name) on public.profiles to authenticated;
-- No delete: a hike is an honest review and stays.
grant select, insert, update on public.hikes to authenticated;
-- No way to send a status with a new request, so it is always pending.
grant select, insert (follower_id, followed_id), update (status), delete on public.follows to authenticated;

create policy "Read your own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "Change your own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Read your own hikes and those of people who accepted you" on public.hikes
  for select to authenticated using (
    user_id = (select auth.uid())
    or user_id in (select followed_id from public.follows where follower_id = (select auth.uid()) and status = 'accepted')
  );
create policy "Log your own hikes" on public.hikes
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Edit your own hikes" on public.hikes
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "See requests you sent or received" on public.follows
  for select to authenticated using ((select auth.uid()) in (follower_id, followed_id));
create policy "Ask to follow someone" on public.follows
  for insert to authenticated with check (follower_id = (select auth.uid()));
create policy "Accept requests sent to you" on public.follows
  for update to authenticated using (followed_id = (select auth.uid())) with check (followed_id = (select auth.uid()));
create policy "Unfollow, or remove a follower" on public.follows
  for delete to authenticated using ((select auth.uid()) in (follower_id, followed_id));

-- Trigger functions live outside the public schema, so the app can't call them.
create schema private;
revoke all on schema private from public;

create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- The name comes from the sign-up form or from Google. Never fall back to the email, which is private.
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(
    nullif(btrim(left(btrim(new.raw_user_meta_data ->> 'display_name'), 50)), ''),
    nullif(btrim(left(btrim(new.raw_user_meta_data ->> 'full_name'), 50)), ''),
    'Hiker'
  ));
  return new;
end $$;
create trigger create_profile after insert on auth.users
  for each row execute function private.create_profile();

create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger set_updated_at before update on public.hikes
  for each row execute function private.set_updated_at();

revoke all on all functions in schema private from public;
