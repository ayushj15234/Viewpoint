import { useState } from 'react';
import { Hike } from './hikes';

export type NewHike = Omit<Hike, 'id'>;

export const hasHike = (hikes: Hike[], name: string) => hikes.some(hike => hike.name.toLowerCase() === name.trim().toLowerCase());
// The order of the list is the ranking, so adding a hike means placing it at its rank.
export const insertHike = (hikes: Hike[], hike: Hike, rank: number) => [...hikes.slice(0, rank), hike, ...hikes.slice(rank)];
export const toggle = (ids: string[], id: string) => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id];

// The one place that owns this person's hikes and saved trails. Screens read from here and never change them directly.
export function useJournal() {
  const [hikes, setHikes] = useState<Hike[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  return {
    hikes,
    saved,
    addHike: (hike: NewHike, rank: number) => setHikes(current => insertHike(current, { ...hike, id: Date.now().toString() }, rank)),
    toggleSaved: (id: string) => setSaved(current => toggle(current, id)),
  };
}
