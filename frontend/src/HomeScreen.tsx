import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { colors, FriendsFeed, page, Press, TrailPhoto } from './HikeScreens';
import { friendReviews, FriendReview } from './hikes';

export type FeedFilter = 'All hikes' | 'Easy days' | 'Big climbs' | 'Next up';
export const fitsFilter = (filter: FeedFilter, { difficulty }: { difficulty: number }) => filter === 'Easy days' ? difficulty <= 2 : filter === 'Big climbs' ? difficulty >= 4 : true;

// The search field and filter chips on top of the feed.
export function FeedTools({ query, onQuery, filters, filter, onFilter }: { query: string; onQuery: (query: string) => void; filters: FeedFilter[]; filter: FeedFilter; onFilter: (filter: FeedFilter) => void }) {
  return <>
    <View style={s.search}><Feather name="search" size={19} color={colors.muted} /><TextInput accessibilityLabel="Search hikes, places, or friends" placeholder="Search hikes, places, or friends" placeholderTextColor={colors.muted} value={query} onChangeText={onQuery} style={s.searchInput} returnKeyType="search" />{query.length > 0 && <Press accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => onQuery('')} style={s.clear}><Feather name="x" size={18} color={colors.green} /></Press>}</View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
      {filters.map(item => <Press key={item} accessibilityRole="button" accessibilityState={{ selected: item === filter }} onPress={() => onFilter(item)} hitSlop={{ top: 6, bottom: 6 }} style={[s.chip, item === filter && s.activeChip]}><Text style={[s.chipText, item === filter && s.activeText]}>{item}</Text></Press>)}
    </ScrollView>
  </>;
}

export function NextUp({ count, onPress }: { count: number; onPress: () => void }) {
  return <Press accessibilityRole="button" onPress={onPress} style={s.nextUp}><View style={s.nextIcon}><Feather name="bookmark" size={23} color={colors.green} /></View><View style={s.grow}><Text style={s.nextTitle}>A little list of what’s next.</Text><Text style={s.help}>{count ? `${count} ${count === 1 ? 'hike' : 'hikes'} saved for another day` : 'Save a friend’s hike. Make it your next one.'}</Text></View><Feather name="chevron-right" size={20} color={colors.green} /></Press>;
}

export function HomeScreen({ intro, saved, onSave, onOpen }: { intro: React.ReactNode; saved: string[]; onSave: (id: string) => void; onOpen: (hike: FriendReview) => void }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FeedFilter>('All hikes');
  const reviews = friendReviews.filter(hike =>
    `${hike.name} ${hike.location} ${hike.author}`.toLowerCase().includes(query.trim().toLowerCase()) &&
    fitsFilter(filter, hike) && (filter !== 'Next up' || saved.includes(hike.id)));
  const header = <>
    {intro}
    <FeedTools query={query} onQuery={setQuery} filters={['All hikes', 'Easy days', 'Big climbs', 'Next up']} filter={filter} onFilter={setFilter} />
    {!query && filter === 'All hikes' && <>
      <NextUp count={saved.length} onPress={() => setFilter('Next up')} />
      <View style={s.heading}><Text accessibilityRole="header" style={s.section}>Find your kind of trail</Text></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.collections}>
        {[{ title: 'Take the scenic route', subtitle: 'Easy days · Sample collection', photo: friendReviews[2].photo!, filter: 'Easy days' as FeedFilter }, { title: 'Earn the view', subtitle: 'Big climbs · Sample collection', photo: friendReviews[1].photo!, filter: 'Big climbs' as FeedFilter }].map(item => <Press accessibilityRole="button" accessibilityLabel={`Browse ${item.title}`} key={item.title} onPress={() => setFilter(item.filter)} style={s.collection}><TrailPhoto uri={item.photo} /><Text style={s.collectionTitle}>{item.title}</Text><Text style={s.help}>{item.subtitle}</Text></Press>)}
      </ScrollView>
    </>}
    <View style={s.heading}><Text accessibilityRole="header" style={s.section}>{query ? 'Search results' : filter === 'Next up' ? 'Your next adventures' : filter === 'All hikes' ? 'From your people' : filter}</Text>{filter !== 'All hikes' && <Press accessibilityRole="button" onPress={() => { setFilter('All hikes'); setQuery(''); }} style={s.clear}><Text style={s.reset}>Reset</Text></Press>}</View>
  </>;
  return <FriendsFeed header={header} reviews={reviews} saved={saved} onSave={onSave} onOpen={onOpen} />;
}

export function SettingsScreen({ demo, signedIn, onBack }: { demo: boolean; signedIn: boolean; onBack: () => void }) {
  return <View style={s.grow}><View style={s.settingsBar}><View style={[page, s.settingsHeader]}><Press accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={s.clear}><Feather name="arrow-left" size={23} color={colors.green} /></Press><Text style={s.section}>Settings</Text></View></View><ScrollView contentContainerStyle={[page, s.settingsBody]}>
    <Text style={s.settingsTitle}>Make yourself at home.</Text><Text style={s.settingsIntro}>Your Viewpoint preferences and app information.</Text>
    <Text style={s.groupTitle}>Appearance</Text><View style={s.settingRow}><Text style={s.rowTitle}>Theme</Text><Text style={s.help}>Light · Evergreen & cream</Text></View>
    <Text style={s.groupTitle}>Your data</Text><View style={s.settingRow}><Text style={s.rowTitle}>{demo ? 'Nothing is saved in the demo' : signedIn ? 'Saved to your account' : 'Saved on this device'}</Text><Text style={s.description}>{demo ? 'What you add or change disappears when you leave the demo or reload the page. Hikes saved on this device before the demo stay as they were.' : signedIn ? 'Your hikes and their photos are kept in Viewpoint’s database, which Supabase hosts, along with your email and profile. Photos are made smaller and lose hidden details such as where they were taken. Only followers you approve can see your hikes, notes and photos. Anyone signed in can see your name, photo and bio. Your Next up list is in your account too, and only you can see it.' : Platform.OS === 'web' ? 'Your hikes and Next up list are kept in this browser only. They won’t appear on your other devices, and clearing your browser’s site data removes them. Sign in from your profile to keep your hikes in an account.' : 'Your hikes and Next up list are kept on this phone only. Deleting the app removes them. Sign in from your profile to keep your hikes in an account.'} When you search for a hike, the words you type go to Geoapify, a map search service. When you open For you, the name, place, rating, difficulty and length of your hikes go to Viewpoint’s own server to pick suggestions, and aren’t kept there.</Text></View>
    <View style={s.settingRow}><Text style={s.rowTitle}>Following friends</Text><Text style={s.description}>{signedIn ? 'Find people under Friends in your profile. Their hikes show in your feed once they accept, and they see yours once you do.' : 'Sign in from your profile to find and follow friends.'}{signedIn ? '' : ' Until then, the feed shows fictional reviews and illustrative photos.'}</Text></View>
    <Text style={s.groupTitle}>About</Text><View style={s.settingRow}><Text style={s.rowTitle}>Viewpoint</Text><Text style={s.description}>A place for the trails you love, and the ones still ahead.</Text><Text style={s.help}>Version 1.0 · Frontend preview</Text></View>
  </ScrollView></View>;
}

const s = StyleSheet.create({
  grow: { flex: 1 }, search: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.fill, borderRadius: 10, paddingLeft: 12, minHeight: 48, gap: 9 }, searchInput: { flex: 1, minWidth: 0, fontSize: 15, color: colors.ink, paddingVertical: 13 }, clear: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  filters: { gap: 8, paddingVertical: 18 }, chip: { minHeight: 36, paddingHorizontal: 15, borderRadius: 18, backgroundColor: colors.soft, justifyContent: 'center' }, activeChip: { backgroundColor: colors.green }, chipText: { fontSize: 14, fontWeight: '600', color: colors.green }, activeText: { color: colors.white },
  nextUp: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 19, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, nextIcon: { width: 40, alignItems: 'center' }, nextTitle: { fontSize: 16, fontWeight: '600', color: colors.ink }, help: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 26, marginBottom: 12, minHeight: 30 }, section: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2, color: colors.ink, flexShrink: 1 }, collections: { gap: 16, paddingBottom: 3 }, collection: { width: 220 }, collectionTitle: { fontSize: 17, fontWeight: '600', color: colors.ink, marginTop: 12 }, reset: { color: colors.green, fontSize: 14, fontWeight: '600' },
  settingsBar: { borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth }, settingsHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 }, settingsBody: { padding: 24 }, settingsTitle: { fontSize: 34, lineHeight: 41, color: colors.ink, fontWeight: '700', letterSpacing: -0.4 }, settingsIntro: { fontSize: 16, lineHeight: 24, color: colors.muted, marginTop: 10 }, groupTitle: { color: colors.green, fontSize: 15, fontWeight: '600', marginTop: 30, marginBottom: 8 }, settingRow: { paddingVertical: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, rowTitle: { fontSize: 17, color: colors.ink, fontWeight: '500' }, description: { fontSize: 15, lineHeight: 23, color: colors.muted, marginTop: 6 },
});
