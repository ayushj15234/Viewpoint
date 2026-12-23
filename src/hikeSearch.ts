export type Trail = { name: string; location?: string };

export const MIN_QUERY = 3;

// The search runs in api/hikes.ts on Vercel. Phones and localhost have no server of their own, so they use the live site's.
const LIVE_SITE = 'https://viewpoint-kohl.vercel.app';
function searchUrl() {
  const page = typeof window === 'undefined' ? undefined : window.location;
  return page?.protocol === 'https:' ? '/api/hikes' : `${LIVE_SITE}/api/hikes`;
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const answers = new Map<string, Trail[]>();

export async function searchTrails(text: string, isCurrent: () => boolean): Promise<Trail[]> {
  const query = text.trim().toLowerCase();
  const known = answers.get(query);
  if (known) return known;
  for (let attempt = 1; ; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(`${searchUrl()}?q=${encodeURIComponent(query)}`, { signal: controller.signal });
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
