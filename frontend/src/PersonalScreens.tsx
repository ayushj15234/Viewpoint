import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Profile } from './account';
import { ProfilePhoto } from './ProfilePhoto';
import { colors, page, Press, RatingButton, ScorePill } from './HikeScreens';
import { difficultyLabels, Hike } from './hikes';
import { CALIBRATION_COUNT, personalScores } from './ranking';

// One place in a ranking, yours or a friend's.
export function RankedRow({ hike, rank, visits, score, onOpen, onRating }: { hike: Hike; rank: number; visits: number; score?: number; onOpen: (hike: Hike) => void; onRating: (hike: Hike) => void }) {
  return <View style={s.row}><Press accessibilityRole="button" accessibilityLabel={`Rank ${rank}: ${hike.name}`} onPress={() => onOpen(hike)} style={s.rowMain}><Text style={s.position}>{rank}</Text><View style={s.grow}><Text style={s.name}>{hike.name}</Text><Text style={s.help}>{hike.location || 'Location not added'} · {difficultyLabels[hike.difficulty - 1]}</Text><Text style={s.help}>{hike.sentiment}{visits > 1 && ` · Hiked ${visits} times`}</Text></View></Press><RatingButton hike={hike} visits={visits} onPress={onRating}>{score === undefined ? <Feather name="lock" size={18} color={colors.muted} /> : <ScorePill score={score} sentiment={hike.sentiment} />}</RatingButton></View>;
}

export function RankingsScreen({ hikes, visitsOf, onRating, onOpen, onAdd, onSuggested }: { hikes: Hike[]; visitsOf: (hike: Hike) => Hike[]; onRating: (hike: Hike) => void; onOpen: (hike: Hike) => void; onAdd: () => void; onSuggested: () => void }) {
  const unlocked = hikes.length >= CALIBRATION_COUNT;
  const scores = personalScores(hikes);
  return <ScrollView contentContainerStyle={[page, s.body]}>
    <Text accessibilityRole="header" style={s.title}>Your rankings</Text>
    <Text style={s.help}>The trails you love, in your own order.</Text>
    <View style={s.notice}><Feather name={unlocked ? 'check-circle' : 'lock'} size={22} color={colors.green} /><View style={s.grow}><Text style={s.name}>{unlocked ? 'Your scores are unlocked' : `${hikes.length}/7 hikes ranked`}</Text><Text style={s.help}>{unlocked ? 'Your comparisons shape these scores. They update with each new hike.' : 'Rank seven different hikes to reveal your personal scores. Keep comparing as you go.'}</Text></View></View>
    {hikes.some(hike => hike.sentiment === 'Loved it') && <Press accessibilityRole="button" onPress={onSuggested} style={s.row}><Feather name="compass" size={22} color={colors.green} /><View style={s.grow}><Text style={s.name}>Hikes you might like</Text><Text style={s.help}>Picked from the ones you loved</Text></View><Feather name="chevron-right" size={20} color={colors.muted} /></Press>}
    {hikes.map((hike, index) => <RankedRow key={hike.id} hike={hike} rank={index + 1} visits={visitsOf(hike).length} score={scores.get(hike.id)} onOpen={onOpen} onRating={onRating} />)}
    {!hikes.length && <View style={s.empty}><Feather name="bar-chart-2" size={36} color={colors.green} /><Text style={s.emptyTitle}>Your favorite view goes first.</Text><Text style={s.help}>Log a hike, then compare it with the next one. Your own trail ranking will grow from there.</Text><Press accessibilityRole="button" onPress={onAdd} style={s.primary}><Text style={s.primaryText}>Add your first hike</Text></Press></View>}
  </ScrollView>;
}

export function ProfileScreen({ demo, profile, signedIn, status, hikes, savedCount, friends, onAccount, onFriends, onLists, onRankings, onSettings }: { demo: boolean; profile?: Profile; signedIn: boolean; status: string; hikes: Hike[]; savedCount: number; friends: string; onAccount: () => void; onFriends: () => void; onLists: () => void; onRankings: () => void; onSettings: () => void }) {
  return <ScrollView contentContainerStyle={[page, s.body]}><Text accessibilityRole="header" style={s.title}>Profile</Text><View style={s.identity}><ProfilePhoto uri={profile?.photo} /><View style={s.grow}><Text style={s.emptyTitle}>{profile?.name ?? 'Your trail journal'}</Text><Text style={s.help}>{status}</Text></View></View><Text style={profile?.bio ? s.bio : s.help}>{profile?.bio || 'A home for the hikes you remember and the ones still ahead.'}</Text>
    {[{ title: signedIn ? 'Account' : 'Sign in or create an account', detail: signedIn ? 'Photo, name, bio and signing out' : 'Keep your hikes on every device', icon: 'user' as const, action: onAccount }, ...(signedIn ? [{ title: 'Friends', detail: friends, icon: 'users' as const, action: onFriends }] : []), { title: 'Your lists', detail: `${savedCount} saved for another day`, icon: 'list' as const, action: onLists }, { title: 'Your rankings', detail: `${hikes.length} hikes ranked`, icon: 'bar-chart-2' as const, action: onRankings }, { title: 'Settings', detail: 'Appearance and app information', icon: 'settings' as const, action: onSettings }].map(item => <Press key={item.title} accessibilityRole="button" onPress={item.action} style={s.row}><Feather name={item.icon} size={22} color={colors.green} /><View style={s.grow}><Text style={s.name}>{item.title}</Text><Text style={s.help}>{item.detail}</Text></View><Feather name="chevron-right" size={20} color={colors.muted} /></Press>)}
    <Text style={s.help}>{demo ? 'These are sample hikes. They aren’t added to your account if you sign in.' : signedIn ? 'Your hikes, lists and rankings are in your account.' : 'Your hikes, saved trails, and rankings stay on this device until you sign in.'}</Text>
  </ScrollView>;
}

const s = StyleSheet.create({
  bio: { fontSize: 16, lineHeight: 24, color: colors.ink },
  body: { padding: 24, paddingBottom: 40, gap: 12 }, grow: { flex: 1 }, title: { fontSize: 34, lineHeight: 41, fontWeight: '700', color: colors.ink, letterSpacing: -0.4 }, help: { fontSize: 14, lineHeight: 22, color: colors.muted, marginTop: 4 }, name: { fontSize: 17, fontWeight: '600', color: colors.ink }, notice: { flexDirection: 'row', gap: 12, paddingVertical: 22, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 20, minHeight: 64, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 }, position: { width: 24, color: colors.muted, fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'] }, empty: { alignItems: 'center', paddingVertical: 40, gap: 14 }, emptyTitle: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2, color: colors.ink }, primary: { minHeight: 48, backgroundColor: colors.green, borderRadius: 12, paddingHorizontal: 20, justifyContent: 'center', marginTop: 10 }, primaryText: { color: colors.white, fontSize: 16, fontWeight: '600' }, identity: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 16, marginBottom: 8 },
});
