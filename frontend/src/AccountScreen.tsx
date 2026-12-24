import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import FontAwesome5 from '@expo/vector-icons/FontAwesome5';
import { Result, signIn, signInWithGoogle, signOut, signUp } from './account';
import { colors, page, Press } from './HikeScreens';

const MIN_PASSWORD = 8;

function Field({ label, ...input }: { label: string } & TextInputProps) {
  return <View><Text style={s.fieldLabel}>{label}</Text><TextInput accessibilityLabel={label} style={s.input} {...input} /></View>;
}

type Props = { user?: { id: string; email: string; name?: string }; problem?: string; onDevice: number; status: string; unsent: number; saveName: (name: string) => Promise<Result>; onBack: () => void };

export function AccountScreen({ user, problem, onDevice, status, unsent, saveName, onBack }: Props) {
  return <View style={s.flex}>
    <View style={s.bar}><View style={[page, s.barContent]}><Press accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={s.back}><Feather name="arrow-left" size={23} color={colors.green} /></Press><Text style={s.barTitle}>Account</Text></View></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[page, s.body]}>
      {user ? <SignedIn key={`${user.id}${user.name ?? ''}`} user={user} status={status} unsent={unsent} saveName={saveName} /> : <SignedOut problem={problem} onDevice={onDevice} />}
    </ScrollView>
  </View>;
}

function Message({ error, notice }: Result) {
  return <>{error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}{notice && <Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}</>;
}

function SignedOut({ problem, onDevice }: { problem?: string; onDevice: number }) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Result>({});
  const ready = /^\S+@\S+\.\S+$/.test(email.trim()) && (creating ? name.trim() !== '' && password.length >= MIN_PASSWORD : password !== '');

  async function run(action: () => Promise<Result>) {
    if (busy) return;
    setBusy(true);
    setMessage({});
    setMessage(await action().catch(() => ({ error: 'Something went wrong. Try again in a moment.' })));
    setBusy(false);
  }
  const submit = () => { if (ready) run(() => creating ? signUp(name.trim(), email.trim(), password) : signIn(email.trim(), password)); };

  return <>
    <Text accessibilityRole="header" style={s.title}>{creating ? 'Create your account' : 'Sign in'}</Text>
    <Text style={s.help}>Your hikes are saved to your account, so they’re on every device you sign in to. Only followers you approve will be able to see them, once following is added.</Text>
    {onDevice > 0 && <Text style={s.help}>{onDevice === 1 ? 'The hike' : `The ${onDevice} hikes`} on this device will move into the account you use here, for good.</Text>}
    <Message error={problem} />
    {/* On phones, coming back from Google needs a set-up that isn't there yet. */}
    {Platform.OS === 'web' && <>
      <Press accessibilityRole="button" accessibilityLabel="Continue with Google" disabled={busy} onPress={() => run(signInWithGoogle)} style={s.secondary}><FontAwesome5 name="google" size={18} color={colors.green} /><Text style={s.secondaryText}>Continue with Google</Text></Press>
      <Text style={s.or}>or use your email</Text>
    </>}
    {creating && <Field label="Your name" value={name} onChangeText={setName} maxLength={50} autoComplete="name" />}
    <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" />
    <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete={creating ? 'new-password' : 'current-password'} onSubmitEditing={submit} />
    {creating && <Text style={s.small}>At least {MIN_PASSWORD} characters.</Text>}
    <Message {...message} />
    <Press accessibilityRole="button" accessibilityState={{ disabled: !ready || busy }} disabled={!ready || busy} onPress={submit} style={[s.primary, (!ready || busy) && s.disabled]}><Text style={s.primaryText}>{busy ? 'One moment…' : creating ? 'Create account' : 'Sign in'}</Text></Press>
    <Press accessibilityRole="button" onPress={() => { setCreating(!creating); setMessage({}); }} style={s.link}><Text style={s.linkText}>{creating ? 'I already have an account' : 'Create an account'}</Text></Press>
  </>;
}

function SignedIn({ user, status, unsent, saveName }: { user: { email: string; name?: string }; status: string; unsent: number; saveName: (name: string) => Promise<Result> }) {
  const [name, setName] = useState(user.name ?? '');
  const [message, setMessage] = useState<Result>({});
  const changed = name.trim() !== '' && name.trim() !== user.name;
  const save = async () => { if (changed) setMessage(await saveName(name.trim())); };
  return <>
    <Text accessibilityRole="header" style={s.title}>Your account</Text>
    <Text style={s.help}>Signed in as {user.email}</Text>
    <Text style={s.help}>{status}</Text>
    <Field label="Your name" value={name} onChangeText={setName} maxLength={50} autoComplete="name" onSubmitEditing={save} />
    <Message {...message} />
    <Press accessibilityRole="button" accessibilityState={{ disabled: !changed }} disabled={!changed} onPress={save} style={[s.primary, !changed && s.disabled]}><Text style={s.primaryText}>Save name</Text></Press>
    {unsent > 0 && <Text style={s.help}>If you sign out now, {unsent === 1 ? '1 hike waits' : `${unsent} hikes wait`} on this device until you sign in here again.</Text>}
    <Press accessibilityRole="button" onPress={() => signOut()} style={s.secondary}><Text style={s.secondaryText}>Sign out</Text></Press>
    <Text style={s.small}>Signing out hides your hikes on this device. They stay in your account.</Text>
  </>;
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  bar: { borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth }, barContent: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  back: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }, barTitle: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2, color: colors.ink },
  body: { padding: 24, paddingBottom: 40, gap: 16 },
  title: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: -0.4, color: colors.ink },
  help: { fontSize: 16, lineHeight: 24, color: colors.muted }, small: { fontSize: 14, lineHeight: 20, color: colors.muted },
  error: { fontSize: 15, lineHeight: 21, color: colors.error }, notice: { fontSize: 15, lineHeight: 21, color: colors.green, fontWeight: '600' },
  fieldLabel: { fontSize: 15, color: colors.muted, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 14, fontSize: 17, color: colors.ink, backgroundColor: colors.white, minHeight: 52 },
  or: { textAlign: 'center', fontSize: 14, color: colors.muted },
  primary: { minHeight: 52, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 }, primaryText: { color: colors.white, fontSize: 16, fontWeight: '600' }, disabled: { opacity: 0.45 },
  secondary: { minHeight: 52, borderRadius: 12, borderWidth: 1.5, borderColor: colors.green, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 }, secondaryText: { color: colors.green, fontSize: 16, fontWeight: '600' },
  link: { minHeight: 48, alignItems: 'center', justifyContent: 'center' }, linkText: { color: colors.green, fontSize: 16, fontWeight: '600' },
});
