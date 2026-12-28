import { AppState, Platform } from 'react-native';
import { createClient, User } from '@supabase/supabase-js';
import { Hike } from './hikes';
import { fromRow, HikeRow, toRow } from './journal';

const onWeb = Platform.OS === 'web';
const SESSION_KEY = 'viewpoint.session';

// Google and the confirmation email send people back with a code or an error in the address.
// Supabase removes the code while it signs them in, so read both first.
const returned = onWeb ? new URLSearchParams(`${window.location.search.slice(1)}&${window.location.hash.slice(1)}`) : new URLSearchParams();
export const returnedFromSignIn = returned.has('code') || returned.has('error');
export const signInWasRefused = returned.has('error');
if (signInWasRefused) window.history.replaceState(null, '', window.location.pathname);

// The publishable key is meant to be public. The access rules in backend/supabase keep data private.
// A secret key must never go here.
export const supabase = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://afqsfwcxgfmsahnvycef.supabase.co',
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_Hv3hAAJx-RPNmhZxuTd_7Q_A03Aanzr',
  { auth: {
    storageKey: SESSION_KEY,
    // Browsers find localStorage on their own, and fall back to memory when it is blocked.
    ...(onWeb ? {} : { storage: localStorage }),
    detectSessionInUrl: onWeb,
    // PKCE: a sign-in link only works in the browser that asked for it, so a link from someone else
    // can't sign you in to their account.
    flowType: 'pkce',
  } },
);

// Phones pause timers in the background, so only refresh the session while the app is open.
if (!onWeb) AppState.addEventListener('change', state => state === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh());

// Who is signed in, without waiting for the network, so the right hikes show at once and offline.
export function storedUser(): User | undefined {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null')?.user;
  } catch {
    return undefined;
  }
}

// Gives up after 15 seconds, so a bad connection never blocks the next try.
async function withTimeout<T>(request: (signal: AbortSignal) => PromiseLike<{ data: T; error: Error | null }>) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const { data, error } = await request(controller.signal);
    if (error) throw error;
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

// Followers can read each other's hikes, so ask for one person's. Supabase returns at most 1,000 rows.
export async function fetchHikes(userId: string): Promise<Hike[]> {
  const rows = await withTimeout(signal => supabase.from('hikes').select('*').eq('user_id', userId).order('rank_order').order('id').abortSignal(signal));
  return (rows as HikeRow[]).map(fromRow);
}

export type SharedHike = { hike: Hike; userId: string; loggedAt: string };
// Every hike of the people this person follows. The access rules leave out everyone else's.
export async function fetchFriendsHikes(me: string): Promise<SharedHike[]> {
  const all: (HikeRow & { user_id: string; created_at: string })[] = [];
  // Supabase returns at most 1,000 rows at a time, and scores need a person's whole list.
  for (let more = true; more;) {
    const rows = await withTimeout(signal => supabase.from('hikes').select('*').neq('user_id', me).order('rank_order').order('id').range(all.length, all.length + 999).abortSignal(signal)) as typeof all;
    all.push(...rows);
    more = rows.length === 1000;
  }
  return all.map(row => ({ hike: fromRow(row), userId: row.user_id, loggedAt: row.created_at }));
}

// Adds new hikes and updates ones the account already has.
export async function sendHikes(userId: string, hikes: Hike[]) {
  // Someone else may have signed in while the rating form was open. The database refuses photos from another account.
  const rows = hikes.map(toRow).map(row => ({ ...row, user_id: userId, photos: row.photos.filter(path => path.startsWith(`${userId}/`)) }));
  await withTimeout(signal => supabase.from('hikes').upsert(rows).abortSignal(signal));
}
