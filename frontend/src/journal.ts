import { Hike, validDate } from './hikes';
import { comparisonBounds, personalScore } from './ranking';

export type NewHike = Omit<Hike, 'id'>;
// `unsent` lists the hikes that still have to reach the account.
export type Journal = { hikes: Hike[]; saved: string[]; unsent: string[] };
export type StorageProblem = 'unsaved' | 'unreadable';

// The same name in two known places is two hikes, such as Sugarloaf Mountain in Maryland and in Maine.
type Named = { name: string; location?: string };
export const findHike = (hikes: Hike[], trail: Named) => hikes.find(hike => sameTrail(hike, trail)) ?? hikes.find(hike =>
  hike.name.toLowerCase() === trail.name.trim().toLowerCase() && (!hike.location || !trail.location || hike.location.toLowerCase() === trail.location.trim().toLowerCase()));

// Every visit is its own hike. Visits with the same name and place belong to one trail.
const trailKey = ({ name, location }: Named) => JSON.stringify([name, location ?? ''].map(text => text.trim().toLowerCase()));
export const sameTrail = (a: Named, b: Named) => trailKey(a) === trailKey(b);
// Newest date first, and visits without a date last. On the same day, the one logged later is newer.
type Visit = Pick<Hike, 'id' | 'hikedOn'>;
const loggedAt = ({ id }: Visit) => id[14] === '7' ? id : ''; // See newId. Older ids don't hold a time.
export const newestFirst = (a: Visit, b: Visit) => (b.hikedOn ?? '').localeCompare(a.hikedOn ?? '') || loggedAt(b).localeCompare(loggedAt(a));
export const visitsTo = (hikes: Hike[], trail: Named) => hikes.filter(hike => sameTrail(hike, trail)).sort(newestFirst);
// The ranking: one spot per trail, held by its newest visit.
export function rankedTrails(hikes: Hike[]): Hike[] {
  const newest = new Map<string, Hike>();
  for (const hike of hikes) {
    const other = newest.get(trailKey(hike));
    if (!other || newestFirst(hike, other) < 0) newest.set(trailKey(hike), hike);
  }
  return hikes.filter(hike => newest.get(trailKey(hike)) === hike);
}
// Each visit keeps its own place in the list, so it has the score the trail would have if that visit still held the spot.
export const visitScore = (hikes: Hike[], visit: Hike) => personalScore(visit.id, rankedTrails(hikes.filter(hike => hike.id === visit.id || !sameTrail(hike, visit))));

// The order of the list is the ranking, so adding a hike means placing it at its rank among the other trails.
export function insertHike(hikes: Hike[], hike: Hike, rank: number) {
  const next = hikes.indexOf(rankedTrails(hikes).filter(other => !sameTrail(other, hike))[rank]);
  // Earlier visits are in the list too, so stay among the hikes with the same rating.
  const { low, high } = comparisonBounds(hikes, hike.sentiment);
  const at = Math.max(low, Math.min(high, next === -1 ? hikes.length : next));
  return [...hikes.slice(0, at), hike, ...hikes.slice(at)];
}
// A corrected name or place counts for every visit, so they stay together.
export const renameTrail = (hikes: Hike[], from: Named, { name, location }: Named) => hikes.map(hike => sameTrail(hike, from) ? { ...hike, name, location } : hike);
// Without a rank the hike keeps its place, so fixing a typo never moves it.
export const replaceHike = (hikes: Hike[], hike: Hike, rank?: number) => rank === undefined
  ? hikes.map(item => item.id === hike.id ? hike : item)
  : insertHike(hikes.filter(item => item.id !== hike.id), hike, rank);
export const toggle = (ids: string[], id: string) => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id];

// Raise this when the saved shape changes, and teach parseJournal to read the older one.
const VERSION = 1;

const optional = (value: unknown, type: 'string' | 'number') => value === undefined || typeof value === type;
function isHike(value: any): value is Hike {
  return Boolean(value) && typeof value.id === 'string' && typeof value.name === 'string' && typeof value.notes === 'string'
    && [1, 2, 3, 4, 5].includes(value.difficulty) && ['Loved it', 'It was okay', 'Not for me'].includes(value.sentiment)
    && optional(value.location, 'string') && optional(value.durationMinutes, 'number') && optional(value.lengthMiles, 'number')
    && (value.photos === undefined || (Array.isArray(value.photos) && value.photos.every((path: unknown) => typeof path === 'string')))
    && optional(value.rankOrder, 'number') && (value.hikedOn === undefined || (typeof value.hikedOn === 'string' && validDate(value.hikedOn)));
}

export const serializeJournal = ({ hikes, saved, unsent }: Journal) => JSON.stringify({ version: VERSION, hikes, saved, ...(unsent.length && { unsent }) });

// Keeps every hike it can read. `complete` is false when anything had to be left out.
export function parseJournal(text: string | null): Journal & { complete: boolean } {
  if (text === null) return { hikes: [], saved: [], unsent: [], complete: true };
  try {
    const data = JSON.parse(text);
    if (data.version !== VERSION || !Array.isArray(data.hikes) || !Array.isArray(data.saved)) return { hikes: [], saved: [], unsent: [], complete: false };
    const hikes = data.hikes.filter(isHike);
    const saved = data.saved.filter((id: unknown) => typeof id === 'string');
    const unsent = (Array.isArray(data.unsent) ? data.unsent : []).filter((id: unknown) => typeof id === 'string');
    return { hikes, saved, unsent, complete: hikes.length === data.hikes.length && saved.length === data.saved.length };
  } catch {
    return { hikes: [], saved: [], unsent: [], complete: false };
  }
}

// How the database stores a hike (backend/supabase/migrations).
export type HikeRow = {
  id: string; name: string; location: string | null; difficulty: number; sentiment: NonNullable<Hike['sentiment']>; notes: string;
  duration_minutes: number | null; length_miles: number | null; hiked_on: string | null; rank_order: number; photos: string[];
};
// The database refuses half an emoji, which a length limit can leave behind.
const clean = (text: string) => text.replace(/[\0\ud800-\udfff]/gu, '');
export const toRow = (hike: Hike): HikeRow => ({
  id: hike.id, name: clean(hike.name), location: hike.location ? clean(hike.location) : null, difficulty: hike.difficulty, sentiment: hike.sentiment ?? 'It was okay', notes: clean(hike.notes),
  duration_minutes: hike.durationMinutes ?? null, length_miles: hike.lengthMiles ?? null, hiked_on: hike.hikedOn ?? null, rank_order: hike.rankOrder ?? 0, photos: hike.photos ?? [],
});
export const fromRow = (row: HikeRow): Hike => ({
  id: row.id, name: row.name, location: row.location ?? undefined, difficulty: row.difficulty, sentiment: row.sentiment, notes: row.notes,
  durationMinutes: row.duration_minutes ?? undefined, lengthMiles: row.length_miles ?? undefined, hikedOn: row.hiked_on ?? undefined, rankOrder: row.rank_order, photos: row.photos?.length ? row.photos : undefined,
});
const sameRow = (a: Hike, b: Hike) => JSON.stringify(toRow(a)) === JSON.stringify(toRow(b));

const isUuid = (id: string) => /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id);
// The database needs ids in this shape (UUID version 7). They start with the time, which tells apart two visits on one day.
// Phones have no crypto.randomUUID, and these don't need to be secret.
export const newId = (now = Date.now()) => now.toString(16).padStart(12, '0').replace(/^.{8}/, '$&-') + '-7xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
export const withUuids = (hikes: Hike[]) => hikes.every(hike => isUuid(hike.id)) ? hikes : hikes.map(hike => isUuid(hike.id) ? hike : { ...hike, id: newId() });

const tiers = ['Loved it', 'It was okay', 'Not for me'];
export const inOrder = (hikes: Hike[]) => [...hikes].sort((a, b) => tiers.indexOf(a.sentiment!) - tiers.indexOf(b.sentiment!)
  // A hike without a number yet goes last in its group and keeps its place among the others without one.
  || (a.rankOrder === b.rankOrder ? 0 : (a.rankOrder ?? Infinity) - (b.rankOrder ?? Infinity)));

// Numbers a hike to match its place in the list, and marks what changed to be sent.
export function place(journal: Journal, id: string): Journal {
  const hike = journal.hikes.find(item => item.id === id)!;
  const group = journal.hikes.filter(item => item.sentiment === hike.sentiment);
  const before = group[group.indexOf(hike) - 1], after = group[group.indexOf(hike) + 1];
  const numbers = new Map<string, number | undefined>();
  if (before && before.rankOrder === undefined || after && after.rankOrder === undefined) numbers.set(id, undefined); // Settled by the next sync.
  else {
    const low = before?.rankOrder ?? (after ? after.rankOrder! - 2 : -1), high = after?.rankOrder ?? low + 2;
    const middle = (low + high) / 2;
    if (middle > low && middle < high) numbers.set(id, middle);
    else group.forEach((item, index) => numbers.set(item.id, index)); // No room left between the neighbors.
  }
  return {
    ...journal,
    hikes: journal.hikes.map(item => numbers.has(item.id) ? { ...item, rankOrder: numbers.get(item.id) } : item),
    unsent: [...new Set([...journal.unsent, ...numbers.keys()])],
  };
}

// Moves hikes kept only on this device into an account. They go last in their group, in the same order as before.
export function bringIn(account: Journal, hikes: Hike[]): Journal {
  const added = hikes.filter(hike => !account.hikes.some(item => item.id === hike.id)).map(hike => ({ ...hike, rankOrder: undefined }));
  return { ...account, hikes: inOrder([...account.hikes, ...added]), unsent: [...account.unsent, ...added.map(hike => hike.id)] };
}

// Combines what the account holds with what this device still has to send. Unsent changes win.
export function merge(journal: Journal, stored: Hike[]): Journal {
  // The same review can have been logged on two devices before there was an account.
  const isCopy = (hike: Hike) => hike.rankOrder === undefined && stored.some(item => item.id !== hike.id && sameRow({ ...item, id: hike.id, rankOrder: undefined }, hike));
  const waiting = journal.hikes.filter(hike => journal.unsent.includes(hike.id) && !isCopy(hike));
  const hikes = inOrder([...stored.filter(hike => !waiting.some(item => item.id === hike.id)), ...waiting]);
  let previous: Hike | undefined;
  return {
    ...journal,
    unsent: waiting.map(hike => hike.id),
    hikes: hikes.map(hike => previous = hike.rankOrder !== undefined ? hike
      : { ...hike, rankOrder: previous?.sentiment === hike.sentiment ? previous!.rankOrder! + 1 : 0 }),
  };
}

// A hike that was edited while it was on its way still has to be sent again.
export const markSent = (journal: Journal, sent: Hike[]): Journal => ({
  ...journal, unsent: journal.unsent.filter(id => !sent.some(hike => hike.id === id && sameRow(hike, journal.hikes.find(item => item.id === id)!))),
});
