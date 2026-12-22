import { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import Feather from '@expo/vector-icons/Feather';
import FontAwesome5 from '@expo/vector-icons/FontAwesome5';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { BackHandler, StyleSheet, Text, View } from 'react-native';

import { friendReviews, Hike, FriendReview } from './src/hikes';
import { NewHike, useJournal } from './src/journal';
import { LogHikeSheet } from './src/LogHikeSheet';
import { YourLists } from './src/YourLists';
import { personalScore } from './src/ranking';
import { colors, HikeDetails, Press } from './src/HikeScreens';
import { HomeScreen, SettingsScreen } from './src/HomeScreen';
import { RankingsScreen, ProfileScreen } from './src/PersonalScreens';
type Tab = 'My hikes' | 'Friends' | 'Rankings' | 'Profile';
const green = colors.green;

export default function App() {
  const { hikes, saved, addHike, toggleSaved } = useJournal();
  const [tab, setTab] = useState<Tab>('Friends');
  const [settings, setSettings] = useState(false);
  const [selectedHike, setSelectedHike] = useState<Hike | FriendReview | null>(null);
  const [log, setLog] = useState({ id: 0, open: false, name: '' });
  const savedAt = useRef(0);
  useEffect(() => {
    if (!selectedHike && !settings) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { setSelectedHike(null); setSettings(false); return true; });
    return () => subscription.remove();
  }, [selectedHike, settings]);
  const openLog = (name = '') => setLog(current => ({ id: current.id + 1, open: true, name }));
  function saveHike(hike: NewHike, rank: number) {
    addHike(hike, rank);
    savedAt.current = Date.now();
    setLog(current => ({ ...current, open: false })); setSelectedHike(null); setTab('My hikes');
  }
  function openSettings() {
    // Save sits above the menu button, so ignore the second click of a double-click on Save.
    if (Date.now() - savedAt.current > 500) setSettings(true);
  }
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.safe}>
        <StatusBar style="dark" />
        {settings ? <SettingsScreen onBack={() => setSettings(false)} /> : selectedHike ? <HikeDetails hike={selectedHike} onBack={() => setSelectedHike(null)} onLog={openLog} personalScore={personalScore(selectedHike.id, hikes)} rankedCount={hikes.length} backLabel={tab === 'Rankings' ? 'Your rankings' : tab === 'Friends' ? 'Feed' : 'Your lists'} /> : null}
        {/* Hidden instead of removed, so the scroll position and filters are still there after going back. */}
        <View style={[s.flex, (settings || selectedHike) && s.hidden]}>
        <View style={s.header}>
          <View style={s.brand}><FontAwesome5 name="mountain" size={22} color={green} /><Text style={s.wordmark}>viewpoint</Text></View>
          <Press accessibilityRole="button" accessibilityLabel="Open settings" onPress={openSettings} style={s.menu}><Feather name="menu" size={25} color={green} /></Press>
        </View>
        {tab === 'Friends' ? <HomeScreen saved={saved} onSave={toggleSaved} onOpen={setSelectedHike} /> : tab === 'Rankings' ? <RankingsScreen hikes={hikes} onOpen={setSelectedHike} onAdd={() => openLog()} /> : tab === 'Profile' ? <ProfileScreen hikes={hikes} savedCount={saved.length} onLists={() => setTab('My hikes')} onRankings={() => setTab('Rankings')} onSettings={openSettings} /> : <YourLists hikes={hikes} saved={friendReviews.filter(hike => saved.includes(hike.id))} onOpen={setSelectedHike} />}

        <View style={s.bottomNav}>
          {([{ tab: 'Friends', label: 'Feed', icon: 'home' }, { tab: 'My hikes', label: 'Your lists', icon: 'list' }, { tab: 'add', label: 'Log a hike', icon: 'plus' }, { tab: 'Rankings', label: 'Rankings', icon: 'bar-chart-2' }, { tab: 'Profile', label: 'Profile', icon: 'user' }] as const).map(item => item.tab === 'add' ? <Press key="add" accessibilityRole="button" accessibilityLabel="Log a hike" onPress={() => openLog()} style={s.navItem}><View style={s.logIcon}><Feather name="plus" size={24} color={colors.white} /></View></Press> : <Press key={item.tab} accessibilityRole="tab" accessibilityLabel={item.tab === 'Rankings' ? 'Your rankings' : item.label} accessibilityState={{ selected: tab === item.tab }} onPress={() => setTab(item.tab)} style={s.navItem}><Feather name={item.icon} size={23} color={tab === item.tab ? green : colors.muted} /><Text style={[s.navLabel, tab === item.tab && s.navSelected]}>{item.label}</Text></Press>)}
        </View>
        </View>
        <LogHikeSheet key={log.id} visible={log.open} initialName={log.name} hikes={hikes} onSave={saveHike} onClose={() => setLog(current => ({ ...current, open: false }))} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  menu: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  bottomNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 4, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, backgroundColor: colors.white },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 52, minWidth: 48, gap: 5 },
  logIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: green, alignItems: 'center', justifyContent: 'center' },
  navLabel: { color: colors.muted, fontSize: 11, textAlign: 'center' },
  navSelected: { color: green, fontWeight: '600' },
  safe: { flex: 1, backgroundColor: colors.cream },
  flex: { flex: 1 },
  hidden: { display: 'none' },
  header: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  wordmark: { fontSize: 23, fontWeight: '600', letterSpacing: -0.5, color: colors.green },
});
