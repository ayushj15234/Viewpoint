import { readTrails } from '../src/geoapify';

// Runs on Vercel's server, so the Geoapify key never reaches the browser. The key is set in Vercel, not in this repository.
async function ask(endpoint: 'autocomplete' | 'search', text: string, apiKey: string): Promise<any[]> {
  const query = new URLSearchParams({ text, limit: '20', lang: 'en', format: 'json', apiKey });
  const response = await fetch(`https://api.geoapify.com/v1/geocode/${endpoint}?${query}`, { signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error(`Geoapify answered ${response.status}`);
  return (await response.json()).results ?? [];
}

const answer = (body: object, status: number, cache = 'no-store') => Response.json(body, { status, headers: { 'Cache-Control': cache, 'Access-Control-Allow-Origin': '*' } });

export async function GET(request: Request) {
  const text = (new URL(request.url).searchParams.get('q') ?? '').trim();
  const apiKey = process.env.GEOAPIFY_API_KEY;
  if (text.length < 3 || text.length > 120) return answer({ error: 'Search for 3 to 120 letters.' }, 400);
  if (!apiKey) return answer({ error: 'GEOAPIFY_API_KEY is not set in Vercel.' }, 503);
  // Autocomplete handles half-typed names, and search is better at whole ones. Either alone misses well-known hikes.
  const results = await Promise.allSettled([ask('autocomplete', text, apiKey), ask('search', text, apiKey)]);
  const places = results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
  if (results.every(result => result.status === 'rejected')) return answer({ error: 'The search is not answering.' }, 502);
  // Vercel keeps full answers for a day, so popular hikes don't use up the free daily limit.
  const complete = results.every(result => result.status === 'fulfilled');
  return answer({ trails: readTrails(text, places) }, 200, complete ? 'public, s-maxage=86400' : 'no-store');
}
