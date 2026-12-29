import { useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { colors, Press, SaveButton } from './HikeScreens';
import { difficultyLabels, Hike } from './hikes';
import { Trail } from './hikeSearch';
import { useSuggestions } from './useSuggestions';
import { useWanted } from './useWanted';

// Real trails like the ones someone loved. Saving needs an account, because that is where Want to hike is kept.
export function SuggestedList({ hikes, saves, onLog }: { hikes: Hike[]; saves?: ReturnType<typeof useWanted>; onLog: (trail: Trail) => void }) {
  const { suggestions, failed, retry } = useSuggestions(hikes);
  const [elsewhere, setElsewhere] = useState(false);
  if (!hikes.some(hike => hike.sentiment === 'Loved it')) return <Text style={s.empty}>Rate a hike “Loved it”, and trails like it show here.</Text>;
  return <View>
    <Text accessibilityRole="header" style={s.title}>Hikes you might like</Text>
    <View style={s.tabs}>{[suggestions?.state ? `In ${suggestions.state}` : 'In your state', 'Other states'].map((label, i) => { const selected = elsewhere === Boolean(i); return <Press key={i} hitSlop={{ top: 6, bottom: 6 }} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setElsewhere(Boolean(i))} style={[s.tab, selected && s.selected]}><Text style={[s.tabText, selected && s.selectedText]}>{label}</Text></Press>; })}</View>
    {failed ? <View style={s.message}><Text accessibilityRole="alert" style={s.error}>Couldn’t get suggestions. Check your connection and try again.</Text><Press accessibilityRole="button" onPress={retry} style={s.action}><Text style={s.link}>Try again</Text></Press></View>
      : !suggestions && <View style={s.loading}><ActivityIndicator color={colors.green} /><Text style={s.help}>Finding trails like your favorites…</Text></View>}
    {saves?.failed === 'save' && <Text accessibilityRole="alert" style={s.error}>Next up couldn’t be changed. Check your connection and try again.</Text>}
    {!failed && suggestions && !elsewhere && !suggestions.state && <Text style={s.empty}>None of your hikes say which US state they’re in. Edit one to add its location, or look at other states.</Text>}
    {!failed && elsewhere && suggestions && <Text style={s.help}>National park trails and National Recreation Trails, each in a different state.</Text>}
    {!failed && suggestions?.[elsewhere ? 'other_states' : 'in_state'].map(({ name, location, miles, climb_feet, difficulty, lat, lon, why }) => {
      const trail = { name, location };
      return <View key={`${name}|${location}`} style={s.row}>
        <Text style={s.name}>{name}</Text>
        <Text style={s.help}>{location}</Text>
        <Text style={s.help}>{miles} mi · {climb_feet.toLocaleString('en-US')} ft climb · {difficultyLabels[difficulty - 1]}</Text>
        <Text style={s.why}>{why}</Text>
        <View style={s.actions}>
          {saves?.wanted && <SaveButton name={name} saved={saves.wants(trail)} onPress={() => saves.wants(trail) ? saves.remove(trail) : saves.add(trail)} />}
          <Press accessibilityRole="link" accessibilityLabel={`See ${name} on a map`} onPress={() => Linking.openURL(`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=14/${lat}/${lon}`)} style={s.action}><Text style={s.link}>See map</Text></Press>
          <Press accessibilityRole="button" accessibilityLabel={`Log ${name}`} onPress={() => onLog(trail)} style={s.action}><Text style={s.link}>Log it</Text></Press>
        </View>
      </View>;
    })}
    {!failed && suggestions && <Text style={s.note}>Length, climb and difficulty are estimates from US Geological Survey trail maps for the whole walk. They can miss part of a trail, so check the route and conditions before you go.</Text>}
  </View>;
}

const s = StyleSheet.create({
  title: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2, color: colors.ink, marginTop: 8 },
  help: { fontSize: 14, lineHeight: 21, color: colors.muted }, name: { fontSize: 17, fontWeight: '600', color: colors.ink }, why: { fontSize: 15, lineHeight: 22, color: colors.ink, marginTop: 8 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 11 }, tab: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 15, borderRadius: 18, borderWidth: 1, borderColor: colors.line }, selected: { borderColor: colors.green, backgroundColor: colors.soft }, tabText: { fontSize: 14, fontWeight: '600', color: colors.muted }, selectedText: { color: colors.green },
  row: { paddingTop: 20, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 24 }, action: { minHeight: 48, justifyContent: 'center' }, link: { fontSize: 15, fontWeight: '600', color: colors.green },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 28 }, message: { paddingVertical: 12 },
  error: { fontSize: 15, lineHeight: 21, color: colors.error, marginTop: 12 }, empty: { fontSize: 16, lineHeight: 24, color: colors.muted, paddingVertical: 28 }, note: { fontSize: 14, lineHeight: 21, color: colors.muted, marginTop: 16 },
});
