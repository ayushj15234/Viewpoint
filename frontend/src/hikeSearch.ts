export type Trail = { name: string; location?: string };

export const MIN_QUERY = 3;

const states = Object.fromEntries('AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,DC District of Columbia,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming'
  .split(',').map(entry => [entry.slice(0, 2).toLowerCase(), entry.slice(3)]));

// Accepts "WA" or "Washington", in any case.
export function findState(text: string): string | undefined {
  const typed = text.trim().toLowerCase();
  return Object.entries(states).find(([code, name]) => code === typed || name.toLowerCase() === typed)?.[1];
}

const stateOf = ({ location }: { location?: string }) => findState(location?.split(',').pop() ?? '');

// The state most of someone's hikes are in, so they only type it once.
export function usualState(hikes: { location?: string }[]): string | undefined {
  const counts = new Map<string, number>();
  for (const hike of hikes) {
    const state = stateOf(hike);
    if (state) counts.set(state, (counts.get(state) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export const inState = (trails: Trail[], state?: string) => state ? [...trails].sort((a, b) => Number(stateOf(b) === state) - Number(stateOf(a) === state)) : trails;

const words = (text: string) => text.toLowerCase().replace(/['’]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(word => word === 'mt' ? 'mount' : word);

// Every typed word has to start a word of the name. The state counts too, as in "Snow Lake Washington", but not on its own.
export function matchesQuery(query: string, { name, location }: Trail): boolean {
  const typed = words(query), named = words(name), all = [...named, ...words(location?.split(',').pop() ?? '')];
  return typed.every(word => all.some(part => part.startsWith(word))) && typed.some(word => named.some(part => part.startsWith(word)));
}

// The server code in backend/ runs on Vercel. Phones and localhost have no server of their own, so they use the live site's.
const LIVE_SITE = 'https://viewpoint-kohl.vercel.app';
export function serverUrl(path: string) {
  const page = typeof window === 'undefined' ? undefined : window.location;
  return page?.protocol === 'https:' ? path : LIVE_SITE + path;
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const answers = new Map<string, Trail[]>();

// Hikes from earlier answers that still fit, shown at once while the next answer loads.
export function knownTrails(text: string, state?: string, first: Trail[] = []): Trail[] {
  const trails = new Map<string, Trail>();
  for (const trail of [...first, ...[...answers.values()].flat().filter(trail => matchesQuery(text, trail))]) {
    const key = `${trail.name}|${trail.location}`;
    if (!trails.has(key)) trails.set(key, trail);
  }
  return inState([...trails.values()], state).slice(0, 10);
}

export async function searchTrails(text: string, state: string | undefined, isCurrent: () => boolean): Promise<Trail[]> {
  const query = `q=${encodeURIComponent(text.trim().toLowerCase())}${state ? `&state=${encodeURIComponent(state)}` : ''}`;
  const known = answers.get(query);
  if (known) return known;
  for (let attempt = 1; ; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(`${serverUrl('/api/hikes')}?${query}`, { signal: controller.signal });
      if (!response.ok) throw new Error(`Search answered ${response.status}`);
      const { trails } = await response.json();
      answers.set(query, trails);
      return trails;
    } catch (error) {
      if (attempt === 2 || !isCurrent()) throw error;
      await wait(1000);
      if (!isCurrent()) throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
}
