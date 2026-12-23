import { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { BackHandler, StyleSheet, Text, View } from 'react-native';

import { friendReviews, Hike, FriendReview } from './src/hikes';
import { NewHike, useJournal } from './src/journal';
import { LogHikeSheet } from './src/LogHikeSheet';
import { Trail } from './src/hikeSearch';
import { YourLists } from './src/YourLists';
import { personalScore } from './src/ranking';
import { colors, HikeDetails } from './src/HikeScreens';
import { HomeScreen, SettingsScreen } from './src/HomeScreen';
import { RankingsScreen, ProfileScreen } from './src/PersonalScreens';
import { BottomNav, Header, SideNav, Tab, useWide } from './src/Navigation';

export default function App() {
  const { hikes, saved, problem, addHike, updateHike, toggleSaved } = useJournal();
  const [tab, setTab] = useState<Tab>('Friends');
  const [settings, setSettings] = useState(false);
  const [selected, setSelectedHike] = useState<Hike | FriendReview | null>(null);
  // Read from the list, so an open hike shows its latest edits.
  const selectedHike = selected && (hikes.find(hike => hike.id === selected.id) ?? selected);
  const [log, setLog] = useState<{ id: number; open: boolean; trail?: Trail; editing?: Hike }>({ id: 0, open: false });
  const savedAt = useRef(0);
  const wide = useWide();
  useEffect(() => {
    if (!selectedHike && !settings) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { setSelectedHike(null); setSettings(false); return true; });
    return () => subscription.remove();
  }, [selectedHike, settings]);
  const openLog = (trail?: Trail, editing?: Hike) => setLog(current => ({ id: current.id + 1, open: true, trail, editing }));
  function saveHike(hike: NewHike, rank?: number) {
    savedAt.current = Date.now();
    setLog(current => ({ ...current, open: false }));
    if (log.editing) { updateHike({ ...log.editing, ...hike }, rank); return; }
    addHike(hike, rank ?? hikes.length);
    setSelectedHike(null); setTab('My hikes');
  }
  // The left menu stays visible over a hike or Settings, so picking a tab has to close them.
  function openTab(next: Tab) {
    setSettings(false); setSelectedHike(null); setTab(next);
  }
  function openSettings() {
    // Save sits above the menu button, so ignore the second click of a double-click on Save.
    if (Date.now() - savedAt.current > 500) setSettings(true);
  }
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.safe}>
        <StatusBar style="dark" />
        {problem && <Text accessibilityRole="alert" style={s.problem}>{problem === 'unsaved' ? 'Your changes can’t be saved right now and will be lost when you leave. Check that site data is allowed and there is free space.' : 'Some saved hikes couldn’t be read, so they aren’t shown. The original data is still on this device.'}</Text>}
        <View style={s.row}>
          {wide && <SideNav tab={tab} onTab={openTab} onLog={() => openLog()} onSettings={openSettings} inSettings={settings} />}
          <View style={s.flex}>
            {settings ? <SettingsScreen onBack={() => setSettings(false)} /> : selectedHike ? <HikeDetails hike={selectedHike} onBack={() => setSelectedHike(null)} onLog={(name, location) => openLog({ name, location })} onEdit={hike => openLog(hike, hike)} personalScore={personalScore(selectedHike.id, hikes)} rankedCount={hikes.length} backLabel={tab === 'Rankings' ? 'Your rankings' : tab === 'Friends' ? 'Feed' : 'Your lists'} /> : null}
            {/* Hidden instead of removed, so the scroll position and filters are still there after going back. */}
            <View style={[s.flex, (settings || selectedHike) && s.hidden]}>
              {!wide && <Header onSettings={openSettings} />}
              <View style={[s.flex, wide && s.wideScreen]}>
                {tab === 'Friends' ? <HomeScreen saved={saved} onSave={toggleSaved} onOpen={setSelectedHike} /> : tab === 'Rankings' ? <RankingsScreen hikes={hikes} onOpen={setSelectedHike} onAdd={() => openLog()} /> : tab === 'Profile' ? <ProfileScreen hikes={hikes} savedCount={saved.length} onLists={() => setTab('My hikes')} onRankings={() => setTab('Rankings')} onSettings={openSettings} /> : <YourLists hikes={hikes} saved={friendReviews.filter(hike => saved.includes(hike.id))} onOpen={setSelectedHike} />}
              </View>
              {!wide && <BottomNav tab={tab} onTab={openTab} onLog={() => openLog()} />}
            </View>
          </View>
        </View>
        <LogHikeSheet key={log.id} visible={log.open} initialTrail={log.trail} editing={log.editing} hikes={hikes} onSave={saveHike} onClose={() => setLog(current => ({ ...current, open: false }))} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream },
  flex: { flex: 1 },
  problem: { paddingHorizontal: 24, paddingVertical: 12, fontSize: 15, lineHeight: 21, color: colors.error, backgroundColor: colors.white },
  row: { flex: 1, flexDirection: 'row' },
  hidden: { display: 'none' },
  wideScreen: { paddingTop: 16 },
});
