import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { colors, Press } from './HikeScreens';
import { Hike } from './hikes';
import { Trail } from './hikeSearch';
import { TrailSearch } from './TrailSearch';
import { useWanted } from './useWanted';

// The Want to hike list of someone who is signed in. Trails come from the search or from friends' hikes.
export function WantedList({ saves, hikes, onLog }: { saves: ReturnType<typeof useWanted>; hikes: Hike[]; onLog: (trail: Trail) => void }) {
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [place, setPlace] = useState('');
  const { wanted, failed } = saves;
  function stop() { setAdding(false); setQuery(''); }
  if (adding) return <View style={s.adding}>
    <TrailSearch title="Which hike is next?" query={query} onQuery={setQuery} hikes={[]} near={hikes} onPick={trail => { saves.add(trail); stop(); }} />
    <Press accessibilityRole="button" onPress={stop} style={s.quiet}><Text style={s.link}>Cancel</Text></Press>
  </View>;
  const matches = wanted?.filter(trail => (trail.location ?? '').toLowerCase().includes(place.trim().toLowerCase())) ?? [];
  return <View>
    {wanted && <Press accessibilityRole="button" accessibilityLabel="Add a hike" onPress={() => setAdding(true)} style={s.add}><Feather name="plus" size={20} color={colors.white} /><Text style={s.addText}>Add a hike</Text></Press>}
    {failed === 'save' && <Text accessibilityRole="alert" style={s.error}>Your list couldn’t be changed. Check your connection and try again.</Text>}
    {!wanted && (failed ? <><Text accessibilityRole="alert" style={s.error}>Couldn’t load your list. Check your connection and try again.</Text><Press accessibilityRole="button" onPress={saves.refresh} style={s.quiet}><Text style={s.link}>Try again</Text></Press></> : <Text style={s.help}>Loading…</Text>)}
    {!!wanted?.length && <TextInput accessibilityLabel="Filter by location" placeholder="Filter by location" placeholderTextColor={colors.muted} value={place} onChangeText={setPlace} style={s.input} />}
    {matches.map(trail => <View key={`${trail.name}|${trail.location}`} style={s.row}>
      <View style={s.grow}><Text style={s.name}>{trail.name}</Text><Text style={s.help}>{trail.location ?? 'Location not added'}</Text></View>
      <Press accessibilityRole="button" accessibilityLabel={`Log ${trail.name}`} onPress={() => onLog(trail)} style={s.action}><Text style={s.link}>Log it</Text></Press>
      <Press accessibilityRole="button" accessibilityLabel={`Remove ${trail.name} from Want to hike`} onPress={() => saves.remove(trail)} style={s.action}><Feather name="x" size={20} color={colors.muted} /></Press>
    </View>)}
    {wanted && !matches.length && <Text style={s.empty}>{wanted.length ? 'No hikes there. Try another location.' : 'Nothing here yet. Add a hike, or save one from a friend in your feed.'}</Text>}
    {!!wanted?.length && <Text style={s.note}>Only you can see this list. A hike leaves it when you log it.</Text>}
  </View>;
}

const s = StyleSheet.create({
  grow: { flex: 1 }, adding: { marginTop: 12 },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 52, borderRadius: 12, backgroundColor: colors.green, marginTop: 4 }, addText: { fontSize: 16, fontWeight: '600', color: colors.white },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, borderRadius: 10, fontSize: 16, color: colors.ink, backgroundColor: colors.white, marginTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  name: { fontSize: 17, fontWeight: '600', color: colors.ink }, help: { fontSize: 14, lineHeight: 21, color: colors.muted }, note: { fontSize: 14, lineHeight: 21, color: colors.muted, marginTop: 16 },
  action: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }, quiet: { minHeight: 48, alignSelf: 'flex-start', justifyContent: 'center' }, link: { fontSize: 16, fontWeight: '600', color: colors.green },
  error: { fontSize: 15, lineHeight: 21, color: colors.error, marginTop: 12 }, empty: { fontSize: 16, lineHeight: 24, color: colors.muted, paddingVertical: 28 },
});
