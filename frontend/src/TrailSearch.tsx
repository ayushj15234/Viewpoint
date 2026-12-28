import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { colors, Press } from './HikeScreens';
import { Hike } from './hikes';
import { findHike } from './journal';
import { findState, knownTrails, MIN_QUERY, searchTrails, Trail, usualState } from './hikeSearch';

type Results = { query: string; state?: string; trails?: Trail[]; failed?: boolean };

// The first step of logging: find the hike by name and pick it, or add it by hand.
// `near` picks the state to start with.
export function TrailSearch({ title = 'Which hike did you do?', query, onQuery, hikes, near = hikes, onPick }: { title?: string; query: string; onQuery: (query: string) => void; hikes: Hike[]; near?: Hike[]; onPick: (trail: Trail) => void }) {
  const [results, setResults] = useState<Results>({ query: '' });
  const [attempt, setAttempt] = useState(0);
  const [stateText, setStateText] = useState(() => usualState(near) ?? '');
  const state = findState(stateText);
  const text = query.trim();
  const ready = text.length >= MIN_QUERY;
  useEffect(() => {
    if (!ready) return;
    let current = true;
    // A short pause in typing keeps this to a few searches per name. Each one uses 2 of Geoapify's 3,000 free daily credits.
    const timer = setTimeout(() => {
      searchTrails(text, state, () => current).then(
        trails => { if (current) setResults({ query: text, state, trails }); },
        () => { if (current) setResults({ query: text, state, failed: true }); });
    }, 300);
    return () => { current = false; clearTimeout(timer); };
  }, [text, state, ready, attempt]);
  const done = ready && results.query === text && results.state === state;
  const trails = ready ? knownTrails(text, state, done ? results.trails : []) : [];
  const alreadyAdded = findHike(hikes, { name: text });
  return <View>
    <Text accessibilityRole="header" style={s.title}>{title}</Text>
    <View style={s.search}>
      <Feather name="search" size={19} color={colors.muted} />
      <TextInput accessibilityLabel="Search for your hike" placeholder="e.g. Mount Tammany" placeholderTextColor={colors.muted} value={query} onChangeText={onQuery} maxLength={120} autoFocus autoCapitalize="words" autoCorrect={false} returnKeyType="search" style={s.input} />
      {query.length > 0 && <Press accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => onQuery('')} style={s.clear}><Feather name="x" size={18} color={colors.green} /></Press>}
    </View>
    <View style={s.state}>
      <Text style={s.stateLabel}>State</Text>
      <TextInput accessibilityLabel="State, optional" placeholder="Optional, e.g. WA" placeholderTextColor={colors.muted} value={stateText} onChangeText={setStateText} maxLength={30} autoCapitalize="words" autoCorrect={false} selectTextOnFocus style={s.input} />
      {state && <Text style={s.stateHelp}>Shown first</Text>}
    </View>
    {!ready && <Text style={s.help}>Type at least {MIN_QUERY} letters of a trail, peak or park.</Text>}
    {ready && !done && !trails.length && <View style={s.loading}><ActivityIndicator color={colors.green} /><Text style={s.help}>Searching…</Text></View>}
    {done && results.failed && <View><Text accessibilityRole="alert" style={s.help}>The search isn’t answering right now. Try again, or add your hike below.</Text><Press accessibilityRole="button" onPress={() => { setResults({ query: '' }); setAttempt(attempt + 1); }} style={s.retry}><Text style={s.link}>Try again</Text></Press></View>}
    {done && results.trails && !trails.length && <Text style={s.help}>No hikes found for “{text}”. Check the spelling, or add it below.</Text>}
    {trails.map(trail => {
      const ranked = findHike(hikes, trail);
      return <Press key={`${trail.name}|${trail.location}`} accessibilityRole="button" accessibilityLabel={`${trail.name}, ${trail.location ?? 'location unknown'}${ranked ? `, ranked #${hikes.indexOf(ranked) + 1}, log another visit` : ''}`} onPress={() => onPick(trail)} style={s.row}>
        <View style={s.grow}><Text style={s.name}>{trail.name}</Text><Text style={s.rowHelp}>{trail.location ?? 'Location unknown'}</Text></View>
        {ranked && <Text style={s.rowHelp}>Ranked #{hikes.indexOf(ranked) + 1}</Text>}<Feather name="chevron-right" size={20} color={colors.green} />
      </Press>;
    })}
    {ready && alreadyAdded && !trails.some(trail => findHike(hikes, trail) === alreadyAdded) && <Press accessibilityRole="button" accessibilityLabel={`Log another visit to ${alreadyAdded.name}`} onPress={() => onPick(alreadyAdded)} style={[s.row, s.last]}>
      <Feather name="plus" size={20} color={colors.green} /><View style={s.grow}><Text style={[s.name, s.add]}>Log another visit to “{alreadyAdded.name}”</Text><Text style={s.rowHelp}>{alreadyAdded.location ?? 'Location not added'} · Ranked #{hikes.indexOf(alreadyAdded) + 1}</Text></View>
    </Press>}
    {ready && !alreadyAdded && <Press accessibilityRole="button" accessibilityLabel={`Add ${text} myself`} onPress={() => onPick({ name: text })} style={[s.row, s.last]}>
      <Feather name="plus" size={20} color={colors.green} /><View style={s.grow}><Text style={[s.name, s.add]}>Add “{text}” myself</Text><Text style={s.rowHelp}>For hikes the search can’t find</Text></View>
    </Press>}
    <View style={s.credits}>
      <Press accessibilityRole="link" onPress={() => Linking.openURL('https://www.geoapify.com/')} style={s.credit}><Text style={s.creditText}>Powered by Geoapify</Text></Press>
      <Press accessibilityRole="link" onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')} style={s.credit}><Text style={s.creditText}>© OpenStreetMap contributors</Text></Press>
    </View>
  </View>;
}

const s = StyleSheet.create({
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.3, color: colors.ink, marginBottom: 16 },
  search: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.white, minHeight: 52 },
  input: { flex: 1, minWidth: 0, fontSize: 17, color: colors.ink, paddingVertical: 14, paddingHorizontal: 9 },
  state: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, marginTop: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.white, minHeight: 48 },
  stateLabel: { fontSize: 15, fontWeight: '600', color: colors.ink }, stateHelp: { fontSize: 14, color: colors.muted },
  clear: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  help: { fontSize: 15, lineHeight: 22, color: colors.muted, marginTop: 16 },
  loading: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  retry: { minHeight: 48, justifyContent: 'center' }, link: { color: colors.green, fontSize: 17, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  last: { borderBottomWidth: 0 }, grow: { flex: 1 },
  name: { fontSize: 17, fontWeight: '600', color: colors.ink }, add: { color: colors.green },
  rowHelp: { fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 2 },
  credits: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, marginTop: 8 }, credit: { minHeight: 48, justifyContent: 'center' }, creditText: { fontSize: 13, color: colors.muted, textDecorationLine: 'underline' },
});
