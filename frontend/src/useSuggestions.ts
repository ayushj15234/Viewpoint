import { useEffect, useState } from 'react';
import { Hike } from './hikes';
import { serverUrl } from './hikeSearch';

export type Suggestion = { name: string; location: string; miles: number; climb_feet: number; difficulty: number; lat: number; lon: number; why: string };
export type Suggestions = { state: string | null; in_state: Suggestion[]; other_states: Suggestion[] };

// The last answer, so opening the list again doesn't ask again.
let last: { body: string; suggestions: Suggestions } | undefined;

// Asks the Python service in backend/suggestions for trails like the ones someone loved.
// Notes, photos and dates stay out of the request, and so does who is asking.
export function useSuggestions(ranked: Hike[]) {
  const body = JSON.stringify({ hikes: ranked.map(({ name, location, sentiment, difficulty, lengthMiles }) => ({ name, location, sentiment: sentiment ?? 'It was okay', difficulty, miles: lengthMiles })) });
  const [answer, setAnswer] = useState(last);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const ready = answer?.body === body;
  useEffect(() => {
    setFailed(false);
    if (ready || !ranked.some(hike => hike.sentiment === 'Loved it')) return;
    const controller = new AbortController();
    let current = true;
    const timeout = setTimeout(() => controller.abort(), 15000);
    (async () => {
      try {
        const response = await fetch(serverUrl('/api/suggestions'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: controller.signal });
        if (!response.ok) throw new Error(`Suggestions answered ${response.status}`);
        const suggestions: Suggestions = await response.json();
        if (!current) return;
        last = { body, suggestions };
        setAnswer(last);
      } catch {
        if (current) setFailed(true);
      } finally {
        clearTimeout(timeout);
      }
    })();
    return () => { current = false; clearTimeout(timeout); controller.abort(); };
  }, [body, attempt]);
  return { suggestions: ready ? answer!.suggestions : undefined, failed, retry: () => setAttempt(attempt + 1) };
}
