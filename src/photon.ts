export type Trail = { name: string; location?: string };

// Photon is a free search service for OpenStreetMap places. It needs no key, but it refuses bursts of requests.
const PHOTON = 'https://photon.komoot.io/api/';
export const MIN_QUERY = 3;

const hikeable: Record<string, string[]> = {
  natural: ['peak', 'volcano', 'ridge', 'arete', 'saddle', 'water', 'beach', 'cliff', 'bare_rock', 'valley', 'arch', 'cave_entrance', 'spring', 'wood', 'cape', 'glacier'],
  highway: ['path', 'footway', 'track', 'bridleway', 'steps', 'trailhead'],
  route: ['hiking', 'foot'],
  water: ['lake', 'pond', 'reservoir'],
  waterway: ['waterfall', 'river', 'stream'],
  leisure: ['park', 'nature_reserve'],
  boundary: ['national_park', 'protected_area'],
  tourism: ['viewpoint', 'attraction'],
};

// Keeps places people hike, and drops streets, churches and repeats. OpenStreetMap splits one trail into many pieces.
export function readTrails(data: any): Trail[] {
  const trails = new Map<string, Trail>();
  for (const { properties: place } of data?.features ?? []) {
    if (!place?.name || !hikeable[place.osm_key]?.includes(place.osm_value)) continue;
    const region = [place.county, place.state, place.countrycode === 'US' ? undefined : place.country];
    const location = [...new Set(region.filter(Boolean))].join(', ') || undefined;
    const key = `${place.name}|${location}`.toLowerCase();
    if (!trails.has(key)) trails.set(key, { name: place.name.slice(0, 120), location });
  }
  return [...trails.values()].slice(0, 8);
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const answers = new Map<string, Trail[]>();

export async function searchTrails(text: string, isCurrent: () => boolean): Promise<Trail[]> {
  const query = text.trim().toLowerCase();
  const known = answers.get(query);
  if (known) return known;
  for (let attempt = 1; ; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`${PHOTON}?q=${encodeURIComponent(query)}&limit=20&lang=en`, { signal: controller.signal });
      if (!response.ok) throw new Error(`Search answered ${response.status}`);
      const trails = readTrails(await response.json());
      answers.set(query, trails);
      return trails;
    } catch (error) {
      if (attempt === 3 || !isCurrent()) throw error;
      await wait(attempt * 1000);
      if (!isCurrent()) throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
}
