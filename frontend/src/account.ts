import { useEffect, useRef, useState } from 'react';
import { newId } from './journal';
import { returnedFromSignIn, signInWasRefused, storedUser, supabase } from './supabase';

export { returnedFromSignIn };

const messages: Record<string, string> = {
  invalid_credentials: 'That email and password don’t match an account.',
  email_not_confirmed: 'Confirm your email first. Open the link we sent you, then sign in.',
  user_already_exists: 'There is already an account with this email. Sign in instead.',
  email_exists: 'There is already an account with this email. Sign in instead.',
  weak_password: 'Choose a longer or less common password.',
  email_address_invalid: 'Enter a real email address.',
  validation_failed: 'Check the email address and try again.',
  email_address_not_authorized: 'Email sign-up isn’t open to everyone yet. Use Continue with Google instead.',
  over_email_send_rate_limit: 'Too many emails were sent. Wait an hour, or use Continue with Google.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes and try again.',
};
function explain(error: { code?: string; name?: string }) {
  if (error.name === 'AuthRetryableFetchError') return 'Couldn’t reach the server. Check your connection and try again.';
  return messages[error.code ?? ''] ?? 'Something went wrong. Try again in a moment.';
}

export type Result = { error?: string; notice?: string };
const result = (error: { code?: string; name?: string } | null): Result => error ? { error: explain(error) } : {};

export async function signUp(name: string, email: string, password: string): Promise<Result> {
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { display_name: name }, ...backHere() } });
  if (error || data.session) return result(error);
  // Supabase gives the same answer for an email that already has an account, so nobody can check who uses Viewpoint.
  return { notice: `Check ${email} for a link to confirm your account, and open it in this browser. If you already have an account, sign in instead.` };
}
export const signIn = async (email: string, password: string) => result((await supabase.auth.signInWithPassword({ email, password })).error);
export const signOut = () => supabase.auth.signOut({ scope: 'local' }); // Other devices stay signed in.

// Leaves for Google and comes back to this same site. Every site used must be in Supabase's redirect list.
export async function signInWithGoogle(): Promise<Result> {
  return result((await supabase.auth.signInWithOAuth({ provider: 'google', options: { ...backHere('redirectTo') } })).error);
}
export const signInWithGoogleToken = async (token: string, nonce: string) => result((await supabase.auth.signInWithIdToken({ provider: 'google', token, nonce })).error);

// The slash matters: Supabase's redirect list doesn't match an address without it.
function backHere(option = 'emailRedirectTo') {
  return typeof window === 'undefined' || !window.location ? {} : { [option]: `${window.location.origin}/` };
}

const FIELDS = 'display_name, bio, photo_path';
export type Profile = { name: string; bio: string; photo?: string };

export function useAccount() {
  const [user, setUser] = useState(storedUser);
  const [profile, setProfile] = useState<Profile>();
  const [problem, setProblem] = useState(signInWasRefused ? 'Google sign-in didn’t finish. Try again, or use your email.' : undefined);
  const photoPath = useRef<string | null>(null);
  const owner = useRef(user?.id);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      // Offline, an expired session can't be renewed yet. It is still stored, so stay signed in.
      const next = session?.user ?? storedUser();
      setUser(current => current?.id === next?.id && current?.email === next?.email ? current : next);
    });
    if (returnedFromSignIn && !signInWasRefused) supabase.auth.getSession().then(({ data }) => {
      // A code only works in the browser that asked for it. Confirming an email still counts in any browser.
      if (data.session) return;
      window.history.replaceState(null, '', window.location.pathname);
      setProblem('Sign-in didn’t finish here. If you just confirmed your email, sign in below.');
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function show(id: string, row: { display_name: string; bio: string; photo_path: string | null }) {
    // The photo is private, so it needs a link that stops working after a day.
    const link = row.photo_path ? await supabase.storage.from('avatars').createSignedUrl(row.photo_path, 86400) : undefined;
    if (owner.current !== id) return;
    photoPath.current = row.photo_path;
    setProfile({ name: row.display_name, bio: row.bio, photo: link?.data?.signedUrl });
  }
  async function loadProfile() {
    const id = owner.current;
    if (!id) return;
    const { data } = await supabase.from('profiles').select(FIELDS).eq('id', id).maybeSingle();
    if (data) await show(id, data);
  }
  useEffect(() => {
    owner.current = user?.id;
    setProfile(undefined);
    loadProfile();
  }, [user?.id]);

  async function saveProfile(changes: { display_name?: string; bio?: string; photo_path?: string | null }): Promise<boolean> {
    const id = owner.current;
    if (!id) return false;
    const { data, error } = await supabase.from('profiles').update(changes).eq('id', id).select(FIELDS).maybeSingle();
    if (error || !data) return false;
    await show(id, data);
    return true;
  }
  // Every photo gets a new name, so no device keeps showing an old one. The old file is removed last.
  async function savePhoto(photo: ArrayBuffer | null): Promise<Result> {
    const failed = { error: 'Your photo couldn’t be saved. Check your connection and try again.' };
    const old = photoPath.current;
    const photos = supabase.storage.from('avatars');
    const path = photo && `${owner.current}/${newId()}.jpg`;
    if (path && (await photos.upload(path, photo, { contentType: 'image/jpeg' })).error) return failed;
    if (!await saveProfile({ photo_path: path })) {
      if (path) await photos.remove([path]);
      return failed;
    }
    if (old) await photos.remove([old]);
    return {};
  }

  return {
    user: user && { id: user.id, email: user.email ?? '' }, profile, problem, loadProfile, savePhoto,
    saveDetails: async (name: string, bio: string): Promise<Result> => await saveProfile({ display_name: name, bio }) ? { notice: 'Profile saved.' } : { error: 'Your profile couldn’t be saved. Check your connection and try again.' },
  };
}
