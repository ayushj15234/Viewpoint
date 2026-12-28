import { useEffect, useMemo, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { colors, HikeDetails, page, Press, RatingHistory } from './HikeScreens';
import { usePhotoLinks } from './hikePhotos';
import { Hike } from './hikes';
import { inOrder, rankedTrails, visitScore, visitsTo } from './journal';
import { RankedRow } from './PersonalScreens';
import { ProfilePhoto } from './ProfilePhoto';
import { CALIBRATION_COUNT, personalScores } from './ranking';
import { fetchHikes } from './supabase';
import { findPeople, Follow, Person, useFollows } from './useFollows';

type People = ReturnType<typeof useFollows>;
const FAILED = 'That didn’t work. Check your connection and try again.';
const firstName = (person: Person) => person.name.split(' ')[0];

function Button({ label, onPress, quiet = false, disabled = false, about }: { label: string; onPress: () => void; quiet?: boolean; disabled?: boolean; about?: string }) {
  return <Press accessibilityRole="button" accessibilityLabel={about ? `${label} ${about}` : label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[s.button, quiet && s.quiet, disabled && s.disabled]}><Text style={[s.buttonText, quiet && s.quietText]}>{label}</Text></Press>;
}

// Runs one change at a time and says when it failed.
function useAction() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function run(action: () => Promise<boolean>) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    setFailed(!await action().catch(() => false));
    setBusy(false);
  }
  return { busy, failed: failed && <Text accessibilityRole="alert" style={s.error}>{FAILED}</Text>, run };
}

function Answer({ person, people }: { person: Person; people: People }) {
  const { busy, failed, run } = useAction();
  return <View><View style={s.buttons}>
    <Button label="Accept" about={person.name} disabled={busy} onPress={() => run(() => people.accept(person.id))} />
    <Button label="Decline" about={person.name} quiet disabled={busy} onPress={() => run(() => people.removeFollower(person.id))} />
  </View>{failed}</View>;
}

// Asks once more before something that needs the other person to undo.
function Confirmed({ label, about, question, yes, action }: { label: string; about: string; question: string; yes: string; action: () => Promise<boolean> }) {
  const [asking, setAsking] = useState(false);
  const { busy, failed, run } = useAction();
  return <View>{asking
    ? <View style={s.confirm}><Text accessibilityLiveRegion="polite" style={s.help}>{question}</Text><View style={s.buttons}><Button label={yes} about={about} disabled={busy} onPress={() => run(action)} /><Button label="Keep" about={about} quiet disabled={busy} onPress={() => setAsking(false)} /></View></View>
    : <View style={s.buttons}><Button label={label} about={about} quiet onPress={() => setAsking(true)} /></View>}{failed}</View>;
}

function PersonRow({ person, photo, detail, onOpen, children }: { person: Person; photo?: string | null; detail?: string; onOpen: (person: Person) => void; children?: React.ReactNode }) {
  return <View style={s.row}>
    <Press accessibilityRole="button" accessibilityLabel={`Open ${person.name}’s profile`} onPress={() => onOpen(person)} style={s.person}>
      <ProfilePhoto uri={photo ?? undefined} size={48} label={`${person.name}’s photo`} />
      <View style={s.grow}><Text style={s.name}>{person.name}</Text>{!!(detail || person.bio) && <Text numberOfLines={2} style={s.help}>{detail || person.bio}</Text>}</View>
      <Feather name="chevron-right" size={20} color={colors.muted} />
    </Press>
    {children}
  </View>;
}

function Bar({ title, onBack }: { title: string; onBack: () => void }) {
  return <View style={s.bar}><View style={[page, s.barContent]}><Press accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={s.back}><Feather name="arrow-left" size={23} color={colors.green} /></Press><Text style={s.barTitle}>{title}</Text></View></View>;
}

export function PeopleScreen({ me, people, onBack, onLog }: { me: string; people: People; onBack: () => void; onLog: (name: string, location?: string) => void }) {
  const { follows, unreachable, refresh } = people;
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ text: string; people?: Person[] }>();
  const [tries, setTries] = useState(0);
  const [person, setPerson] = useState<Person | null>(null);
  const query = text.trim();
  const searching = query.length >= 2;

  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    if (!searching) return;
    let current = true;
    const wait = setTimeout(() => findPeople(query, me)
      .then(result => { if (current) setFound({ text: query, people: result }); })
      .catch(() => { if (current) setFound({ text: query }); }), 300);
    return () => { current = false; clearTimeout(wait); };
  }, [query, tries]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { if (person) setPerson(null); else onBack(); return true; });
    return () => subscription.remove();
  }, [person]);

  const pending = follows?.followers.filter(follow => follow.status === 'pending') ?? [];
  const followers = follows?.followers.filter(follow => follow.status === 'accepted') ?? [];
  const following = follows?.following ?? [];
  const results = searching && found?.text === query ? found : undefined;
  const photo = usePhotoLinks([...(results?.people ?? []), ...[...pending, ...followers, ...following].map(follow => follow.person)].flatMap(item => item.photoPath ?? []), 'avatars');
  const photoOf = (item: Person) => item.photoPath ? photo(item.photoPath) : undefined;
  const statusOf = (id: string) => following.find(follow => follow.person.id === id)?.status;
  function open(next: Person) { refresh(); setPerson(next); }

  const section = (title: string, list: Follow[], none: string, row: (follow: Follow) => React.ReactNode) => <View style={s.section}>
    <Text accessibilityRole="header" style={s.sectionTitle}>{title}{list.length > 0 && ` · ${list.length}`}</Text>
    {list.length ? list.map(row) : <Text style={s.help}>{none}</Text>}
  </View>;

  return <View style={s.grow}>
    {person && <PersonScreen key={person.id} person={person} photo={photoOf(person)} people={people} onBack={() => setPerson(null)} onLog={onLog} />}
    {/* Hidden instead of removed, so the search and scroll position are still there after going back. */}
    <View style={[s.grow, person && s.hidden]}>
      <Bar title="Friends" onBack={onBack} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[page, s.body]}>
        <View style={s.search}><Feather name="search" size={19} color={colors.muted} /><TextInput accessibilityLabel="Find people by name" placeholder="Find people by name" placeholderTextColor={colors.muted} value={text} onChangeText={setText} maxLength={50} autoCorrect={false} returnKeyType="search" style={s.searchInput} />{text.length > 0 && <Press accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setText('')} style={s.back}><Feather name="x" size={18} color={colors.green} /></Press>}</View>
        {searching ? <View style={s.section}>
          <Text accessibilityRole="header" style={s.sectionTitle}>People</Text>
          {!results ? <Text style={s.help}>Searching…</Text>
            : !results.people ? <><Text accessibilityRole="alert" style={s.error}>Couldn’t search right now. Check your connection and try again.</Text><View style={s.buttons}><Button label="Try again" quiet onPress={() => { setFound(undefined); setTries(tries + 1); }} /></View></>
            : results.people.length === 0 ? <Text style={s.help}>Nobody called “{query}” yet. Check the spelling, or ask your friend which name they use here.</Text>
            : <>{results.people.map(item => { const status = statusOf(item.id); return <PersonRow key={item.id} person={item} photo={photoOf(item)} detail={status === 'accepted' ? 'Following' : status ? 'Requested' : undefined} onOpen={open} />; })}
              {results.people.length === 20 && <Text style={s.help}>Showing the first 20. Type more of the name to narrow it down.</Text>}</>}
        </View> : <>
          {!follows && <Text style={s.help}>{unreachable ? 'Your friends show here once Viewpoint reaches your account.' : 'Loading…'}</Text>}
          {unreachable && <View style={s.buttons}><Button label="Try again" quiet onPress={refresh} /></View>}
          {follows && <>
            {pending.length > 0 && section('Follow requests', pending, '', ({ person: item }) => <PersonRow key={item.id} person={item} photo={photoOf(item)} detail="Wants to see your hikes" onOpen={open}><Answer person={item} people={people} /></PersonRow>)}
            {section('Following', following, 'Nobody yet. Find a friend by name to ask if you can see their hikes.', ({ person: item, status }) => <PersonRow key={item.id} person={item} photo={photoOf(item)} detail={status === 'pending' ? 'Requested' : undefined} onOpen={open} />)}
            {section('Followers', followers, 'Nobody yet. People you accept can see all your hikes, notes and photos.', ({ person: item }) => <PersonRow key={item.id} person={item} photo={photoOf(item)} onOpen={open}><Confirmed label="Remove" about={item.name} question={`${firstName(item)} will stop seeing your hikes and would have to ask again.`} yes="Remove" action={() => people.removeFollower(item.id)} /></PersonRow>)}
          </>}
        </>}
      </ScrollView>
    </View>
  </View>;
}

function PersonScreen({ person, photo, people, onBack, onLog }: { person: Person; photo?: string | null; people: People; onBack: () => void; onLog: (name: string, location?: string) => void }) {
  const { follows } = people;
  const mine = follows?.following.find(follow => follow.person.id === person.id)?.status;
  const theirs = follows?.followers.find(follow => follow.person.id === person.id)?.status;
  const { busy, failed, run } = useAction();
  const [hikes, setHikes] = useState<Hike[] | 'failed'>();
  const [tries, setTries] = useState(0);
  const [selected, setSelected] = useState<Hike | null>(null);
  const [ratingsOf, setRatingsOf] = useState<Hike | null>(null);
  const accepted = mine === 'accepted';

  useEffect(() => {
    // Losing access takes their hikes off the screen too.
    setHikes(undefined);
    setSelected(null);
    setRatingsOf(null);
    if (!accepted) return;
    let current = true;
    fetchHikes(person.id).then(list => { if (current) setHikes(inOrder(list)); }).catch(() => { if (current) setHikes('failed'); });
    return () => { current = false; };
  }, [accepted, tries]);
  useEffect(() => {
    if (!selected) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { setSelected(null); return true; });
    return () => subscription.remove();
  }, [selected]);

  const all = Array.isArray(hikes) ? hikes : [];
  const trails = useMemo(() => rankedTrails(all), [hikes]);
  const scores = personalScores(trails);
  const scoreOf = (visit: Hike) => visitScore(all, visit);
  const name = firstName(person);
  const avatar = (size: number) => <ProfilePhoto uri={photo ?? undefined} size={size} label={`${person.name}’s photo`} />;

  return <View style={s.grow}>
    {selected && <HikeDetails hike={selected} owner={name} earlier={visitsTo(all, selected).slice(1)} scoreOf={scoreOf} onRating={setRatingsOf} avatar={avatar(48)} author={person.name} rank={trails.indexOf(selected) + 1} rankedCount={trails.length} personalScore={scores.get(selected.id)} onBack={() => setSelected(null)} onLog={onLog} backLabel={`${name}’s hikes`} />}
    <View style={[s.grow, selected && s.hidden]}>
      <Bar title="Profile" onBack={onBack} />
      <ScrollView contentContainerStyle={[page, s.body]}>
        <View style={s.identity}>{avatar(88)}<View style={s.grow}><Text accessibilityRole="header" style={s.title}>{person.name}</Text>{theirs === 'accepted' && <Text style={s.help}>Follows you</Text>}</View></View>
        {!!person.bio && <Text style={s.bio}>{person.bio}</Text>}
        {theirs === 'pending' && <View style={s.confirm}><Text style={s.name}>{name} wants to follow you</Text><Text style={s.help}>If you accept, they can see all your hikes, notes and photos.</Text><Answer person={person} people={people} /></View>}
        {!follows ? <Text style={s.help}>{people.unreachable ? FAILED : 'Loading…'}</Text>
          : !mine ? <View style={s.buttons}><Button label={theirs === 'accepted' ? 'Follow back' : 'Follow'} disabled={busy} onPress={() => run(() => people.ask(person.id))} /></View>
          : mine === 'pending' ? <View style={s.buttons}><Button label="Cancel request" quiet disabled={busy} onPress={() => run(() => people.unfollow(person.id))} /></View>
          : <Confirmed label="Unfollow" about={person.name} question={`You’ll stop seeing ${name}’s hikes and would have to ask again.`} yes="Unfollow" action={() => people.unfollow(person.id)} />}
        {failed}
        {follows && !accepted && <View style={s.locked}><Feather name="lock" size={28} color={colors.green} /><Text style={s.sectionTitle}>{mine ? 'Request sent' : `${name}’s hikes are private`}</Text><Text style={[s.help, s.center]}>{mine ? `You’ll see ${name}’s hikes once they accept.` : `Ask to follow ${name}. You’ll see their hikes once they accept.`}</Text></View>}
        {accepted && <View style={s.section}>
          <Text accessibilityRole="header" style={s.sectionTitle}>{name}’s rankings{trails.length > 0 && ` · ${trails.length}`}</Text>
          {!hikes ? <Text style={s.help}>Loading hikes…</Text>
            : hikes === 'failed' ? <><Text accessibilityRole="alert" style={s.error}>Couldn’t load {name}’s hikes. Check your connection and try again.</Text><View style={s.buttons}><Button label="Try again" quiet onPress={() => setTries(tries + 1)} /></View></>
            : trails.length === 0 ? <Text style={s.help}>{name} hasn’t logged a hike yet.</Text>
            : <>{trails.length < CALIBRATION_COUNT && <Text style={s.help}>Scores show once {name} has ranked seven different hikes.</Text>}
              {trails.map((hike, index) => <RankedRow key={hike.id} hike={hike} rank={index + 1} visits={visitsTo(all, hike).length} score={scores.get(hike.id)} onOpen={setSelected} onRating={setRatingsOf} />)}</>}
        </View>}
      </ScrollView>
    </View>
    {ratingsOf && <RatingHistory owner={name} visits={visitsTo(all, ratingsOf)} scoreOf={scoreOf} onClose={() => setRatingsOf(null)} />}
  </View>;
}

const s = StyleSheet.create({
  grow: { flex: 1 }, hidden: { display: 'none' }, center: { textAlign: 'center' },
  bar: { borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth }, barContent: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  back: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }, barTitle: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2, color: colors.ink },
  body: { padding: 24, paddingBottom: 40, gap: 16 },
  search: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.fill, borderRadius: 10, paddingLeft: 12, minHeight: 48, gap: 9 }, searchInput: { flex: 1, minWidth: 0, fontSize: 16, color: colors.ink, paddingVertical: 13 },
  section: { marginTop: 10 }, sectionTitle: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2, color: colors.ink },
  row: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, person: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 14 },
  name: { fontSize: 17, fontWeight: '600', color: colors.ink }, help: { fontSize: 14, lineHeight: 22, color: colors.muted, marginTop: 4 }, error: { fontSize: 15, lineHeight: 21, color: colors.error, marginTop: 8 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 }, confirm: { marginTop: 4 },
  button: { minHeight: 48, minWidth: 104, borderRadius: 12, borderWidth: 1.5, borderColor: colors.green, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 }, buttonText: { fontSize: 16, fontWeight: '600', color: colors.white },
  quiet: { backgroundColor: 'transparent' }, quietText: { color: colors.green }, disabled: { opacity: 0.45 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 18 }, title: { fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.4, color: colors.ink }, bio: { fontSize: 16, lineHeight: 24, color: colors.ink },
  locked: { alignItems: 'center', paddingVertical: 36, gap: 8 },
});
