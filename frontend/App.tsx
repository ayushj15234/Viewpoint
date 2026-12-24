import { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { BackHandler, StyleSheet, Text, View } from 'react-native';

import { friendReviews, Hike, FriendReview } from './src/hikes';
import { returnedFromSignIn, useAccount } from './src/account';
import { AccountScreen } from './src/AccountScreen';
import { NewHike } from './src/journal';
import { useJournal } from './src/useJournal';
import { LogHikeSheet } from './src/LogHikeSheet';
import { Trail } from './src/hikeSearch';
import { ProfilePhoto } from './src/ProfilePhoto';
import { YourLists } from './src/YourLists';
import { personalScore } from './src/ranking';
import { colors, HikeDetails, Press } from './src/HikeScreens';
import { HomeScreen, SettingsScreen } from './src/HomeScreen';
import { RankingsScreen, ProfileScreen } from './src/PersonalScreens';
import { BottomNav, Header, SideNav, Tab, useWide } from './src/Navigation';

export default function App() {
  const { user, profile, problem: accountProblem, loadProfile, saveDetails, savePhoto } = useAccount();
  const { hikes, saved, problem, unsent, unreachable, retry, addHike, updateHike, toggleSaved } = useJournal(user?.id);
  const status = !user ? 'Saved on this device · Not signed in' : unreachable ? 'Can’t reach your account right now' : unsent ? 'Saving to your account…' : 'Saved to your account';
  const [tab, setTab] = useState<Tab>('Friends');
  const [settings, setSettings] = useState(false);
  const [account, setAccount] = useState(returnedFromSignIn);
  const [selected, setSelectedHike] = useState<Hike | FriendReview | null>(null);
  // Read from the list, so an open hike shows its latest edits.
  const selectedHike = selected && (hikes.find(hike => hike.id === selected.id) ?? selected);
  const [log, setLog] = useState<{ id: number; open: boolean; trail?: Trail; editing?: Hike }>({ id: 0, open: false });
  const savedAt = useRef(0);
  const wide = useWide();
  useEffect(() => {
    if (!selectedHike && !settings && !account) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { if (account) setAccount(false); else { setSelectedHike(null); setSettings(false); } return true; });
    return () => subscription.remove();
  }, [selectedHike, settings, account]);
  const openLog = (trail?: Trail, editing?: Hike) => setLog(current => ({ id: current.id + 1, open: true, trail, editing }));
  function saveHike(hike: NewHike, rank?: number) {
    savedAt.current = Date.now();
    setLog(current => ({ ...current, open: false }));
    if (log.editing) { updateHike({ ...log.editing, ...hike }, rank); return; }
    addHike(hike, rank ?? hikes.length);
    setAccount(false); setSelectedHike(null); setTab('My hikes');
  }
  // The left menu stays visible over a hike or Settings, so picking a tab has to close them.
  function openTab(next: Tab) {
    setAccount(false); setSettings(false); setSelectedHike(null); setTab(next);
  }
  function openSettings() {
    // Save sits above the menu button, so ignore the second click of a double-click on Save.
    if (Date.now() - savedAt.current > 500) { setAccount(false); setSettings(true); }
  }
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.safe}>
        <StatusBar style="dark" />
        {problem && <Text accessibilityRole="alert" style={s.problem}>{problem === 'unsaved' ? 'Your changes can’t be saved right now and will be lost when you leave. Check that site data is allowed and there is free space.' : 'Some saved hikes couldn’t be read, so they aren’t shown. The original data is still on this device.'}</Text>}
        {unreachable && unsent > 0 && <View style={s.waiting}><Text accessibilityRole="alert" style={[s.flex, s.waitingText]}>{unsent === 1 ? '1 hike hasn’t' : `${unsent} hikes haven’t`} reached your account yet. It’s safe on this device.</Text><Press accessibilityRole="button" onPress={retry} style={s.retry}><Text style={s.retryText}>Try again</Text></Press></View>}
        <View style={s.row}>
          {wide && <SideNav tab={tab} onTab={openTab} onLog={() => openLog()} onSettings={openSettings} inSettings={settings && !account} />}
          <View style={s.flex}>
            {account ? <AccountScreen user={user} problem={accountProblem} onDevice={hikes.length} status={status} unsent={unsent} profile={profile} loadProfile={loadProfile} saveDetails={saveDetails} savePhoto={savePhoto} onBack={() => setAccount(false)} /> : settings ? <SettingsScreen signedIn={Boolean(user)} onBack={() => setSettings(false)} /> : selectedHike ? <HikeDetails key={selectedHike.id} hike={selectedHike} avatar={<ProfilePhoto uri={profile?.photo} size={48} />} author={profile?.name} rank={hikes.findIndex(hike => hike.id === selectedHike.id) + 1} onBack={() => setSelectedHike(null)} onLog={(name, location) => openLog({ name, location })} onEdit={hike => openLog(hike, hike)} personalScore={personalScore(selectedHike.id, hikes)} rankedCount={hikes.length} backLabel={tab === 'Rankings' ? 'Your rankings' : tab === 'Friends' ? 'Feed' : 'Your lists'} /> : null}
            {/* Hidden instead of removed, so the scroll position and filters are still there after going back. */}
            <View style={[s.flex, (account || settings || selectedHike) && s.hidden]}>
              {!wide && <Header onSettings={openSettings} />}
              <View style={[s.flex, wide && s.wideScreen]}>
                {tab === 'Friends' ? <HomeScreen saved={saved} onSave={toggleSaved} onOpen={setSelectedHike} /> : tab === 'Rankings' ? <RankingsScreen hikes={hikes} onOpen={setSelectedHike} onAdd={() => openLog()} /> : tab === 'Profile' ? <ProfileScreen profile={profile} signedIn={Boolean(user)} status={status} onAccount={() => setAccount(true)} hikes={hikes} savedCount={saved.length} onLists={() => setTab('My hikes')} onRankings={() => setTab('Rankings')} onSettings={openSettings} /> : <YourLists hikes={hikes} saved={friendReviews.filter(hike => saved.includes(hike.id))} onOpen={setSelectedHike} />}
              </View>
              {!wide && <BottomNav tab={tab} onTab={openTab} onLog={() => openLog()} />}
            </View>
          </View>
        </View>
        <LogHikeSheet key={log.id} visible={log.open} userId={user?.id} initialTrail={log.trail} editing={log.editing} hikes={hikes} onSave={saveHike} onClose={() => setLog(current => ({ ...current, open: false }))} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream },
  flex: { flex: 1 },
  problem: { paddingHorizontal: 24, paddingVertical: 12, fontSize: 15, lineHeight: 21, color: colors.error, backgroundColor: colors.white },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 24, paddingVertical: 4, backgroundColor: colors.white }, waitingText: { fontSize: 15, lineHeight: 21, color: colors.error },
  retry: { minHeight: 48, justifyContent: 'center' }, retryText: { fontSize: 15, fontWeight: '600', color: colors.green },
  row: { flex: 1, flexDirection: 'row' },
  hidden: { display: 'none' },
  wideScreen: { paddingTop: 16 },
});
