import { ComponentRef, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import FontAwesome5 from '@expo/vector-icons/FontAwesome5';
import { Result, signInWithGoogle, signInWithGoogleToken } from './account';
import { colors, Press } from './HikeScreens';

// Google's own button shows this site's address on its sign-in page. The older way, through Supabase, shows Supabase's.
// It only works on addresses listed in the Google client, which can't hold every preview, so those use the older way.
const LIVE_SITE = 'https://viewpoint-kohl.vercel.app';
const CLIENT_ID = '239785234686-4lr8l7hkvu5i0ia9qurtulp78idabdma.apps.googleusercontent.com';

type Google = { accounts: { id: {
  initialize: (options: { client_id: string; nonce: string; callback: (answer: { credential: string }) => void }) => void;
  renderButton: (parent: HTMLElement, options: Record<string, string | number>) => void;
} } };

let script: Promise<Google> | undefined;
function loadGoogle() {
  return script ??= new Promise<Google>((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = 'https://accounts.google.com/gsi/client';
    tag.async = true;
    tag.onload = () => resolve((window as unknown as { google: Google }).google);
    tag.onerror = () => { script = undefined; tag.remove(); reject(new Error('Google did not load')); };
    document.head.append(tag);
  });
}

// Google puts the hash in its answer and Supabase checks it against the original, so a stolen answer can't be used again.
async function makeNonce() {
  const nonce = [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce));
  return { nonce, hashed: [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('') };
}

export function GoogleButton({ busy, run }: { busy: boolean; run: (action: () => Promise<Result>) => void }) {
  const place = useRef<ComponentRef<typeof View>>(null);
  const [ready, setReady] = useState(false);
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    if (window.location.origin !== LIVE_SITE) return;
    let shown = true;
    Promise.all([loadGoogle(), makeNonce()]).then(([google, { nonce, hashed }]) => {
      const parent = place.current as unknown as HTMLElement | null;
      if (!shown || !parent) return;
      google.accounts.id.initialize({ client_id: CLIENT_ID, nonce: hashed, callback: ({ credential }) => latest.current(() => signInWithGoogleToken(credential, nonce)) });
      google.accounts.id.renderButton(parent, { theme: 'outline', size: 'large', text: 'continue_with', width: Math.min(400, Math.floor(parent.clientWidth)) });
      setReady(true);
    }).catch(() => { /* A blocker can stop Google's script. The button below still works. */ });
    return () => { shown = false; };
  }, []);
  return <>
    <View ref={place} style={s.google} />
    {!ready && <Press accessibilityRole="button" accessibilityLabel="Continue with Google" disabled={busy} onPress={() => run(signInWithGoogle)} style={s.button}><FontAwesome5 name="google" size={18} color={colors.green} /><Text style={s.text}>Continue with Google</Text></Press>}
  </>;
}

const s = StyleSheet.create({
  google: { alignItems: 'center' },
  button: { minHeight: 52, borderRadius: 12, borderWidth: 1.5, borderColor: colors.green, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 }, text: { color: colors.green, fontSize: 16, fontWeight: '600' },
});
