import { inState, matchesQuery, Trail } from '../frontend/src/hikeSearch';

const hikeable = /(^|;)(natural|national_park|leisure\.park|beach|tourism\.attraction\.viewpoint)/;
// Geoapify files trails under streets, and leaves some ridges, lakes and trailheads without a category. Their names tell them apart.
const trailName = /\b(trail|path|footpath|loop|greenway|fire road|carriage road)\b/i;
const outdoorName = /^lake\b|\b(trail|trailhead|ridge|loop|falls|canyon|gorge|notch|pass|peak|summit|mountain|lookout|ledge|dome|butte|basin|glacier|meadows|lake|pond)$/i;
const indoors = /parking|dental|church|school|station|medical/i;

function isHike({ name, category = '', result_type }: any) {
  if (!name || indoors.test(name)) return false;
  return hikeable.test(category) || (result_type === 'street' ? trailName.test(name) : result_type === 'amenity' && /^(accommodation\.hut)?$/.test(category) && outdoorName.test(name));
}

// Turns Geoapify's answers into a short list of hikes. OpenStreetMap splits one trail into many pieces, so repeats are dropped.
export function readTrails(query: string, places: any[], state?: string): Trail[] {
  const hikes = places.filter(isHike);
  const matches = hikes.filter(({ name, state }) => matchesQuery(query, { name, location: state }));
  // Looser matches only help when nothing fits what was typed, such as after a typo.
  // An exact name comes first and trails filed as streets last.
  const order = ({ name, result_type }: any) => name.toLowerCase() === query.toLowerCase() ? 0 : result_type === 'street' ? 2 : 1;
  const best = (matches.length ? matches : hikes).sort((a, b) => order(a) - order(b));
  const trails = new Map<string, Trail>();
  for (const { name, county, state, country, country_code } of best) {
    const location = [...new Set([county, state, country_code === 'us' ? undefined : country].filter(Boolean))].join(', ') || undefined;
    const key = `${name}|${location}`.toLowerCase().replace(' county,', ',');
    if (!trails.has(key)) trails.set(key, { name: name.slice(0, 120), location });
  }
  return inState([...trails.values()], state).slice(0, 10);
}
