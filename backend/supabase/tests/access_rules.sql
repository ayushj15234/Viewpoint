-- Signs in as different people and checks what the database lets each of them do.
-- Everything is undone at the end. An error means a rule is broken.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-00000000000a', 'owner@example.test', '{"display_name": "  Owner "}'),
  ('00000000-0000-4000-8000-00000000000b', 'stranger@example.test', '{"full_name": "Stranger"}'),
  ('00000000-0000-4000-8000-00000000000c', 'pending@example.test', '{}'),
  ('00000000-0000-4000-8000-00000000000d', 'follower@example.test', null);

-- Runs a statement as one person (or as a signed-out visitor) and compares the number of rows it touched.
-- 'denied' means the database must refuse it.
create function pg_temp.check_as(person text, expected text, statement text) returns void language plpgsql as $$
declare
  ids constant jsonb := '{"owner": "a", "stranger": "b", "pending": "c", "follower": "d"}';
  touched bigint;
  result text;
begin
  perform set_config('request.jwt.claims', case when person = 'visitor' then '{"role": "anon"}'
    else jsonb_build_object('role', 'authenticated', 'sub', '00000000-0000-4000-8000-00000000000' || (ids ->> person))::text end, true);
  perform set_config('role', case when person = 'visitor' then 'anon' else 'authenticated' end, true);
  begin
    execute statement;
    get diagnostics touched = row_count;
    result := touched::text;
  exception when insufficient_privilege then
    result := 'denied';
  end;
  perform set_config('role', 'none', true);
  if result <> expected then
    raise exception '% expected % but got %: %', person, expected, result, statement;
  end if;
end $$;

do $$
declare
  owner constant text := '''00000000-0000-4000-8000-00000000000a''';
  stranger constant text := '''00000000-0000-4000-8000-00000000000b''';
  follower constant text := '''00000000-0000-4000-8000-00000000000d''';
  hike constant text := '''10000000-0000-4000-8000-000000000001''';
  add_hike constant text := 'insert into public.hikes (id, user_id, name, difficulty, sentiment, rank_order) values (%s, %s, ''Mount Si'', 3, ''Loved it'', 0)';
  photo constant text := 'select * from storage.objects where bucket_id = ''hike-photos'' and name = ''00000000-0000-4000-8000-00000000000a/a.jpg''';
  person text;
  list text;
begin
  if (select string_agg(display_name, ',' order by id) from public.profiles where id::text like '00000000-0000-4000-8000-%') <> 'Owner,Stranger,Hiker,Hiker' then
    raise exception 'Sign-up creates a profile with a name and never uses the email';
  end if;

  -- The owner logs a hike and can fix it, but never delete it or hand it to someone else.
  perform pg_temp.check_as('owner', '1', format(add_hike, hike, owner));
  perform pg_temp.check_as('owner', '1', 'select * from public.hikes');
  perform pg_temp.check_as('owner', '1', 'update public.hikes set notes = ''Foggy''');
  perform pg_temp.check_as('owner', 'denied', 'delete from public.hikes');
  perform pg_temp.check_as('owner', 'denied', 'truncate public.hikes');
  perform pg_temp.check_as('owner', 'denied', 'update public.hikes set user_id = ' || stranger);

  -- Follow requests start as pending, and nobody can accept their own or send one for someone else.
  perform pg_temp.check_as('pending', '1', 'insert into public.follows (followed_id) values (' || owner || ')');
  perform pg_temp.check_as('pending', '0', 'update public.follows set status = ''accepted''');
  perform pg_temp.check_as('follower', 'denied', 'insert into public.follows (followed_id, status) values (' || owner || ', ''accepted'')');
  perform pg_temp.check_as('stranger', 'denied', format('insert into public.follows (follower_id, followed_id) values (%s, %s)', owner, stranger));
  perform pg_temp.check_as('follower', '1', 'insert into public.follows (followed_id) values (' || owner || ')');
  perform pg_temp.check_as('follower', '0', 'select * from public.hikes');
  perform pg_temp.check_as('stranger', '0', 'update public.follows set status = ''accepted''');
  perform pg_temp.check_as('stranger', '0', 'select * from public.follows');
  perform pg_temp.check_as('owner', '1', 'update public.follows set status = ''accepted'' where follower_id = ' || follower);
  perform pg_temp.check_as('owner', 'denied', 'update public.follows set follower_id = ' || stranger);

  -- Asking again never skips the approval, and an accepted follower can't let others in or see who else follows.
  perform pg_temp.check_as('pending', '1', 'delete from public.follows');
  perform pg_temp.check_as('pending', '1', 'insert into public.follows (followed_id) values (' || owner || ')');
  perform pg_temp.check_as('pending', '1', 'select * from public.follows where status = ''pending''');
  perform pg_temp.check_as('follower', '0', 'update public.follows set status = ''accepted'' where follower_id <> auth.uid()');
  perform pg_temp.check_as('follower', '1', 'select * from public.follows');
  perform pg_temp.check_as('stranger', '0', 'delete from public.follows');
  perform pg_temp.check_as('visitor', 'denied', 'insert into public.follows (follower_id, followed_id) values (' || stranger || ', ' || owner || ')');

  -- Only the accepted follower sees the hike. Following is one-way.
  perform pg_temp.check_as('follower', '1', 'select * from public.hikes');
  perform pg_temp.check_as('pending', '0', 'select * from public.hikes');
  perform pg_temp.check_as('stranger', '0', 'select * from public.hikes');
  perform pg_temp.check_as('visitor', 'denied', 'select * from public.hikes');
  perform pg_temp.check_as('follower', '1', format(add_hike, 'gen_random_uuid()', follower));
  perform pg_temp.check_as('owner', '1', 'select * from public.hikes');

  -- Nobody can change the owner's hike, delete it, overwrite it by reusing its id, or log one in the owner's name.
  foreach person in array array['follower', 'pending', 'stranger'] loop
    perform pg_temp.check_as(person, '0', 'update public.hikes set notes = ''Changed'' where id = ' || hike);
    perform pg_temp.check_as(person, 'denied', 'delete from public.hikes where id = ' || hike);
    perform pg_temp.check_as(person, 'denied', format(add_hike, 'gen_random_uuid()', owner));
    perform pg_temp.check_as(person, 'denied', format(add_hike, hike, 'auth.uid()') || ' on conflict (id) do update set name = ''Taken'', user_id = auth.uid()');
    perform pg_temp.check_as(person, '1', 'select display_name, bio, photo_path from public.profiles where id = ' || owner);
    perform pg_temp.check_as(person, '0', 'update public.profiles set display_name = ''Changed'' where id = ' || owner);
  end loop;
  perform pg_temp.check_as('visitor', 'denied', format(add_hike, 'gen_random_uuid()', owner));
  perform pg_temp.check_as('visitor', 'denied', 'update public.hikes set notes = ''Changed''');
  perform pg_temp.check_as('visitor', 'denied', 'delete from public.hikes');
  perform pg_temp.check_as('visitor', 'denied', 'select * from public.profiles');
  perform pg_temp.check_as('visitor', 'denied', 'select * from public.follows');

  -- Profile photos: signed-in people see them, and only the owner can add or remove their own.
  perform set_config('storage.allow_delete_query', 'true', true);
  perform pg_temp.check_as('owner', '1', 'insert into storage.objects (bucket_id, name) values (''avatars'', auth.uid() || ''/1.jpg'')');
  perform pg_temp.check_as('owner', '1', 'update public.profiles set bio = ''Hi'', photo_path = id || ''/1.jpg'' where id = auth.uid()');
  perform pg_temp.check_as('stranger', '1', 'select * from storage.objects where bucket_id = ''avatars'' and name like ' || quote_literal(btrim(owner, '''') || '/%'));
  perform pg_temp.check_as('stranger', 'denied', 'insert into storage.objects (bucket_id, name) values (''avatars'', ' || quote_literal(btrim(owner, '''') || '/2.jpg') || ')');
  perform pg_temp.check_as('stranger', '0', 'update storage.objects set name = ''x'' where bucket_id = ''avatars''');
  perform pg_temp.check_as('stranger', '0', 'delete from storage.objects where bucket_id = ''avatars''');
  perform pg_temp.check_as('visitor', '0', 'select * from storage.objects');
  perform pg_temp.check_as('visitor', 'denied', 'insert into storage.objects (bucket_id, name) values (''avatars'', ''x/1.jpg'')');
  perform pg_temp.check_as('owner', '1', 'delete from storage.objects where bucket_id = ''avatars'' and name = auth.uid() || ''/1.jpg''');
  begin
    perform pg_temp.check_as('stranger', '1', 'update public.profiles set photo_path = ' || quote_literal(btrim(owner, '''') || '/1.jpg') || ' where id = auth.uid()');
    raise exception 'A profile can point at someone else''s photo';
  exception when check_violation then
    perform set_config('role', 'none', true);
  end;

  -- Hike photos open for the same people as the hike they are on, and only once they are on it.
  perform pg_temp.check_as('owner', '1', 'insert into storage.objects (bucket_id, name) values (''hike-photos'', auth.uid() || ''/a.jpg'')');
  perform pg_temp.check_as('owner', '1', photo);
  perform pg_temp.check_as('follower', '0', photo);
  perform pg_temp.check_as('owner', '1', 'update public.hikes set photos = array[user_id || ''/a.jpg''] where id = ' || hike);
  perform pg_temp.check_as('follower', '1', photo);
  perform pg_temp.check_as('pending', '0', photo);
  perform pg_temp.check_as('stranger', '0', photo);
  perform pg_temp.check_as('visitor', '0', photo);
  foreach person in array array['follower', 'pending', 'stranger'] loop
    perform pg_temp.check_as(person, '0', replace(photo, 'select *', 'delete'));
    perform pg_temp.check_as(person, '0', 'update storage.objects set name = ''x'' where bucket_id = ''hike-photos''');
    perform pg_temp.check_as(person, 'denied', 'insert into storage.objects (bucket_id, name) values (''hike-photos'', ' || quote_literal(btrim(owner, '''') || '/b.jpg') || ')');
  end loop;
  perform pg_temp.check_as('visitor', 'denied', 'insert into storage.objects (bucket_id, name) values (''hike-photos'', ''x/1.jpg'')');
  -- Not someone else's photo, not six, and not an empty one.
  foreach list in array array['array[' || quote_literal(btrim(stranger, '''') || '/a.jpg') || ']', 'array_fill(user_id || ''/a.jpg'', array[6])', 'array[null]::text[]'] loop
    begin
      perform pg_temp.check_as('owner', '1', 'update public.hikes set photos = ' || list || ' where id = ' || hike);
      raise exception 'A hike accepted these photos: %', list;
    exception when check_violation then
      perform set_config('role', 'none', true);
    end;
  end loop;

  -- Wanted trails are only for their owner. Not even an accepted follower sees them.
  perform pg_temp.check_as('owner', '1', 'insert into public.wanted_trails (name, location) values (''Mount Si'', ''Washington'')');
  perform pg_temp.check_as('owner', '1', 'select * from public.wanted_trails');
  perform pg_temp.check_as('owner', 'denied', 'update public.wanted_trails set name = ''Changed''');
  foreach person in array array['follower', 'pending', 'stranger'] loop
    perform pg_temp.check_as(person, '0', 'select * from public.wanted_trails');
    perform pg_temp.check_as(person, '0', 'delete from public.wanted_trails');
    perform pg_temp.check_as(person, 'denied', 'insert into public.wanted_trails (user_id, name) values (' || owner || ', ''Planted'')');
  end loop;
  perform pg_temp.check_as('visitor', 'denied', 'select * from public.wanted_trails');
  perform pg_temp.check_as('visitor', 'denied', 'insert into public.wanted_trails (name) values (''Planted'')');
  perform pg_temp.check_as('visitor', 'denied', 'delete from public.wanted_trails');
  begin
    perform pg_temp.check_as('owner', '1', 'insert into public.wanted_trails (name, location) values ('' mount si'', ''washington'')');
    raise exception 'The same trail is on the list twice';
  exception when unique_violation then
    perform set_config('role', 'none', true);
  end;
  perform pg_temp.check_as('owner', '1', 'delete from public.wanted_trails');

  -- Removing a follower ends their access at once.
  perform pg_temp.check_as('owner', '1', 'delete from public.follows where follower_id = ' || follower);
  perform pg_temp.check_as('follower', '0', 'select * from public.hikes where id = ' || hike);
  perform pg_temp.check_as('follower', '0', photo);
  perform pg_temp.check_as('owner', '1', replace(photo, 'select *', 'delete'));

  if exists (select from pg_tables where schemaname = 'public' and not rowsecurity) then
    raise exception 'A table is missing row level security';
  end if;
end $$;

rollback;
