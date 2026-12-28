import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Trail } from './hikeSearch';
import { sameTrail } from './journal';
import { supabase } from './supabase';

// Trails this person wants to hike, kept in their account. Nobody else can see them.
export function useWanted(me?: string) {
  const [wanted, setWanted] = useState<Trail[]>();
  const [failed, setFailed] = useState<'load' | 'save'>();
  const owner = useRef(me);
  const latest = useRef(0);
  const table = () => supabase.from('wanted_trails');

  async function refresh() {
    const id = owner.current;
    if (!id) return;
    const request = ++latest.current;
    const { data, error } = await table().select('name, location').order('created_at', { ascending: false }).order('id');
    // Someone else may have signed in, or a newer change may be on its way.
    if (owner.current !== id || request !== latest.current) return;
    setFailed(error ? 'load' : undefined);
    if (data) setWanted(data.map(row => ({ name: row.name, location: row.location ?? undefined })));
  }

  // Shows the change at once, and takes it back if the account didn't get it.
  async function change(update: (trails: Trail[]) => Trail[], undo: (trails: Trail[]) => Trail[], request: () => PromiseLike<{ error: { code?: string } | null }>) {
    const id = owner.current;
    if (!id) return;
    latest.current++; // A list that is still loading doesn't know about this change.
    setFailed(undefined);
    setWanted(trails => trails && update(trails));
    const { error } = await request();
    if (owner.current !== id) return;
    // 23505: already on the list, for example added on another device.
    if (!error || error.code === '23505') { if (!wanted) refresh(); return; }
    setWanted(trails => trails && undo(trails));
    setFailed('save');
  }

  useEffect(() => {
    owner.current = me;
    setWanted(undefined);
    setFailed(undefined);
    refresh();
  }, [me]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => listener.remove();
  }, []);

  const without = (trail: Trail) => (trails: Trail[]) => trails.filter(item => !sameTrail(item, trail));
  const withIt = (trail: Trail) => (trails: Trail[]) => [trail, ...without(trail)(trails)];
  const wants = (trail: Trail) => wanted?.some(item => sameTrail(item, trail)) ?? false;
  const add = ({ name, location }: Trail) => {
    const trail = { name: name.trim(), location: location?.trim() || undefined };
    return change(withIt(trail), without(trail), () => table().insert({ name: trail.name, location: trail.location ?? null }));
  };
  const remove = (trail: Trail) => {
    const stored = wanted?.find(item => sameTrail(item, trail));
    if (!stored) return;
    const request = table().delete().eq('name', stored.name);
    return change(without(trail), withIt(stored), () => stored.location ? request.eq('location', stored.location) : request.is('location', null));
  };
  return { wanted, failed, refresh, wants, add, remove };
}
