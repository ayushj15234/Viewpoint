import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { addPhoto, MAX_PHOTOS, usePhotoLinks } from './hikePhotos';
import { colors, HikePhoto, Press } from './HikeScreens';
import { pickPhotos } from './photo';

type Props = { userId?: string; photos: string[]; busy: boolean; onBusy: (busy: boolean) => void; onAdd: (path: string) => void; onRemove: (path: string) => void };

// The photos of one hike in the rating form. Each is stored as soon as it is picked, so saving the hike stays instant.
export function PhotoPicker({ userId, photos, busy, onBusy, onAdd, onRemove }: Props) {
  const [problem, setProblem] = useState('');
  const link = usePhotoLinks(photos);
  const left = MAX_PHOTOS - photos.length;
  async function add() {
    if (!userId || busy) return;
    setProblem('');
    try {
      const picked = await pickPhotos(left);
      if (!picked.length) return;
      onBusy(true);
      const problems = new Set<string>();
      if (picked.length > left) problems.add(`A hike holds ${MAX_PHOTOS} photos, so some were left out.`);
      for (const uri of picked.slice(0, left)) {
        try {
          onAdd(await addPhoto(userId, uri));
        } catch (error) {
          problems.add((error as Error).message === 'unreadable' ? 'A photo couldn’t be opened. Try a JPEG or PNG.' : 'A photo couldn’t be saved. Check your connection and try again.');
        }
      }
      setProblem([...problems].join(' '));
    } catch {
      setProblem('Your photos couldn’t be opened. Try again.');
    } finally {
      onBusy(false);
    }
  }
  return <View style={s.card}>
    <Text style={s.label}>Photos (optional)</Text>
    {userId ? <>
      <View style={s.photos}>
        {photos.map((path, index) => <View key={path} style={s.tile}>
          <HikePhoto uri={link(path)} label={`Photo ${index + 1}`} />
          <Press accessibilityRole="button" accessibilityLabel={`Remove photo ${index + 1}`} onPress={() => onRemove(path)} style={s.remove}><View style={s.cross}><Feather name="x" size={16} color={colors.white} /></View></Press>
        </View>)}
        {(left > 0 || busy) && <Press accessibilityRole="button" accessibilityLabel={busy ? 'Adding photos' : 'Add photos'} accessibilityState={{ disabled: busy }} disabled={busy} onPress={add} style={[s.tile, s.add]}>{busy ? <ActivityIndicator color={colors.green} /> : <Feather name="camera" size={22} color={colors.green} />}<Text style={s.addText}>{busy ? 'Adding…' : 'Add'}</Text></Press>}
      </View>
      <Text style={s.help}>{photos.length} of {MAX_PHOTOS} · Only you and followers you approve can see them.</Text>
      {!!problem && <Text accessibilityRole="alert" style={s.error}>{problem}</Text>}
    </> : <Text style={s.signIn}>Sign in from your profile to add photos. You can add them to saved hikes later.</Text>}
  </View>;
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 16 },
  label: { fontSize: 17, color: colors.ink, fontWeight: '600', marginBottom: 14 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: 92, height: 92, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  add: { gap: 4, borderWidth: 1.5, borderColor: colors.green, backgroundColor: colors.white }, addText: { fontSize: 15, color: colors.green, fontWeight: '600' },
  remove: { position: 'absolute', top: 0, right: 0, width: 48, height: 48, alignItems: 'flex-end', padding: 6 }, cross: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  help: { fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 12 }, signIn: { fontSize: 15, lineHeight: 21, color: colors.muted }, error: { fontSize: 15, lineHeight: 21, color: colors.error, marginTop: 8 },
});
