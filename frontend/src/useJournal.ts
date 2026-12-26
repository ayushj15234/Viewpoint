import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Hike } from './hikes';
import { bringIn, insertHike, Journal, markSent, merge, newId, NewHike, parseJournal, place, renameTrail, replaceHike, sameTrail, serializeJournal, StorageProblem, toggle, withUuids } from './journal';
import { fetchHikes, sendHikes } from './supabase';

// Saved trails and the hikes of someone who isn't signed in. An account's hikes are kept under its own key,
// so two people sharing a browser never see each other's.
const KEY = 'viewpoint.journal';
const accountKey = (userId: string) => `${KEY}.${userId}`;

type State = Journal & { problem?: StorageProblem };
const empty: Journal = { hikes: [], saved: [], unsent: [] };

function read(key: string) {
  const text = localStorage.getItem(key);
  const { complete, ...journal } = parseJournal(text);
  // The next save would overwrite what could not be read, so keep the original.
  if (!complete && text !== null) localStorage.setItem(`${key}.unreadable`, text);
  return { journal, complete };
}
const write = (key: string, journal: Journal) => localStorage.setItem(key, serializeJournal(journal));

// localStorage is built into browsers. On phones, index.ts provides the same API backed by SQLite.
// Reading or writing throws when a browser blocks site data or the storage is full.
function load(userId?: string): State {
  try {
    const device = read(KEY);
    if (!userId) return { ...device.journal, problem: device.complete ? undefined : 'unreadable' };
    const account = read(accountKey(userId));
    const { saved } = device.journal;
    if (device.journal.hikes.length) {
      // Signing in moves this device's hikes into the account. Each step is safe to repeat if the next one fails:
      // the ids are settled first, so a hike is never added twice.
      const hikes = withUuids(device.journal.hikes);
      write(KEY, { ...device.journal, hikes });
      account.journal = bringIn(account.journal, hikes);
      write(accountKey(userId), account.journal);
      write(KEY, { ...empty, saved });
    }
    return { ...account.journal, saved, problem: device.complete && account.complete ? undefined : 'unreadable' };
  } catch {
    return { ...empty, problem: 'unsaved' };
  }
}

function store(next: Journal, userId?: string) {
  if (!userId) { write(KEY, next); return; }
  write(accountKey(userId), { ...next, saved: [] });
  write(KEY, { ...empty, saved: next.saved });
}

// After signing out, nothing of the account stays in this browser unless it is the only copy.
function forget(userId: string) {
  try {
    if (!read(accountKey(userId)).journal.unsent.length) localStorage.removeItem(accountKey(userId));
  } catch { /* Storage is blocked, so nothing was kept. */ }
}

// Lets only one browser tab at a time talk to the account, so none puts an older list back.
const oneTabAtATime = (task: () => Promise<void>): Promise<unknown> =>
  typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request('viewpoint.sync', task) : task();

// The one place that owns this person's hikes and saved trails. Screens read from here and never change them directly.
// Changes are saved on this device first, then sent to the account if there is one.
export function useJournal(userId?: string) {
  const [journal, setJournal] = useState(() => load(userId));
  const [unreachable, setUnreachable] = useState(false);
  const latest = useRef(journal);
  const owner = useRef(userId);
  const syncing = useRef<'no' | 'yes' | 'again'>('no');
  function show(next: State) {
    latest.current = next;
    setJournal(next);
  }

  function change(update: (current: Journal) => Journal) {
    // Start from what is stored, so two open tabs never overwrite each other's hikes.
    // If the last save failed, memory is the only complete copy.
    const stored = latest.current.problem === 'unsaved' ? latest.current : load(owner.current);
    const current = stored.problem === 'unsaved' ? latest.current : stored;
    const next = update(current);
    try {
      store(next, owner.current);
      show({ ...next, problem: latest.current.problem === 'unreadable' ? 'unreadable' : undefined });
    } catch {
      show({ ...next, problem: 'unsaved' });
    }
  }

  async function sync() {
    if (syncing.current !== 'no') { syncing.current = 'again'; return; }
    do {
      syncing.current = 'yes';
      const id = owner.current;
      if (!id) break;
      // Someone may sign out while an answer is on its way.
      const apply = (update: (current: Journal) => Journal) => { if (owner.current === id) change(update); };
      try {
        await oneTabAtATime(async () => {
          const stored = await fetchHikes(id);
          apply(current => merge(current, stored));
          if (owner.current !== id) return;
          const sending = latest.current.hikes.filter(hike => latest.current.unsent.includes(hike.id));
          if (!sending.length) return;
          await sendHikes(id, sending);
          apply(current => markSent(current, sending));
        });
        if (owner.current === id) setUnreachable(false);
      } catch {
        if (owner.current === id) setUnreachable(true);
      }
    } while ((syncing.current as string) === 'again');
    syncing.current = 'no';
  }

  useEffect(() => {
    const before = owner.current;
    if (before !== userId) {
      const inMemory = latest.current;
      if (before) forget(before);
      owner.current = userId;
      const next = load(userId);
      show(userId && !before && inMemory.problem === 'unsaved' ? { ...bringIn(next, withUuids(inMemory.hikes)), saved: inMemory.saved, problem: next.problem } : next);
      setUnreachable(false);
    }
    if (userId) sync();
  }, [userId]);

  // Coming back to the app or getting online again brings in changes from other devices.
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state === 'active') sync(); });
    // Phones have no tabs and none of these window events.
    if (typeof window === 'undefined' || !window.addEventListener) return () => listener.remove();
    // Shows changes made in another browser tab.
    const refresh = (event: StorageEvent) => {
      if ((event.key === null || event.key === KEY || (owner.current && event.key === accountKey(owner.current))) && latest.current.problem !== 'unsaved') show(load(owner.current));
    };
    window.addEventListener('storage', refresh);
    window.addEventListener('online', sync);
    return () => { listener.remove(); window.removeEventListener('storage', refresh); window.removeEventListener('online', sync); };
  }, []);

  // Only an account needs numbers for the order. On this device alone, the order of the list is enough.
  const ranked = (next: Journal, id: string) => owner.current ? place(next, id) : next;
  return {
    hikes: journal.hikes,
    saved: journal.saved,
    problem: journal.problem,
    unsent: journal.unsent.length,
    unreachable,
    retry: sync,
    addHike: (hike: NewHike, rank: number) => {
      const id = newId();
      change(current => ranked({ ...current, hikes: insertHike(current.hikes, { ...hike, id }, rank) }, id));
      sync();
    },
    // `rank` counts places among the other trails.
    updateHike: (hike: Hike, rank?: number) => {
      change(current => {
        const before = current.hikes.find(item => item.id === hike.id) ?? hike;
        const renamed = before.name === hike.name && before.location === hike.location ? [] : current.hikes.filter(item => sameTrail(item, before)).map(item => item.id);
        const next = {
          ...current,
          hikes: replaceHike(renameTrail(current.hikes, before, hike), { ...hike, rankOrder: before.rankOrder }, rank),
          unsent: owner.current ? [...new Set([...current.unsent, ...renamed, hike.id])] : current.unsent,
        };
        return rank === undefined ? next : ranked(next, hike.id);
      });
      sync();
    },
    toggleSaved: (id: string) => change(current => ({ ...current, saved: toggle(current.saved, id) })),
  };
}
