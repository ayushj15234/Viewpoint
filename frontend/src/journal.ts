import { useEffect, useRef, useState } from 'react';
import { Hike, validDate } from './hikes';

export type NewHike = Omit<Hike, 'id'>;
export type Journal = { hikes: Hike[]; saved: string[] };
export type StorageProblem = 'unsaved' | 'unreadable';

// The same name in two known places is two hikes, such as Sugarloaf Mountain in Maryland and in Maine.
export const findHike = (hikes: Hike[], { name, location }: { name: string; location?: string }) => hikes.find(hike =>
  hike.name.toLowerCase() === name.trim().toLowerCase() && (!hike.location || !location || hike.location.toLowerCase() === location.toLowerCase()));
// The order of the list is the ranking, so adding a hike means placing it at its rank.
export const insertHike = (hikes: Hike[], hike: Hike, rank: number) => [...hikes.slice(0, rank), hike, ...hikes.slice(rank)];
// Without a rank the hike keeps its place, so fixing a typo never moves it.
export const replaceHike = (hikes: Hike[], hike: Hike, rank?: number) => rank === undefined
  ? hikes.map(item => item.id === hike.id ? hike : item)
  : insertHike(hikes.filter(item => item.id !== hike.id), hike, rank);
export const toggle = (ids: string[], id: string) => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id];

const KEY = 'viewpoint.journal';
const UNREADABLE_KEY = 'viewpoint.journal.unreadable';
// Raise this when the saved shape changes, and teach parseJournal to read the older one.
const VERSION = 1;

const optional = (value: unknown, type: 'string' | 'number') => value === undefined || typeof value === type;
function isHike(value: any): value is Hike {
  return Boolean(value) && typeof value.id === 'string' && typeof value.name === 'string' && typeof value.notes === 'string'
    && [1, 2, 3, 4, 5].includes(value.difficulty) && ['Loved it', 'It was okay', 'Not for me'].includes(value.sentiment)
    && optional(value.location, 'string') && optional(value.durationMinutes, 'number') && optional(value.lengthMiles, 'number')
    && (value.hikedOn === undefined || (typeof value.hikedOn === 'string' && validDate(value.hikedOn)));
}

export const serializeJournal = ({ hikes, saved }: Journal) => JSON.stringify({ version: VERSION, hikes, saved });

// Keeps every hike it can read. `complete` is false when anything had to be left out.
export function parseJournal(text: string | null): Journal & { complete: boolean } {
  if (text === null) return { hikes: [], saved: [], complete: true };
  try {
    const data = JSON.parse(text);
    if (data.version !== VERSION || !Array.isArray(data.hikes) || !Array.isArray(data.saved)) return { hikes: [], saved: [], complete: false };
    const hikes = data.hikes.filter(isHike);
    const saved = data.saved.filter((id: unknown) => typeof id === 'string');
    return { hikes, saved, complete: hikes.length === data.hikes.length && saved.length === data.saved.length };
  } catch {
    return { hikes: [], saved: [], complete: false };
  }
}

// localStorage is built into browsers. On phones, index.ts provides the same API backed by SQLite.
// Reading or writing throws when a browser blocks site data or the storage is full.
function load(): Journal & { problem?: StorageProblem } {
  try {
    const text = localStorage.getItem(KEY);
    const { hikes, saved, complete } = parseJournal(text);
    // The next save would overwrite what could not be read, so keep the original.
    if (!complete && text !== null) localStorage.setItem(UNREADABLE_KEY, text);
    return { hikes, saved, problem: complete ? undefined : 'unreadable' };
  } catch {
    return { hikes: [], saved: [], problem: 'unsaved' };
  }
}

// The one place that owns this person's hikes and saved trails. Screens read from here and never change them directly.
export function useJournal() {
  const [journal, setJournal] = useState(load);
  const latest = useRef(journal);
  function show(next: typeof journal) {
    latest.current = next;
    setJournal(next);
  }

  // Shows changes made in another browser tab. Phones have no tabs and no storage event.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.addEventListener) return;
    const refresh = (event: StorageEvent) => {
      if ((event.key === KEY || event.key === null) && latest.current.problem !== 'unsaved') show(load());
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

  function change(update: (current: Journal) => Journal) {
    // Start from what is stored, so two open tabs never overwrite each other's hikes.
    // If the last save failed, memory is the only complete copy.
    const stored = latest.current.problem === 'unsaved' ? latest.current : load();
    const current = stored.problem === 'unsaved' ? latest.current : stored;
    const next = update(current);
    try {
      localStorage.setItem(KEY, serializeJournal(next));
      show({ ...next, problem: latest.current.problem === 'unreadable' ? 'unreadable' : undefined });
    } catch {
      show({ ...next, problem: 'unsaved' });
    }
  }

  return {
    hikes: journal.hikes,
    saved: journal.saved,
    problem: journal.problem,
    addHike: (hike: NewHike, rank: number) => change(({ hikes, saved }) => ({ hikes: insertHike(hikes, { ...hike, id: Date.now().toString() }, rank), saved })),
    // `rank` counts places in the list without this hike.
    updateHike: (hike: Hike, rank?: number) => change(({ hikes, saved }) => ({ hikes: replaceHike(hikes, hike, rank), saved })),
    toggleSaved: (id: string) => change(({ hikes, saved }) => ({ hikes, saved: toggle(saved, id) })),
  };
}
