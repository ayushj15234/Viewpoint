import { readTrails } from './geoapify';
import { findState } from '../frontend/src/hikeSearch';

// Runs on Vercel's server, so the Geoapify key never reaches the browser. The key is set in Vercel, not in this repository.
async function ask(endpoint: 'autocomplete' | 'search', text: string, apiKey: string): Promise<any[]> {
  const query = new URLSearchParams({ text, limit: '20', lang: 'en', format: 'json', apiKey });
  const response = await fetch(`https://api.geoapify.com/v1/geocode/${endpoint}?${query}`, { signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw response.status;
  return (await response.json()).results ?? [];
}

const answer = (body: object, status: number, cache = 'no-store') => Response.json(body, { status, headers: { 'Cache-Control': cache, 'Access-Control-Allow-Origin': '*' } });

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const text = (params.get('q') ?? '').trim();
  const state = findState(params.get('state') ?? '');
  const apiKey = process.env.GEOAPIFY_API_KEY?.trim();
  if (text.length < 3 || text.length > 120) return answer({ error: 'Search for 3 to 120 letters.' }, 400);
  if (!apiKey) return answer({ error: 'GEOAPIFY_API_KEY is not set in Vercel.' }, 503);
  // Autocomplete handles half-typed names, and search is better at whole ones. Either alone misses well-known hikes.
  // A lone last letter, as in "snow l", makes Geoapify find nothing, so it is only used to filter the answer.
  const asked = text.replace(/(\S{3,})\s+[a-z]$/i, '$1');
  // Geoapify lists towns before lakes and peaks, so naming the state is what finds places like Snow Lake.
  const results = await Promise.allSettled(state
    ? [ask('autocomplete', `${asked}, ${state}`, apiKey), ask('autocomplete', asked, apiKey)]
    : [ask('autocomplete', asked, apiKey), ask('search', text, apiKey)]);
  const places = results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
  if (results.every(result => result.status === 'rejected')) {
    // Only the status number is passed on. A network error's text could include the address, which holds the key.
    const status = results.map(result => result.status === 'rejected' && result.reason).find(reason => typeof reason === 'number');
    return answer({ error: status ? `Geoapify answered ${status}. 401 or 403 means it refused the key.` : 'Geoapify did not answer in time.' }, 502);
  }
  // Vercel keeps full answers for a day, so popular hikes don't use up the free daily limit.
  const complete = results.every(result => result.status === 'fulfilled');
  return answer({ trails: readTrails(text, places, state) }, 200, complete ? 'public, s-maxage=86400' : 'no-store');
}
