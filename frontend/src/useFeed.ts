import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Hike } from './hikes';
import { inOrder, rankedTrails, visitScore } from './journal';
import { personalScores } from './ranking';
import { fetchFriendsHikes, SharedHike } from './supabase';
import { Follow, Person } from './useFollows';

// One hike in the feed. `theirs` is everything that person logged, in their order, which the score depends on.
export type Post = { hike: Hike; person: Person; loggedAt: string; score?: number; theirs: Hike[] };

// Newest first, by when each hike was logged. Only people who accepted this person are in `following`.
export function toPosts(shared: SharedHike[], following: Person[]): Post[] {
  return following.flatMap(person => {
    const own = shared.filter(item => item.userId === person.id);
    const theirs = inOrder(own.map(item => item.hike));
    const trails = rankedTrails(theirs);
    const scores = personalScores(trails);
    return own.map(({ hike, loggedAt }) => ({ hike, person, loggedAt, theirs, score: trails.includes(hike) ? scores.get(hike.id) : visitScore(theirs, hike) }));
  }).sort((a, b) => b.loggedAt.localeCompare(a.loggedAt) || b.hike.id.localeCompare(a.hike.id));
}

// The hikes of everyone this person follows. The access rules only return hikes of people who accepted.
export function useFeed(me?: string, following?: Follow[]) {
  const [shared, setShared] = useState<SharedHike[]>();
  const [unreachable, setUnreachable] = useState(false);
  const owner = useRef(me);
  const latest = useRef(0);
  const accepted = following?.filter(follow => follow.status === 'accepted').map(follow => follow.person);
  const key = accepted?.map(person => person.id).sort().join();

  async function refresh() {
    const id = owner.current;
    if (!id) return;
    const request = ++latest.current;
    const result = await fetchFriendsHikes(id).catch(() => undefined);
    // Someone else may have signed in, or a newer answer may be on its way.
    if (owner.current !== id || request !== latest.current) return;
    setUnreachable(!result);
    if (result) setShared(result);
  }

  useEffect(() => {
    owner.current = me;
    setShared(undefined);
    setUnreachable(false);
  }, [me]);
  // Someone new accepted, or stopped sharing.
  useEffect(() => { if (key) refresh(); }, [me, key]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => listener.remove();
  }, []);

  const posts = useMemo(() => shared && accepted && toPosts(shared, accepted), [shared, following]);
  return { posts, unreachable, refresh };
}
