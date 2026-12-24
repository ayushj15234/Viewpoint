import { useEffect, useState } from 'react';
import { Image, Pressable, PressableProps, ScrollView, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { difficultyLabels, formatDate, formatDuration, friendReviews, FriendReview, Hike } from './hikes';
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

function HikePhotos({ photos }: { photos: string[] }) {
  const [picked, setPicked] = useState('');
  const link = usePhotoLinks(photos);
  const shown = Math.max(0, photos.indexOf(picked)); // The picked one can be removed while editing.
  return <View style={s.detailPhoto}>
    <View style={s.mainPhoto}><HikePhoto key={photos[shown]} uri={link(photos[shown])} label={`Photo ${shown + 1} of ${photos.length}`} whole /></View>
    {photos.length > 1 && <View style={s.thumbs}>{photos.map((path, index) => <Press key={path} accessibilityRole="button" accessibilityLabel={`Show photo ${index + 1}`} accessibilityState={{ selected: index === shown }} onPress={() => setPicked(path)} style={[s.thumb, index === shown && s.thumbShown]}><HikePhoto uri={link(path)} label="" /></Press>)}</View>}
  </View>;
}

export function ReviewRatings({ hike }: { hike: FriendReview }) {
  return <View style={s.ratings}>
    <View style={s.scored}><ScorePill score={hike.score} sentiment={hike.sentiment} /><Text style={s.rating}>{hike.sentiment}</Text></View>
    <Text style={s.rating}><Text style={s.score}>{difficultyLabels[hike.difficulty - 1]}</Text> difficulty</Text>
  </View>;
}

export function FriendsFeed({ onOpen, header, reviews = friendReviews, saved = [], onSave }: { onOpen: (hike: FriendReview) => void; header?: React.ReactNode; reviews?: FriendReview[]; saved?: string[]; onSave?: (id: string) => void }) {
  return <ScrollView contentContainerStyle={[page, s.feed]}>
    {header}
    <View style={s.preview}>
      <Feather name="info" size={17} color={colors.green} />
      <Text style={s.previewText}>Sample feed · People and reviews are fictional.</Text>
    </View>
    {reviews.length === 0 && <Text style={s.end}>No hikes here yet. Try another search or save a hike from the feed.</Text>}
    {reviews.map(review => <View key={review.id} style={s.post}>
      <View style={s.person}>
        <View style={s.avatar}><Text style={s.initials}>{review.initials}</Text></View>
        <View style={s.personCopy}><Text style={s.author}>{review.author}</Text><Text style={s.time}>Logged a hike · {review.when}</Text></View>
        {onSave && <Press accessibilityRole="button" accessibilityLabel={`${saved.includes(review.id) ? 'Remove' : 'Save'} ${review.name} ${saved.includes(review.id) ? 'from' : 'to'} Next up`} accessibilityState={{ selected: saved.includes(review.id) }} onPress={() => onSave(review.id)} style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><Feather name={saved.includes(review.id) ? 'check' : 'bookmark'} size={21} color={colors.green} /></Press>}
      </View>
      <Press onPress={() => onOpen(review)} accessibilityRole="button" accessibilityLabel={`View ${review.name}, reviewed by ${review.author}`}>
        <View style={s.trailHeading}><View style={s.trailCopy}><Text style={s.trailName}>{review.name}</Text><Text style={s.location}>{review.location}</Text></View><Feather name="chevron-right" size={22} color={colors.green} /></View>
        <ReviewRatings hike={review} />
        <Text style={s.reviewText} numberOfLines={3}>{review.notes}</Text>
        {review.photo && <TrailPhoto uri={review.photo} />}
        <Text style={s.viewDetails}>View hike & review</Text>
      </Press>
    </View>)}
    {reviews.length > 0 && <Text style={s.end}>You’re all caught up on the sample feed.</Text>}
  </ScrollView>;
}

export function HikeDetails({ hike, onBack, onLog, onEdit, personalScore, rankedCount = 0, backLabel = 'Your lists' }: { hike: Hike | FriendReview; onBack: () => void; onLog: (name: string, location?: string) => void; onEdit: (hike: Hike) => void; personalScore?: number; rankedCount?: number; backLabel?: string }) {
  const sample = 'author' in hike;
  return <View style={s.detail}>
    <View style={s.navigationBar}><View style={[page, s.navigation]}>
      <Press onPress={onBack} accessibilityRole="button" accessibilityLabel={`Back to ${backLabel}`} style={s.back}><Feather name="arrow-left" size={22} color={colors.green} /><Text style={s.backText}>{backLabel}</Text></Press>
      <Text style={s.navigationTitle}>Hike details</Text>
    </View></View>
    <ScrollView contentContainerStyle={[page, s.detailContent]}>
      <Text accessibilityRole="header" style={s.detailTitle}>{hike.name}</Text>
      {hike.location && <Text style={s.detailLocation}>{hike.location}</Text>}{(hike.durationMinutes !== undefined || hike.lengthMiles !== undefined) && <Text style={s.detailLocation}>{[hike.durationMinutes !== undefined ? formatDuration(hike.durationMinutes) : null, hike.lengthMiles !== undefined ? `${hike.lengthMiles} mi` : null].filter(Boolean).join(' / ')}</Text>}
      {hike.hikedOn && <Text style={s.detailLocation}>Hiked {formatDate(hike.hikedOn)}</Text>}
      {sample && <Text style={s.sampleLabel}>Sample hike & review</Text>}
      {hike.photo ? <View style={s.detailPhoto}><TrailPhoto uri={hike.photo} large /><Text style={s.caption}>Illustrative scenery · Unsplash</Text></View> : hike.photos?.length ? <HikePhotos photos={hike.photos} /> : <View style={s.noPhoto}><Feather name="camera" size={24} color={colors.muted} /><Text style={s.noPhotoText}>No photos added to this hike yet.</Text></View>}
      <View style={s.reviewSection}>
        <Text accessibilityRole="header" style={s.sectionTitle}>{sample ? `${hike.author.split(' ')[0]}’s review` : 'Your review'}</Text>
        <Text style={s.sectionHelp}>{sample ? 'Sample review · Scores come from comparisons, out of 10.' : personalScore === undefined ? `Score locked - ${rankedCount}/7 hikes ranked` : 'Your score comes from comparisons within your list.'}</Text>
        <View style={s.detailRatings}>
          {sample ? <View style={s.ratingColumn}><Text style={[s.detailScore, hike.sentiment && { color: ratingColors[hike.sentiment].dark }]}>{hike.score.toFixed(1)}<Text style={s.outOf}> / 10</Text></Text><Text style={s.ratingLabel}>{hike.author.split(' ')[0]}’s score</Text><Text style={s.ratingMeaning}>{hike.sentiment}</Text></View> : <View style={s.ratingColumn}>{personalScore === undefined ? <Feather name="lock" size={26} color={colors.green} /> : <Text style={[s.detailScore, hike.sentiment && { color: ratingColors[hike.sentiment].dark }]}>{personalScore.toFixed(1)}<Text style={s.outOf}> / 10</Text></Text>}<Text style={s.ratingLabel}>Your personal score</Text><Text style={s.ratingMeaning}>{personalScore === undefined ? 'Revealed after seven ranked hikes' : hike.sentiment}</Text></View>}
          <View style={s.ratingColumn}><Text style={s.detailScore}>{difficultyLabels[hike.difficulty - 1]}</Text><Text style={s.ratingLabel}>Difficulty</Text><Text style={s.ratingMeaning}>{sample ? 'How hard it felt to them' : 'How hard it felt to you'}</Text></View>
        </View>
        <Text accessibilityRole="header" style={s.sectionTitle}>Notes</Text>
        <Text style={s.detailNotes}>{hike.notes || 'No notes added to this hike.'}</Text>
      </View>
      {!sample && <Press onPress={() => onEdit(hike)} accessibilityRole="button" accessibilityLabel="Edit this hike" style={s.editButton}><Feather name="edit-2" size={18} color={colors.green} /><Text style={s.editText}>Edit this hike</Text></Press>}
      {sample && <>
        <Press onPress={() => onLog(hike.name, hike.location)} accessibilityRole="button" accessibilityLabel="Log this hike" style={s.logButton}><Feather name="plus" size={20} color={colors.white} /><Text style={s.logText}>Log this hike</Text></Press>
        <Text style={s.logHelp}>Been here? Add your own ratings and notes.</Text>
      </>}
    </ScrollView>
  </View>;
}

const s = StyleSheet.create({
  pill: { minWidth: 52, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5, alignItems: 'center' }, pillText: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] }, scored: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  feed: { paddingHorizontal: 24, paddingBottom: 24 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 18 },
  previewText: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.muted },
  post: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, paddingTop: 12, paddingBottom: 22, marginBottom: 12 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  initials: { color: colors.green, fontSize: 14, fontWeight: '600' },
  personCopy: { flex: 1 }, author: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  time: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  trailHeading: { flexDirection: 'row', gap: 12, alignItems: 'center' }, trailCopy: { flex: 1 },
  trailName: { fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.3, color: colors.ink },
  location: { fontSize: 14, color: colors.muted, marginTop: 4 },
  ratings: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 20, rowGap: 8, marginTop: 15 },
  rating: { fontSize: 14, color: colors.muted }, score: { color: colors.green, fontWeight: '700', fontVariant: ['tabular-nums'] },
  reviewText: { color: colors.ink, fontSize: 16, lineHeight: 25, marginTop: 13, marginBottom: 16 },
  photo: { height: 185, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.soft }, largePhoto: { height: 240 },
  photoFallback: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 }, photoStatus: { color: colors.muted, fontSize: 13 },
  viewDetails: { color: colors.green, fontWeight: '600', fontSize: 14, paddingTop: 16, paddingBottom: 4 },
  end: { textAlign: 'center', color: colors.muted, fontSize: 13, lineHeight: 20, paddingVertical: 20 },
  detail: { flex: 1 }, navigationBar: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, navigation: { paddingHorizontal: 24, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  back: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }, backText: { color: colors.green, fontSize: 16 },
  navigationTitle: { color: colors.muted, fontSize: 14, flexShrink: 1 }, detailContent: { padding: 24, paddingBottom: 40 },
  detailTitle: { color: colors.ink, fontWeight: '700', fontSize: 30, lineHeight: 36, letterSpacing: -0.4 }, detailLocation: { color: colors.muted, fontSize: 16, marginTop: 7 },
  sampleLabel: { color: colors.muted, fontSize: 13, marginTop: 12 }, detailPhoto: { marginTop: 24 },
  mainPhoto: { width: '100%', aspectRatio: 4 / 3, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center', gap: 10 },
  thumbs: { flexDirection: 'row', gap: 8, marginTop: 8 }, thumb: { flex: 1, maxWidth: 88, aspectRatio: 1, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' }, thumbShown: { borderColor: colors.green },
  caption: { color: colors.muted, fontSize: 13, marginTop: 8 },
  noPhoto: { backgroundColor: colors.soft, padding: 24, gap: 12, alignItems: 'center', marginTop: 24, borderRadius: 12 }, noPhotoText: { color: colors.muted, fontSize: 14 },
  reviewSection: { paddingTop: 30 }, sectionTitle: { color: colors.ink, fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2 }, sectionHelp: { color: colors.muted, fontSize: 14, marginTop: 6 },
  detailRatings: { flexDirection: 'row', flexWrap: 'wrap', gap: 24, paddingVertical: 24, marginBottom: 24, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  ratingColumn: { flex: 1, minWidth: 105 }, detailScore: { fontSize: 30, fontWeight: '600', color: colors.green, fontVariant: ['tabular-nums'] }, outOf: { fontSize: 16, fontWeight: '400', color: colors.muted },
  ratingLabel: { fontSize: 15, fontWeight: '600', color: colors.ink, marginTop: 5 }, ratingMeaning: { fontSize: 13, color: colors.muted, marginTop: 5 },
  detailNotes: { color: colors.ink, fontSize: 17, lineHeight: 27, marginTop: 12 },
  logButton: { backgroundColor: colors.green, borderRadius: 12, minHeight: 52, padding: 15, marginTop: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  editButton: { borderWidth: 1.5, borderColor: colors.green, borderRadius: 12, minHeight: 52, padding: 15, marginTop: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }, editText: { color: colors.green, fontSize: 16, fontWeight: '600' },
  logText: { color: colors.white, fontSize: 16, fontWeight: '600' }, logHelp: { color: colors.muted, textAlign: 'center', fontSize: 13, lineHeight: 20, marginTop: 12 },
});
