import type { Trail } from './hikeSearch';

const hikeable = /(^|;)(natural|national_park|leisure\.park|beach|tourism\.attraction\.viewpoint)/;
// Geoapify files trails under streets, and leaves some ridges, lakes and trailheads without a category. Their names tell them apart.
const trailName = /\b(trail|path|footpath|loop|greenway|fire road|carriage road)\b/i;
const outdoorName = /^lake\b|\b(trail|trailhead|ridge|loop|falls|canyon|gorge|notch|peak|summit|mountain|lake|pond)$/i;
const indoors = /parking|dental|church/i;

function isHike({ name, category = '', result_type }: any) {
  if (!name || indoors.test(name)) return false;
  return hikeable.test(category) || (result_type === 'street' ? trailName.test(name) : !category && outdoorName.test(name));
}

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// Turns Geoapify's answers into a short list of hikes. OpenStreetMap splits one trail into many pieces, so repeats are dropped.
export function readTrails(query: string, places: any[]): Trail[] {
  const hikes = places.filter(isHike);
  const typed = words(query);
  const matches = hikes.filter(({ name }) => typed.every(word => words(name).some(part => part.startsWith(word))));
  // Looser matches only help when nothing fits what was typed, such as after a typo.
  const best = (matches.length ? matches : hikes).sort((a, b) => Number(a.result_type === 'street') - Number(b.result_type === 'street'));
  const trails = new Map<string, Trail>();
  for (const { name, county, state, country, country_code } of best) {
    const location = [...new Set([county, state, country_code === 'us' ? undefined : country].filter(Boolean))].join(', ') || undefined;
    const key = `${name}|${location}`.toLowerCase().replace(' county,', ',');
    if (!trails.has(key)) trails.set(key, { name: name.slice(0, 120), location });
  }
  return [...trails.values()].slice(0, 10);
}
