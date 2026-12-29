import { useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { BackHandler, StyleSheet, Text, View } from 'react-native';

import { friendReviews, Hike, FriendReview } from './src/hikes';
import { returnedFromSignIn, useAccount } from './src/account';
import { AccountScreen } from './src/AccountScreen';
import { NewHike, rankedTrails, sameTrail, visitScore, visitsTo } from './src/journal';
import { useJournal } from './src/useJournal';
import { DemoBar, TryDemo, useDemo } from './src/useDemo';
import { useFollows } from './src/useFollows';
import { useFeed } from './src/useFeed';
import { useWanted } from './src/useWanted';
import { FriendFeed, FriendHike } from './src/FriendFeed';
import { PeopleScreen } from './src/PeopleScreen';
import { LogHikeSheet } from './src/LogHikeSheet';
import { Trail } from './src/hikeSearch';
import { ProfilePhoto } from './src/ProfilePhoto';
import { YourLists } from './src/YourLists';
import { personalScore } from './src/ranking';
import { colors, HikeDetails, Press, RatingHistory } from './src/HikeScreens';
import { HomeScreen, SettingsScreen } from './src/HomeScreen';
import { RankingsScreen, ProfileScreen } from './src/PersonalScreens';
import { BottomNav, Header, SideNav, Tab, useWide } from './src/Navigation';

export default function App() {
  const { user, profile, problem: accountProblem, loadProfile, saveDetails, savePhoto } = useAccount();
  const own = useJournal(user?.id);
  const { unsent, unreachable, retry } = own;
  const demo = useDemo();
  const inDemo = Boolean(demo.journal) && !user;
  const { hikes, saved, addHike, updateHike, toggleSaved } = inDemo ? demo.journal! : own;
  const problem = inDemo ? undefined : own.problem;
  const people = useFollows(user?.id);
  const feed = useFeed(user?.id, people.follows?.following);
  const saves = useWanted(user?.id);
  // Every screen ranks trails. `hikes` also holds the earlier visits to them.
  const trails = useMemo(() => rankedTrails(hikes), [hikes]);
  const visitsOf = (hike: Hike) => visitsTo(hikes, hike);
  const scoreOf = (visit: Hike) => visitScore(hikes, visit);
  const [ratingsOf, setRatingsOf] = useState<Hike | null>(null);
  const status = inDemo ? 'Demo · Nothing is saved' : !user ? 'Saved on this device · Not signed in' : unreachable ? 'Can’t reach your account right now' : unsent ? 'Saving to your account…' : 'Saved to your account';
  const [tab, setTab] = useState<Tab>('Friends');
  const [settings, setSettings] = useState(false);
  const [account, setAccount] = useState(returnedFromSignIn);
  const [friends, setFriends] = useState(false);
  const showFriends = friends && Boolean(user); // Signing out in another tab closes it.
  const [postId, setPostId] = useState<string | null>(null);
  // Read from the feed, so losing access closes it.
  const post = feed.posts?.find(item => item.hike.id === postId);
  const [listStart, setListStart] = useState<'Ranked' | 'Want to hike' | 'For you'>('Ranked');
  const [selected, setSelectedHike] = useState<Hike | FriendReview | null>(null);
  // Read from the list, so an open hike shows its latest edits.
  const logged = hikes.find(hike => hike.id === selected?.id);
  const selectedHike = logged ? trails.find(hike => sameTrail(hike, logged))! : selected;
  const [log, setLog] = useState<{ id: number; open: boolean; trail?: Trail; editing?: Hike }>({ id: 0, open: false });
  const savedAt = useRef(0);
  const wide = useWide();
  useEffect(() => {
    if (!selectedHike && !settings && !account) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { if (account) setAccount(false); else { setSelectedHike(null); setSettings(false); } return true; });
    return () => subscription.remove();
  }, [selectedHike, settings, account]);
  // Signing in, here or in another tab, ends the demo.
  useEffect(() => { if (user) demo.leave(); }, [user?.id]);
  const openLog = (trail?: Trail, editing?: Hike) => setLog(current => ({ id: current.id + 1, open: true, trail, editing }));
  function saveHike(hike: NewHike, rank?: number) {
    savedAt.current = Date.now();
    setLog(current => ({ ...current, open: false }));
    if (log.editing) { updateHike({ ...log.editing, ...hike }, rank); return; }
    addHike(hike, rank ?? trails.length);
    saves.remove(hike);
    setAccount(false); setFriends(false); setPostId(null); setSelectedHike(null); openList('Ranked');
  }
  function openList(start: typeof listStart) { setListStart(start); setTab('My hikes'); }
  // The left menu stays visible over a hike or Settings, so picking a tab has to close them.
  function openTab(next: Tab) {
    setAccount(false); setSettings(false); setFriends(false); setPostId(null); setSelectedHike(null); setListStart('Ranked'); setTab(next);
    if (next === 'Profile' || next === 'Friends') people.refresh();
    if (next === 'Friends') feed.refresh();
    if (next === 'My hikes') saves.refresh();
  }
  function startDemo() { demo.start(); openTab('Rankings'); }
  function leaveDemo() { demo.leave(); setRatingsOf(null); openTab('Friends'); }
  function openSettings() {
    // Save sits above the menu button, so ignore the second click of a double-click on Save.
    if (Date.now() - savedAt.current > 500) { setAccount(false); setFriends(false); setSettings(true); }
  }
  const followingCount = people.follows?.following.filter(follow => follow.status === 'accepted').length ?? 0;
  const friendsText = people.requests ? `${people.requests} follow ${people.requests === 1 ? 'request' : 'requests'} to answer` : followingCount ? `Following ${followingCount}` : 'Find people and see their hikes';
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.safe}>
        <StatusBar style="dark" />
        {inDemo && <DemoBar onLeave={leaveDemo} />}
        {problem && <Text accessibilityRole="alert" style={s.problem}>{problem === 'unsaved' ? 'Your changes can’t be saved right now and will be lost when you leave. Check that site data is allowed and there is free space.' : 'Some saved hikes couldn’t be read, so they aren’t shown. The original data is still on this device.'}</Text>}
        {unreachable && unsent > 0 && <View style={s.waiting}><Text accessibilityRole="alert" style={[s.flex, s.waitingText]}>{unsent === 1 ? '1 hike hasn’t' : `${unsent} hikes haven’t`} reached your account yet. It’s safe on this device.</Text><Press accessibilityRole="button" onPress={retry} style={s.retry}><Text style={s.retryText}>Try again</Text></Press></View>}
        <View style={s.row}>
          {wide && <SideNav tab={tab} onTab={openTab} onLog={() => openLog()} requests={people.requests} onSettings={openSettings} inSettings={settings && !account} />}
          <View style={s.flex}>
            {account ? <AccountScreen user={user} problem={accountProblem} onDevice={own.hikes.length} status={status} unsent={unsent} profile={profile} loadProfile={loadProfile} saveDetails={saveDetails} savePhoto={savePhoto} onBack={() => setAccount(false)} /> : showFriends ? <PeopleScreen key={user!.id} me={user!.id} people={people} onBack={() => setFriends(false)} onLog={(name, location) => openLog({ name, location })} /> : settings ? <SettingsScreen demo={inDemo} signedIn={Boolean(user)} onBack={() => setSettings(false)} /> : post ? <FriendHike key={post.hike.id} post={post} onBack={() => setPostId(null)} onLog={(name, location) => openLog({ name, location })} /> : selectedHike ? <HikeDetails key={selectedHike.id} hike={selectedHike} earlier={logged ? visitsOf(selectedHike).slice(1) : []} scoreOf={scoreOf} onRating={setRatingsOf} avatar={<ProfilePhoto uri={profile?.photo} size={48} />} author={profile?.name} rank={trails.findIndex(hike => hike.id === selectedHike.id) + 1} onBack={() => setSelectedHike(null)} onLog={(name, location) => openLog({ name, location })} onEdit={hike => openLog(hike, hike)} personalScore={personalScore(selectedHike.id, trails)} rankedCount={trails.length} backLabel={tab === 'Rankings' ? 'Your rankings' : tab === 'Friends' ? 'Feed' : 'Your lists'} /> : null}
            {/* Hidden instead of removed, so the scroll position and filters are still there after going back. */}
            <View style={[s.flex, (account || settings || showFriends || post || selectedHike) && s.hidden]}>
              {!wide && <Header onSettings={openSettings} />}
              <View style={[s.flex, wide && s.wideScreen]}>
                {tab === 'Friends' && user ? <FriendFeed key={user.id} feed={feed} people={people} saves={saves} onOpen={item => setPostId(item.hike.id)} onFriends={() => setFriends(true)} onWanted={() => openList('Want to hike')} /> : tab === 'Friends' ? <HomeScreen key={String(inDemo)} intro={!inDemo && <TryDemo onStart={startDemo} />} saved={saved} onSave={toggleSaved} onOpen={setSelectedHike} /> : tab === 'Rankings' ? <RankingsScreen hikes={trails} onRating={setRatingsOf} visitsOf={visitsOf} onOpen={setSelectedHike} onAdd={() => openLog()} onSuggested={() => openList('For you')} /> : tab === 'Profile' ? <ProfileScreen demo={inDemo} profile={profile} signedIn={Boolean(user)} status={status} friends={friendsText} onFriends={() => setFriends(true)} onAccount={() => setAccount(true)} hikes={trails} savedCount={user ? saves.wanted?.length ?? 0 : saved.length} onLists={() => openList('Ranked')} onRankings={() => setTab('Rankings')} onSettings={openSettings} /> : <YourLists key={listStart} demo={inDemo} start={listStart} saves={user && saves} onLog={openLog} hikes={trails} onRating={setRatingsOf} visitsOf={visitsOf} saved={friendReviews.filter(hike => saved.includes(hike.id))} onOpen={setSelectedHike} />}
              </View>
              {!wide && <BottomNav tab={tab} onTab={openTab} onLog={() => openLog()} requests={people.requests} />}
            </View>
          </View>
        </View>
        {ratingsOf && visitsOf(ratingsOf).length > 0 && <RatingHistory visits={visitsOf(ratingsOf)} scoreOf={scoreOf} onClose={() => setRatingsOf(null)} />}
        <LogHikeSheet key={log.id} visible={log.open} userId={user?.id} initialTrail={log.trail} editing={log.editing} hikes={trails} visitsOf={visitsOf} onSave={saveHike} onClose={() => setLog(current => ({ ...current, open: false }))} />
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
