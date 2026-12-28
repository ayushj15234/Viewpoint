-- Trails someone wants to hike one day. Only they can see them, not even their followers.
create table public.wanted_trails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 300),
  location text check (char_length(location) <= 300),
  created_at timestamptz not null default now()
);
-- The same name and place is one trail, as in the app's rankings.
create unique index wanted_trails_once_idx on public.wanted_trails (user_id, lower(btrim(name)), lower(btrim(coalesce(location, ''))));

alter table public.wanted_trails enable row level security;
revoke all on public.wanted_trails from anon, authenticated;
grant select, insert (name, location), delete on public.wanted_trails to authenticated;

create policy "See your own wanted trails" on public.wanted_trails
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Add to your own wanted trails" on public.wanted_trails
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Remove your own wanted trails" on public.wanted_trails
  for delete to authenticated using (user_id = (select auth.uid()));
