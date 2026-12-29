import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, page, Press, RatingButton, ScorePill } from './HikeScreens';
import { difficultyLabels, formatDuration, Hike, hikedText } from './hikes';
import { Trail } from './hikeSearch';
import { useWanted } from './useWanted';
import { SuggestedList } from './SuggestedList';
import { WantedList } from './WantedList';
import { CALIBRATION_COUNT, filterHikes, ListFilters, personalScore } from './ranking';

const empty: ListFilters = { location: '', difficulty: 0, duration: 0, length: 0 };
export function YourLists({ demo, start = 'Ranked', saves, onLog, hikes, visitsOf, onRating, saved, onOpen }: { demo: boolean; start?: string; saves?: ReturnType<typeof useWanted>; onLog: (trail: Trail) => void; hikes: Hike[]; visitsOf: (hike: Hike) => Hike[]; onRating: (hike: Hike) => void; saved: Hike[]; onOpen: (hike: Hike) => void }) {
  const [source, setSource] = useState(start);
  const [filters, setFilters] = useState(empty);
  const matches = filterHikes(source === 'Ranked' ? hikes : saved, filters);
  function choices<K extends keyof ListFilters>(key: K, values: { label: string; value: ListFilters[K] }[]) {
    return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.choices}>{values.map(item => <Press key={String(item.value)} hitSlop={{ top: 6, bottom: 6 }} accessibilityRole="button" accessibilityState={{ selected: filters[key] === item.value }} onPress={() => setFilters(current => ({ ...current, [key]: item.value }))} style={[s.choice, filters[key] === item.value && s.selected]}><Text style={[s.choiceText, filters[key] === item.value && s.selectedText]}>{item.label}</Text></Press>)}</ScrollView>;
  }
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[page, s.body]}>
    <Text accessibilityRole="header" style={s.title}>Your lists</Text><Text style={s.help}>Your trails, sorted for the kind of day you want.</Text>
    <View style={[s.choices, s.lists]}>{['Ranked', 'Want to hike', 'For you'].map(item => <Press key={item} hitSlop={{ top: 6, bottom: 6 }} accessibilityRole="button" accessibilityState={{ selected: source === item }} style={[s.choice, source === item && s.selected]} onPress={() => setSource(item)}><Text style={[s.choiceText, source === item && s.selectedText]}>{item}</Text></Press>)}</View>
    {source === 'For you' ? <SuggestedList hikes={hikes} saves={saves} onLog={onLog} /> : source === 'Want to hike' && saves ? <WantedList saves={saves} hikes={hikes} onLog={onLog} /> : <>
    <View style={s.calibration}><Text style={s.label}>{hikes.length < CALIBRATION_COUNT ? `Your scores unlock at 7 hikes · ${hikes.length}/7` : 'Your personal scores are unlocked'}</Text><Text style={s.help}>{hikes.length < CALIBRATION_COUNT ? 'Log and compare seven different hikes to reveal your scores. Your list stays available while we learn your preferences.' : 'Scores reflect your comparisons and update as you rank more hikes.'}</Text></View>
    <Text style={s.label}>Location</Text><TextInput accessibilityLabel="Filter by location" placeholder="Any location" placeholderTextColor={colors.muted} value={filters.location} onChangeText={location => setFilters(current => ({ ...current, location }))} style={s.input} />
    <Text style={s.label}>Difficulty</Text>{choices('difficulty', [{ label: 'Any', value: 0 }, ...difficultyLabels.map((label, i) => ({ label, value: i + 1 }))])}
    <Text style={s.label}>Duration</Text>{choices('duration', [{ label: 'Any', value: 0 }, { label: '≤ 1 hour', value: 60 }, { label: '≤ 2 hours', value: 120 }, { label: '≤ 4 hours', value: 240 }])}
    <Text style={s.label}>Length</Text>{choices('length', [{ label: 'Any', value: 0 }, { label: '≤ 3 miles', value: 3 }, { label: '≤ 6 miles', value: 6 }, { label: '≤ 10 miles', value: 10 }])}
    <Press accessibilityRole="button" style={s.reset} onPress={() => setFilters(empty)}><Text style={s.choiceText}>Reset filters</Text></Press>
    <Text style={s.help}>{matches.length} {matches.length === 1 ? 'hike' : 'hikes'} · Filters apply automatically. Missing details are excluded when that filter is active.</Text>
    {matches.map(hike => { const score = personalScore(hike.id, hikes); const visits = source === 'Ranked' ? visitsOf(hike) : []; const visited = hikedText(visits); return <View key={hike.id} style={s.row}><Press accessibilityRole="button" onPress={() => onOpen(hike)} style={{ flex: 1 }}><View style={{ flex: 1 }}><Text style={s.name}>{hike.name}</Text><Text style={s.help}>{hike.location || 'Location not added'} · {difficultyLabels[hike.difficulty - 1]}</Text><Text style={s.help}>{hike.durationMinutes !== undefined ? formatDuration(hike.durationMinutes) : 'Duration not added'} · {hike.lengthMiles !== undefined ? `${hike.lengthMiles} mi` : 'Length not added'}</Text>{!!visited && <Text style={s.help}>{visited}</Text>}</View></Press><RatingButton hike={hike} visits={visits.length} onPress={onRating}>{source === 'Ranked' && score !== undefined ? <ScorePill score={score} sentiment={hike.sentiment} /> : <Text style={s.score}>{source === 'Ranked' ? 'Locked' : 'Saved'}</Text>}</RatingButton></View>; })}
    {!matches.length && <Text style={s.empty}>No hikes match yet. Add a hike, save one from the feed, or loosen your filters.</Text>}
    {!demo && <Text style={s.help}>Your lists and rankings are saved automatically.</Text>}
    </>}
  </ScrollView>;
}
const s = StyleSheet.create({
  body: { padding: 24, gap: 10 }, title: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: -0.4, color: colors.ink }, help: { fontSize: 14, lineHeight: 21, color: colors.muted }, label: { fontSize: 16, fontWeight: '600', color: colors.ink, marginTop: 12 }, choices: { flexDirection: 'row', gap: 8, paddingVertical: 11 }, lists: { flexWrap: 'wrap' }, choice: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 15, backgroundColor: colors.soft, borderRadius: 18 }, selected: { backgroundColor: colors.green }, choiceText: { fontSize: 14, color: colors.green, fontWeight: '600' }, selectedText: { color: colors.white }, input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, borderRadius: 10, fontSize: 16, color: colors.ink, backgroundColor: colors.white }, calibration: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, gap: 8 }, reset: { minHeight: 48, justifyContent: 'center' }, row: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, name: { fontSize: 17, fontWeight: '600', color: colors.ink }, score: { color: colors.green, fontWeight: '700', fontSize: 17, fontVariant: ['tabular-nums'] }, empty: { color: colors.muted, fontSize: 16, lineHeight: 24, paddingVertical: 28 },
});
