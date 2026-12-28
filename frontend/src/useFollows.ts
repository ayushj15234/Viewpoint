import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from './supabase';

export type Person = { id: string; name: string; bio: string; photoPath?: string };
export type Status = 'pending' | 'accepted';
export type Follow = { person: Person; status: Status };
// `following` is who this person follows or asked to follow, and `followers` is the other way around.
export type Follows = { following: Follow[]; followers: Follow[] };

type PersonRow = { id: string; display_name: string; bio: string; photo_path: string | null };
const FIELDS = 'id, display_name, bio, photo_path';
const fromRow = (row: PersonRow): Person => ({ id: row.id, name: row.display_name, bio: row.bio, photoPath: row.photo_path ?? undefined });

// Finds people by part of their name. Anyone signed in can see names, photos and bios.
export async function findPeople(text: string, me: string): Promise<Person[]> {
  // % and _ stand for "anything" in a database search, and the API reads * the same way. Look for them as typed.
  const typed = text.trim().replace(/[\\%_]/g, '\\$&').replace(/\*/g, '_');
  const { data, error } = await supabase.from('profiles').select(FIELDS).ilike('display_name', `%${typed}%`).neq('id', me).order('display_name').order('id').limit(20);
  if (error) throw error;
  return (data as PersonRow[]).map(fromRow);
}

// Who this person follows and who follows them. The access rules only return follows they are part of.
export function useFollows(me?: string) {
  const [follows, setFollows] = useState<Follows>();
  const [unreachable, setUnreachable] = useState(false);
  const owner = useRef(me);
  const latest = useRef(0);

  async function refresh() {
    const id = owner.current;
    if (!id) return;
    const request = ++latest.current;
    const { data, error } = await supabase.from('follows')
      .select(`status, follower_id, follower:profiles!follows_follower_id_fkey(${FIELDS}), followed:profiles!follows_followed_id_fkey(${FIELDS})`)
      .order('created_at', { ascending: false });
    // Someone else may have signed in, or a newer answer may be on its way.
    if (owner.current !== id || request !== latest.current) return;
    setUnreachable(Boolean(error));
    if (error) return;
    const rows = data as unknown as { status: Status; follower_id: string; follower: PersonRow; followed: PersonRow }[];
    setFollows({
      following: rows.filter(row => row.follower_id === id).map(row => ({ status: row.status, person: fromRow(row.followed) })),
      followers: rows.filter(row => row.follower_id !== id).map(row => ({ status: row.status, person: fromRow(row.follower) })),
    });
  }

  useEffect(() => {
    owner.current = me;
    setFollows(undefined);
    setUnreachable(false);
    refresh();
  }, [me]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => listener.remove();
  }, []);

  // Every change ends with a fresh list, so the screen shows what the database holds. Returns false when the change failed.
  async function change(request: (id: string) => PromiseLike<{ error: { code?: string } | null }>) {
    if (!owner.current) return false;
    const { error } = await request(owner.current);
    await refresh();
    // 23505: already asked, for example on another device.
    return !error || error.code === '23505';
  }
  const table = () => supabase.from('follows');
  return {
    follows, unreachable, refresh,
    requests: follows?.followers.filter(follow => follow.status === 'pending').length ?? 0,
    // A new request always starts as pending. The database doesn't let the app choose.
    ask: (id: string) => change(() => table().insert({ followed_id: id })),
    accept: (id: string) => change(me => table().update({ status: 'accepted' }).match({ follower_id: id, followed_id: me })),
    // Declines a request too.
    removeFollower: (id: string) => change(me => table().delete().match({ follower_id: id, followed_id: me })),
    // Takes back a request too.
    unfollow: (id: string) => change(me => table().delete().match({ follower_id: me, followed_id: id })),
  };
}
