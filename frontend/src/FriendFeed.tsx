import { useEffect, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { colors, HikeDetails, HikePhotos, page, Press, RatingHistory, ReviewCard, SaveButton } from './HikeScreens';
import { FeedFilter, FeedTools, fitsFilter, NextUp } from './HomeScreen';
import { usePhotoLinks } from './hikePhotos';
import { formatDate, Hike, loggedText } from './hikes';
import { rankedTrails, sameTrail, visitScore, visitsTo } from './journal';
import { ProfilePhoto } from './ProfilePhoto';
import { personalScores } from './ranking';
import { Post, useFeed } from './useFeed';
import { useFollows } from './useFollows';
import { useWanted } from './useWanted';

const PAGE = 10; // Photos are full size, so only load those of a few hikes at a time.

function Message({ icon, title, text, action, onPress }: { icon: 'users' | 'clock' | 'wifi-off' | 'map'; title: string; text: string; action?: string; onPress?: () => void }) {
  return <View style={s.message}><Feather name={icon} size={32} color={colors.green} /><Text style={s.messageTitle}>{title}</Text><Text style={s.messageText}>{text}</Text>{action && <Press accessibilityRole="button" onPress={onPress} style={s.button}><Text style={s.buttonText}>{action}</Text></Press>}</View>;
}

// What the people you follow logged, newest first.
export function FriendFeed({ feed, people, saves, onOpen, onFriends, onWanted }: { feed: ReturnType<typeof useFeed>; people: ReturnType<typeof useFollows>; saves: ReturnType<typeof useWanted>; onOpen: (post: Post) => void; onFriends: () => void; onWanted: () => void }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FeedFilter>('All hikes');
  const [count, setCount] = useState(PAGE);
  const { posts } = feed;
  const following = people.follows?.following;
  const waiting = following?.filter(follow => follow.status === 'pending') ?? [];
  const nobody = following && !following.some(follow => follow.status === 'accepted');
  const unreachable = people.unreachable || feed.unreachable;
  const matches = posts?.filter(({ hike, person }) => fitsFilter(filter, hike) && `${hike.name} ${hike.location ?? ''} ${person.name}`.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  const shown = matches.slice(0, count);
  const photo = usePhotoLinks([...new Set(shown.flatMap(({ person }) => person.photoPath ?? []))], 'avatars');
  function retry() { people.refresh(); feed.refresh(); }

  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[page, s.body]}>
    {!!posts?.length && <FeedTools query={query} onQuery={setQuery} filters={['All hikes', 'Easy days', 'Big climbs']} filter={filter} onFilter={setFilter} />}
    {!query && filter === 'All hikes' && <NextUp count={saves.wanted?.length ?? 0} onPress={onWanted} />}
    {saves.failed === 'save' && <Text accessibilityRole="alert" style={s.error}>Next up couldn’t be changed. Check your connection and try again.</Text>}
    <Text accessibilityRole="header" style={s.heading}>{query ? 'Search results' : filter === 'All hikes' ? 'From your people' : filter}</Text>
    {unreachable && posts && !nobody && <View><Text accessibilityRole="alert" style={s.error}>Couldn’t check for new hikes.</Text><Press accessibilityRole="button" onPress={retry} style={s.link}><Text style={s.linkText}>Try again</Text></Press></View>}
    {nobody ? waiting.length
      ? <Message icon="clock" title="Waiting for an answer" text={`${waiting.length === 1 ? `${waiting[0].person.name} hasn’t` : `${waiting.length} people haven’t`} accepted your follow request yet. Their hikes show here once they do.`} action="Open Friends" onPress={onFriends} />
      : <Message icon="users" title="Your feed starts with a friend" text="Follow someone, and their hikes show here once they accept." action="Find friends" onPress={onFriends} />
      : !posts ? unreachable ? <Message icon="wifi-off" title="Couldn’t load your feed" text="Check your connection and try again." action="Try again" onPress={retry} /> : <Text style={s.end}>Loading hikes…</Text>
      : !posts.length ? <Message icon="map" title="No hikes yet" text="The people you follow haven’t logged a hike. New ones show here." />
      : !matches.length ? <Text style={s.end}>No hikes match. Try another search or filter.</Text> : null}
    {!nobody && shown.map(post => {
      const { hike, person, score, loggedAt } = post;
      return <View key={hike.id} style={s.post}>
        <Press onPress={() => onOpen(post)} accessibilityRole="button" accessibilityLabel={`View ${hike.name}, reviewed by ${person.name}`}>
          <ReviewCard hike={hike} score={score} place={hike.location} when={[`Logged ${loggedText(loggedAt)}`, hike.hikedOn && `Hiked ${formatDate(hike.hikedOn)}`].filter(Boolean).join(' · ')} short avatar={<ProfilePhoto uri={(person.photoPath && photo(person.photoPath)) || undefined} size={48} />} author={person.name} ranked={hike.name} />
        </Press>
        {!!hike.photos?.length && <HikePhotos photos={hike.photos} />}
        {saves.wanted && <SaveButton name={hike.name} saved={saves.wants(hike)} onPress={() => saves.wants(hike) ? saves.remove(hike) : saves.add(hike)} />}
      </View>;
    })}
    {!nobody && matches.length > count && <Press accessibilityRole="button" onPress={() => setCount(count + PAGE)} style={s.button}><Text style={s.buttonText}>Show more hikes</Text></Press>}
    {!nobody && matches.length > 0 && matches.length <= count && <Text style={s.end}>You’re all caught up.</Text>}
  </ScrollView>;
}

// The page of a hike from the feed: that person's newest visit to the trail, then earlier ones.
export function FriendHike({ post, onBack, onLog }: { post: Post; onBack: () => void; onLog: (name: string, location?: string) => void }) {
  const [showRatings, setShowRatings] = useState(false);
  const { person, theirs } = post;
  const photo = usePhotoLinks(person.photoPath ? [person.photoPath] : [], 'avatars');
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { onBack(); return true; });
    return () => subscription.remove();
  }, []);
  const name = person.name.split(' ')[0];
  const trails = rankedTrails(theirs);
  const hike = trails.find(item => sameTrail(item, post.hike))!;
  const visits = visitsTo(theirs, hike);
  const scoreOf = (visit: Hike) => visitScore(theirs, visit);
  return <>
    <HikeDetails hike={hike} owner={name} earlier={visits.slice(1)} scoreOf={scoreOf} onRating={() => setShowRatings(true)} avatar={<ProfilePhoto uri={(person.photoPath && photo(person.photoPath)) || undefined} size={48} />} author={person.name} rank={trails.indexOf(hike) + 1} rankedCount={trails.length} personalScore={personalScores(trails).get(hike.id)} onBack={onBack} onLog={onLog} backLabel="Feed" />
    {showRatings && <RatingHistory owner={name} visits={visits} scoreOf={scoreOf} onClose={() => setShowRatings(false)} />}
  </>;
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 24, paddingBottom: 24 },
  heading: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2, color: colors.ink, marginTop: 26, marginBottom: 12 },
  post: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, paddingTop: 12, paddingBottom: 8, marginBottom: 12 },
  message: { alignItems: 'center', paddingVertical: 36, gap: 10 }, messageTitle: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2, color: colors.ink, textAlign: 'center' }, messageText: { fontSize: 15, lineHeight: 22, color: colors.muted, textAlign: 'center', maxWidth: 420 },
  button: { minHeight: 48, alignSelf: 'center', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 20, marginTop: 8, backgroundColor: colors.green }, buttonText: { fontSize: 16, fontWeight: '600', color: colors.white },
  link: { minHeight: 48, alignSelf: 'flex-start', justifyContent: 'center' }, linkText: { fontSize: 15, fontWeight: '600', color: colors.green },
  error: { fontSize: 15, lineHeight: 21, color: colors.error, marginTop: 12 }, end: { textAlign: 'center', color: colors.muted, fontSize: 14, lineHeight: 21, paddingVertical: 20 },
});
