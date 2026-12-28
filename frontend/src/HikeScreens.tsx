import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, PressableProps, ScrollView, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { SafeAreaView } from 'react-native-safe-area-context';
import { difficultyLabels, formatDate, formatDuration, friendReviews, FriendReview, Hike, hikedText } from './hikes';
import { usePhotoLinks } from './hikePhotos';

export const colors = {
  green: '#173F32', cream: '#FAF8F1', ink: '#20382C', muted: '#5F6E63',
  line: '#D6DCCE', soft: '#E9EEDF', fill: '#EEF0E9', white: '#FFFFFF', error: '#A3362A',
};

// Green, yellow and red for the three ratings. The dark shade is readable on the soft one and on cream.
export const ratingColors = {
  'Loved it': { dark: '#236B49', soft: '#DDEFE3' }, 'It was okay': { dark: '#7A5000', soft: '#F8E9BF' }, 'Not for me': { dark: '#A3362A', soft: '#F6DAD4' },
} as const;

export function ScorePill({ score, sentiment = 'It was okay' }: { score: number; sentiment?: Hike['sentiment'] }) {
  return <View style={[s.pill, { backgroundColor: ratingColors[sentiment].soft }]}><Text style={[s.pillText, { color: ratingColors[sentiment].dark }]}>{score.toFixed(1)}</Text></View>;
}

// Opens the ratings of every visit. A trail with one visit has nothing more to show.
export function RatingButton({ hike, visits, onPress, children }: { hike: Hike; visits: number; onPress: (hike: Hike) => void; children: React.ReactNode }) {
  return visits > 1 ? <Press accessibilityRole="button" accessibilityLabel={`See all ${visits} ratings of ${hike.name}`} onPress={() => onPress(hike)} style={s.ratingButton}>{children}<Text style={s.ratingLink}>History</Text></Press> : <>{children}</>;
}

export function RatingHistory({ owner, visits, scoreOf, onClose }: { owner?: string; visits: Hike[]; scoreOf: (visit: Hike) => number | undefined; onClose: () => void }) {
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>
    <View style={s.historyBackdrop}><View style={s.history}>
      <View style={s.visitTop}><Text accessibilityRole="header" style={[s.sectionTitle, s.visitDate]}>{owner ? `${owner}’s` : 'Your'} ratings of {visits[0].name}</Text><Press accessibilityRole="button" accessibilityLabel="Close ratings" onPress={onClose} style={s.viewerButton}><Feather name="x" size={24} color={colors.green} /></Press></View>
      <Text style={s.sectionHelp}>{owner ? 'The newest visit sets its place in their ranking.' : 'Your newest visit sets its place in your ranking.'} Older scores show where each visit would place today.</Text>
      <ScrollView>{visits.map((visit, index) => { const score = scoreOf(visit); return <View key={visit.id} style={[s.visit, s.historyRow]}>
        <View style={s.personCopy}><Text style={s.visitDate}>{visit.hikedOn ? formatDate(visit.hikedOn) : 'Date not added'}</Text><Text style={s.reviewDetail}><Text style={[s.sentiment, { color: ratingColors[visit.sentiment ?? 'It was okay'].dark }]}>{visit.sentiment}</Text>{index === 0 && ' · Newest'}</Text></View>
        {score === undefined ? <Feather name="lock" size={18} color={colors.muted} /> : <ScorePill score={score} sentiment={visit.sentiment} />}
      </View>; })}</ScrollView>
    </View></View>
  </Modal>;
}

// Keeps pages at a readable width on laptops. Phones are narrower than this, so nothing changes there.
export const page = { width: '100%', maxWidth: 720, alignSelf: 'center' } as const;

// Highlights on touch-down, like native rows and buttons, instead of waiting for release.
export function Press({ style, ...props }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  return <Pressable {...props} style={({ pressed }) => [style, pressed && { opacity: 0.6 }]} />;
}

export function TrailPhoto({ uri, large = false }: { uri: string; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  return <View style={[s.photo, large && s.largePhoto]}>
    {!loaded && <View style={s.photoFallback}>
      <Feather name="image" size={28} color={colors.muted} />
      <Text style={s.photoStatus}>{failed ? 'Photo unavailable' : 'Loading photo…'}</Text>
    </View>}
    {!failed && <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" onLoad={() => setLoaded(true)} onError={() => { setFailed(true); setLoaded(false); }} accessibilityLabel="Illustrative mountain scenery; not a verified photo of this hike" />}
  </View>;
}

// A photo someone added. `whole` shows all of it, so tall photos aren't cut off.
export function HikePhoto({ uri, label, whole = false }: { uri?: string | null; label: string; whole?: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  if (uri && !failed) return <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode={whole ? 'contain' : 'cover'} accessibilityLabel={label} onError={() => setFailed(true)} />;
  return <><Feather name="image" size={24} color={colors.muted} />{whole && <Text style={s.photoStatus}>{uri === undefined ? 'Loading photo…' : 'Photo unavailable'}</Text>}</>;
}

// Small photos under a review. Tapping one opens it large.
export function HikePhotos({ photos }: { photos: string[] }) {
  const [open, setOpen] = useState<number>();
  const link = usePhotoLinks(photos);
  const shown = open === undefined ? undefined : photos[open];
  const step = (by: number) => setOpen((open! + by + photos.length) % photos.length);
  return <View style={s.thumbs}>
    {photos.map((path, index) => <Press key={path} accessibilityRole="button" accessibilityLabel={`Open photo ${index + 1} of ${photos.length}`} onPress={() => setOpen(index)} style={s.thumb}><HikePhoto uri={link(path)} label="" /></Press>)}
    <Modal visible={shown !== undefined} transparent animationType="fade" onRequestClose={() => setOpen(undefined)}>
      <SafeAreaView style={s.viewer}>
        <View style={s.viewerBar}><Text style={s.viewerText}>{(open ?? 0) + 1} of {photos.length}</Text><Press accessibilityRole="button" accessibilityLabel="Close photo" onPress={() => setOpen(undefined)} style={s.viewerButton}><Feather name="x" size={26} color={colors.white} /></Press></View>
        <View style={s.viewerPhoto}>{shown !== undefined && <HikePhoto key={shown} uri={link(shown)} label={`Photo ${open! + 1} of ${photos.length}`} whole />}</View>
        {photos.length > 1 && <View style={s.viewerSteps}><Press accessibilityRole="button" accessibilityLabel="Previous photo" onPress={() => step(-1)} style={s.viewerButton}><Feather name="chevron-left" size={30} color={colors.white} /></Press><Press accessibilityRole="button" accessibilityLabel="Next photo" onPress={() => step(1)} style={s.viewerButton}><Feather name="chevron-right" size={30} color={colors.white} /></Press></View>}
      </SafeAreaView>
    </Modal>
  </View>;
}

// One person's review: who ranked it, the score in a circle, then notes and photos. The feed and your own hikes share it.
export function ReviewCard({ hike, avatar, author, ranked, place, when, score, short = false, children }: { hike: Hike; avatar: React.ReactNode; author: string; ranked: string; place?: string; when?: string; score?: number; short?: boolean; children?: React.ReactNode }) {
  const rating = ratingColors[hike.sentiment ?? 'It was okay'];
  return <View>
    <View style={s.person}>
      {avatar}
      <View style={s.personCopy}>
        <Text style={s.headline}><Text style={s.bold}>{author}</Text> ranked <Text style={s.bold}>{ranked}</Text></Text>
        {!!place && <Text style={s.reviewDetail}>{place}</Text>}
        <Text style={s.reviewDetail}><Text style={[s.sentiment, { color: rating.dark }]}>{hike.sentiment}</Text> · {difficultyLabels[hike.difficulty - 1]}</Text>
        {!!when && <Text style={s.reviewDetail}>{when}</Text>}
      </View>
      <View accessible accessibilityLabel={score === undefined ? 'Score locked' : `Score: ${score.toFixed(1)} out of 10`} style={[s.score, score !== undefined && { borderColor: rating.dark, backgroundColor: rating.soft }]}>{score === undefined ? <Feather name="lock" size={19} color={colors.muted} /> : <Text maxFontSizeMultiplier={1.3} style={[s.scoreText, { color: rating.dark }]}>{score.toFixed(1)}</Text>}</View>
    </View>
    {!!hike.notes && <Text style={s.notes} numberOfLines={short ? 3 : undefined}><Text style={s.bold}>Notes: </Text>{hike.notes}</Text>}
    {children}
  </View>;
}

export function SaveButton({ name, saved, onPress }: { name: string; saved: boolean; onPress: () => void }) {
  return <Press accessibilityRole="button" accessibilityLabel={`${saved ? 'Remove' : 'Save'} ${name} ${saved ? 'from' : 'to'} Next up`} accessibilityState={{ selected: saved }} onPress={onPress} style={s.save}><Feather name={saved ? 'check' : 'bookmark'} size={20} color={colors.green} /><Text style={s.saveText}>{saved ? 'In Next up' : 'Save to Next up'}</Text></Press>;
}

// The sample feed, for people who aren't signed in.
export function FriendsFeed({ onOpen, header, reviews = friendReviews, saved = [], onSave }: { onOpen: (hike: FriendReview) => void; header?: React.ReactNode; reviews?: FriendReview[]; saved?: string[]; onSave?: (id: string) => void }) {
  return <ScrollView contentContainerStyle={[page, s.feed]}>
    {header}
    <View style={s.preview}>
      <Feather name="info" size={17} color={colors.green} />
      <Text style={s.previewText}>Sample feed · People and reviews are fictional.</Text>
    </View>
    {reviews.length === 0 && <Text style={s.end}>No hikes here yet. Try another search or save a hike from the feed.</Text>}
    {reviews.map(review => <View key={review.id} style={s.post}>
      <Press onPress={() => onOpen(review)} accessibilityRole="button" accessibilityLabel={`View ${review.name}, reviewed by ${review.author}`}>
        <ReviewCard hike={review} score={review.score} place={review.location} when={review.when} short avatar={<View style={s.avatar}><Text style={s.initials}>{review.initials}</Text></View>}
          author={review.author} ranked={review.name}>
          {review.photo && <View style={s.thumbs}><View style={s.thumb}><HikePhoto uri={review.photo} label="Illustrative mountain scenery; not a verified photo of this hike" /></View></View>}
        </ReviewCard>
      </Press>
      {onSave && <SaveButton name={review.name} saved={saved.includes(review.id)} onPress={() => onSave(review.id)} />}
    </View>)}
    {reviews.length > 0 && <Text style={s.end}>You’re all caught up on the sample feed.</Text>}
  </ScrollView>;
}

// `owner` is the first name of someone else whose hike this is. Only your own hikes can be edited.
export function HikeDetails({ hike, owner, earlier = [], scoreOf, onRating, avatar, author = 'You', rank, onBack, onLog, onEdit, personalScore, rankedCount = 0, backLabel = 'Your lists' }: { hike: Hike | FriendReview; owner?: string; earlier?: Hike[]; scoreOf: (visit: Hike) => number | undefined; onRating: (hike: Hike) => void; avatar: React.ReactNode; author?: string; rank: number; onBack: () => void; onLog: (name: string, location?: string) => void; onEdit?: (hike: Hike) => void; personalScore?: number; rankedCount?: number; backLabel?: string }) {
  const sample = 'author' in hike;
  const whose = owner ? `${owner}’s` : 'Your';
  return <View style={s.detail}>
    <View style={s.navigationBar}><View style={[page, s.navigation]}>
      <Press onPress={onBack} accessibilityRole="button" accessibilityLabel={`Back to ${backLabel}`} style={s.back}><Feather name="arrow-left" size={22} color={colors.green} /><Text style={s.backText}>{backLabel}</Text></Press>
      <Text style={s.navigationTitle}>Hike details</Text>
    </View></View>
    <ScrollView contentContainerStyle={[page, s.detailContent]}>
      <Text accessibilityRole="header" style={s.detailTitle}>{hike.name}</Text>
      {hike.location && <Text style={s.detailLocation}>{hike.location}</Text>}{(hike.durationMinutes !== undefined || hike.lengthMiles !== undefined) && <Text style={s.detailLocation}>{[hike.durationMinutes !== undefined ? formatDuration(hike.durationMinutes) : null, hike.lengthMiles !== undefined ? `${hike.lengthMiles} mi` : null].filter(Boolean).join(' / ')}</Text>}
      {!!hikedText([hike, ...earlier]) && <Text style={s.detailLocation}>{hikedText([hike, ...earlier])}</Text>}
      {sample && <Text style={s.sampleLabel}>Sample hike & review</Text>}
      {sample && hike.photo && <View style={s.detailPhoto}><TrailPhoto uri={hike.photo} large /><Text style={s.caption}>Illustrative scenery · Unsplash</Text></View>}
      <View style={s.reviewSection}>
        <Text accessibilityRole="header" style={s.sectionTitle}>{sample ? `${hike.author.split(' ')[0]}’s review` : `${whose} ${earlier.length ? 'newest visit' : 'review'}`}</Text>
        <Text style={s.sectionHelp}>{sample ? 'Sample review · Scores come from comparisons, out of 10.' : personalScore === undefined ? `Score locked - ${rankedCount}/7 hikes ranked` : owner ? `The score comes from comparisons within ${owner}’s list.` : 'Your score comes from comparisons within your list.'}</Text>
        <View style={s.review}>{sample
          ? <ReviewCard hike={hike} score={hike.score} when={hike.when} avatar={<View style={s.avatar}><Text style={s.initials}>{hike.initials}</Text></View>} author={hike.author} ranked={hike.name} />
          : <ReviewCard hike={hike} score={personalScore} avatar={avatar} author={author} ranked={`${hike.name} #${rank} of ${rankedCount}`}>
            {!hike.notes && <Text style={[s.notes, s.none]}>No notes added to this hike.</Text>}
            {hike.photos?.length ? <HikePhotos photos={hike.photos} /> : <Text style={[s.notes, s.none]}>No photos added to this hike yet.</Text>}
          </ReviewCard>}</View>
      </View>
      {!sample && onEdit && <>
        <Press onPress={() => onEdit(hike)} accessibilityRole="button" accessibilityLabel="Edit this hike" style={s.editButton}><Feather name="edit-2" size={18} color={colors.green} /><Text style={s.editText}>Edit this hike</Text></Press>
        <Press onPress={() => onLog(hike.name, hike.location)} accessibilityRole="button" accessibilityLabel="Log another visit" style={[s.logButton, s.visitButton]}><Feather name="plus" size={20} color={colors.white} /><Text style={s.logText}>Log another visit</Text></Press>
      </>}
      {earlier.length > 0 && <View style={s.reviewSection}>
        <Text accessibilityRole="header" style={s.sectionTitle}>Earlier visits</Text>
        <Press accessibilityRole="button" accessibilityLabel={`See all ${earlier.length + 1} ratings of ${hike.name}`} onPress={() => onRating(hike)} style={s.visitEdit}><Text style={[s.editText, s.historyLink]}>See all ratings</Text></Press>
        {earlier.map(visit => {
          const score = scoreOf(visit);
          const date = visit.hikedOn ? formatDate(visit.hikedOn) : 'Date not added';
          return <View key={visit.id} style={s.visit}>
            <View style={s.visitTop}><Text style={s.visitDate}>{date}</Text>{score !== undefined && <ScorePill score={score} sentiment={visit.sentiment} />}{onEdit && <Press accessibilityRole="button" accessibilityLabel={`Edit visit, ${date}`} onPress={() => onEdit(visit)} style={s.visitEdit}><Text style={s.editText}>Edit</Text></Press>}</View>
            <Text style={s.reviewDetail}><Text style={[s.sentiment, { color: ratingColors[visit.sentiment ?? 'It was okay'].dark }]}>{visit.sentiment}</Text>{[difficultyLabels[visit.difficulty - 1], visit.durationMinutes !== undefined && formatDuration(visit.durationMinutes), visit.lengthMiles !== undefined && `${visit.lengthMiles} mi`].filter(Boolean).map(text => ` · ${text}`)}</Text>
            {!!visit.notes && <Text style={s.notes}>{visit.notes}</Text>}
            {!!visit.photos?.length && <HikePhotos photos={visit.photos} />}
          </View>;
        })}
      </View>}
      {(sample || owner) && <>
        <Press onPress={() => onLog(hike.name, hike.location)} accessibilityRole="button" accessibilityLabel="Log this hike" style={s.logButton}><Feather name="plus" size={20} color={colors.white} /><Text style={s.logText}>Log this hike</Text></Press>
        <Text style={s.logHelp}>Been here? Add your own ratings and notes.</Text>
      </>}
    </ScrollView>
  </View>;
}

const s = StyleSheet.create({
  pill: { minWidth: 52, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5, alignItems: 'center' }, pillText: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  feed: { paddingHorizontal: 24, paddingBottom: 24 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 18 },
  previewText: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.muted },
  post: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, paddingTop: 12, paddingBottom: 8, marginBottom: 12 },
  person: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  initials: { color: colors.green, fontSize: 14, fontWeight: '600' },
  personCopy: { flex: 1 }, bold: { fontWeight: '700' },
  headline: { fontSize: 17, lineHeight: 23, color: colors.ink }, reviewDetail: { fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 2 }, sentiment: { fontWeight: '600' },
  score: { width: 52, height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }, scoreText: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  notes: { fontSize: 16, lineHeight: 24, color: colors.ink, marginTop: 14 }, none: { color: colors.muted },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }, thumb: { width: 96, height: 96, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  viewer: { flex: 1, backgroundColor: '#101C16' }, viewerBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingRight: 8, paddingVertical: 8 }, viewerText: { color: colors.white, fontSize: 16 },
  viewerButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }, viewerPhoto: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }, viewerSteps: { flexDirection: 'row', justifyContent: 'center', gap: 40, paddingVertical: 8 },
  save: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, alignSelf: 'flex-start', marginTop: 6 }, saveText: { color: colors.green, fontSize: 14, fontWeight: '600' },
  photo: { height: 185, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.soft }, largePhoto: { height: 240 },
  photoFallback: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 }, photoStatus: { color: colors.muted, fontSize: 13 },
  end: { textAlign: 'center', color: colors.muted, fontSize: 13, lineHeight: 20, paddingVertical: 20 },
  detail: { flex: 1 }, navigationBar: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, navigation: { paddingHorizontal: 24, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  back: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }, backText: { color: colors.green, fontSize: 16 },
  navigationTitle: { color: colors.muted, fontSize: 14, flexShrink: 1 }, detailContent: { padding: 24, paddingBottom: 40 },
  detailTitle: { color: colors.ink, fontWeight: '700', fontSize: 30, lineHeight: 36, letterSpacing: -0.4 }, detailLocation: { color: colors.muted, fontSize: 16, marginTop: 7 },
  sampleLabel: { color: colors.muted, fontSize: 13, marginTop: 12 }, detailPhoto: { marginTop: 24 },
  caption: { color: colors.muted, fontSize: 13, marginTop: 8 },
  reviewSection: { paddingTop: 30 }, review: { marginTop: 20 }, sectionTitle: { color: colors.ink, fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2 }, sectionHelp: { color: colors.muted, fontSize: 14, marginTop: 6 },
  logButton: { backgroundColor: colors.green, borderRadius: 12, minHeight: 52, padding: 15, marginTop: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  editButton: { borderWidth: 1.5, borderColor: colors.green, borderRadius: 12, minHeight: 52, padding: 15, marginTop: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }, editText: { color: colors.green, fontSize: 16, fontWeight: '600' },
  ratingButton: { minWidth: 64, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 2 }, ratingLink: { fontSize: 13, fontWeight: '600', color: colors.green }, historyLink: { alignSelf: 'flex-start' },
  historyBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(32, 56, 44, 0.45)' }, history: { width: '100%', maxWidth: 440, maxHeight: '80%', padding: 20, borderRadius: 16, backgroundColor: colors.cream }, historyRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  visitButton: { marginTop: 12 }, visit: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, visitTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, visitDate: { flex: 1, fontSize: 17, fontWeight: '600', color: colors.ink }, visitEdit: { minWidth: 56, minHeight: 48, alignItems: 'flex-end', justifyContent: 'center' },
  logText: { color: colors.white, fontSize: 16, fontWeight: '600' }, logHelp: { color: colors.muted, textAlign: 'center', fontSize: 13, lineHeight: 20, marginTop: 12 },
});
