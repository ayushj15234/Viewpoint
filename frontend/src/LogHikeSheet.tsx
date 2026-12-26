import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, Press, ratingColors, ScorePill } from './HikeScreens';
import { DateField } from './DateField';
import { difficultyLabels, formatDate, formatDuration, Hike, hikedText, positiveNumber, readDuration, splitMinutes, today, validDate } from './hikes';
import { comparisonBounds, personalScore } from './ranking';
import { findHike, newestFirst, NewHike, newId, sameTrail } from './journal';
import { useWide } from './Navigation';
import { TrailSearch } from './TrailSearch';
import { Trail } from './hikeSearch';
import { removePhotos } from './hikePhotos';
import { PhotoPicker } from './PhotoPicker';

const green = colors.green;
type Detail = 'date' | 'size' | 'notes';

// Logging in three steps: search, rate, compare. Give it a new key each time it opens so it starts fresh.
// Editing opens the same form filled in. It asks for comparisons only after a new rating or on request.
export function LogHikeSheet({ visible, userId, initialTrail, editing, hikes, visitsOf, onSave, onClose }: { visible: boolean; userId?: string; initialTrail?: Trail; editing?: Hike; hikes: Hike[]; visitsOf: (hike: Hike) => Hike[]; onSave: (hike: NewHike, rank?: number) => void; onClose: () => void }) {
  const wide = useWide();
  const [trail, setTrail] = useState(initialTrail);
  const [query, setQuery] = useState('');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [sentiment, setSentiment] = useState(editing?.sentiment);
  const [difficulty, setDifficulty] = useState(editing?.difficulty ?? 0);
  const [initialTime] = useState(() => {
    if (editing?.durationMinutes === undefined) return { hours: '', minutes: '' };
    const { hours, minutes } = splitMinutes(editing.durationMinutes);
    return { hours: hours ? String(hours) : '', minutes: minutes || !hours ? String(minutes) : '' };
  });
  const [time, setTime] = useState(initialTime);
  const [length, setLength] = useState(String(editing?.lengthMiles ?? ''));
  const [initialDate] = useState(() => editing ? editing.hikedOn ?? '' : today());
  const [hikedOn, setHikedOn] = useState(initialDate);
  const [photos, setPhotos] = useState(editing?.photos ?? []);
  const [addingPhotos, setAddingPhotos] = useState(false);
  const touchedPhotos = useRef(photos); // Every photo this form has held, so the ones not kept can be deleted at the end.
  const closed = useRef(false);
  const [opened, setOpened] = useState<Detail[]>([]);
  const [bounds, setBounds] = useState<{ low: number; high: number } | null>(null);
  // Another browser tab can add a hike mid-comparison, which moves the ranks. Go back to the rating and compare again.
  useEffect(() => setBounds(null), [hikes]);
  // The trail as it is ranked now, if this is another visit to it or an edit. A trail is never compared with itself.
  const current = editing ? hikes.find(hike => sameTrail(hike, editing)) : trail && findHike(hikes, trail);
  const others = hikes.filter(hike => hike !== current);
  const clash = editing && trail && findHike(others, trail);
  // The newest visit holds the trail's spot, so an older one gets a score of its own but never moves the trail.
  const otherVisit = current && visitsOf(current).find(visit => visit.id !== editing?.id);
  const isNewest = !otherVisit || newestFirst({ id: editing?.id ?? newId(), hikedOn: hikedOn.trim() }, otherVisit) < 0;
  const range = comparisonBounds(others, sentiment);
  const sameRating = Boolean(editing && sentiment === editing.sentiment && (!isNewest || current?.id === editing.id));
  const keepsRank = sameRating || Boolean(current && sentiment === current.sentiment);
  const timeChanged = time.hours.trim() !== initialTime.hours || time.minutes.trim() !== initialTime.minutes;
  // An untouched time keeps its exact saved value.
  const duration = timeChanged ? readDuration(time.hours, time.minutes) : editing?.durationMinutes;
  function rate() {
    if (!canContinue) return;
    if (!keepsRank) narrow(range);
    else save(sameRating ? undefined : hikes.indexOf(current!));
  }
  // Each comparison halves the range. When nothing is left to compare, the hike has its rank.
  function narrow(next: { low: number; high: number }) {
    if (next.low !== next.high) { setBounds(next); return; }
    setBounds(null);
    save(next.low);
  }
  function addPhoto(path: string) {
    if (closed.current) { removePhotos([path]); return; } // It arrived after the form was discarded.
    touchedPhotos.current = [...touchedPhotos.current, path];
    setPhotos(current => [...current, path]);
  }
  function finish(kept: string[]) {
    closed.current = true;
    removePhotos(touchedPhotos.current.filter(path => !kept.includes(path)));
  }
  function save(rank?: number) {
    if (!trail) return;
    finish(photos);
    onSave({ photos: photos.length ? photos : undefined, name: (editing ? trail : current ?? trail).name.trim(), sentiment, difficulty, notes: notes.trim(), location: (editing ? trail : current ?? trail).location?.trim() || undefined, durationMinutes: duration ?? undefined, lengthMiles: positiveNumber(length), hikedOn: hikedOn.trim() || undefined }, rank);
  }
  function compare(preferNew: boolean) {
    if (!bounds) return;
    const mid = Math.floor((bounds.low + bounds.high) / 2);
    narrow(preferNew ? { low: bounds.low, high: mid } : { low: mid + 1, high: bounds.high });
  }
  function changeTrail() {
    setBounds(null); setTrail(undefined);
  }
  function discard() {
    finish(editing?.photos ?? []);
    onClose();
  }
  function close() {
    const changed = trail?.name !== initialTrail?.name || (trail?.location ?? '') !== (initialTrail?.location ?? '') || notes.trim() !== (editing?.notes ?? '') || sentiment !== editing?.sentiment || difficulty !== (editing?.difficulty ?? 0)
      || timeChanged || length.trim() !== String(editing?.lengthMiles ?? '') || hikedOn !== initialDate || addingPhotos || photos.join() !== (editing?.photos ?? []).join();
    const question = editing ? 'Discard these edits?' : 'Discard this hike?';
    if (changed) {
      if (Platform.OS === 'web') {
        if (window.confirm(`${question} Your changes haven’t been saved.`)) discard();
        return;
      }
      Alert.alert(question, 'Your changes haven’t been saved.', [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: discard },
      ]);
    } else discard();
  }
  const positive = (value: string) => !value.trim() || positiveNumber(value) !== undefined;
  const dateError = !hikedOn.trim() ? '' : !validDate(hikedOn) ? 'Enter a full date, or clear it.' : hikedOn.trim() > today() ? 'Choose today or an earlier date.' : '';
  const sizeError = duration === null || !positive(length);
  const missing = [!trail?.name.trim() && 'a name', !sentiment && 'how it was', !difficulty && 'how hard it felt'].filter(Boolean);
  const canContinue = Boolean(trail && !clash && !missing.length && !sizeError && !dateError && !addingPhotos);
  const comparing = trail && bounds ? others[Math.floor((bounds.low + bounds.high) / 2)] : undefined;
  const comparingScore = comparing && personalScore(comparing.id, hikes);
  // A section with a mistake stays open, so the reason the button is off is always visible.
  const isOpen = (detail: Detail) => opened.includes(detail) || (detail === 'date' && !!dateError) || (detail === 'size' && sizeError);
  const flip = (detail: Detail) => setOpened(current => current.includes(detail) ? current.filter(item => item !== detail) : [...current, detail]);
  const size = [duration && formatDuration(duration), positiveNumber(length) && `${positiveNumber(length)} mi`].filter(Boolean).join(' · ');
  function detailRow(detail: Detail, label: string, summary: string) {
    return <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: isOpen(detail) }} onPress={() => flip(detail)} style={s.detailRow}><Text style={s.detailLabel}>{label}</Text><Text numberOfLines={1} style={s.detailSummary}>{summary}</Text><Feather name={isOpen(detail) ? 'chevron-up' : 'chevron-down'} size={20} color={green} /></Press>;
  }
  const picked = trail && <View style={[s.card, s.picked]}><View style={s.flex}><Text style={s.pickedName}>{trail.name}</Text><Text style={s.help}>{trail.location || 'Location not added'}</Text></View>{!editing && <Press accessibilityRole="button" accessibilityLabel="Change hike" onPress={changeTrail} style={s.textButton}><Text style={s.link}>Change</Text></Press>}</View>;
  return (
    <Modal visible={visible} animationType={wide ? 'fade' : 'slide'} presentationStyle={wide ? 'overFullScreen' : 'pageSheet'} transparent={wide} onRequestClose={close}>
      <View style={[s.flex, wide && s.backdrop]}>
      <View style={wide ? s.sheet : s.flex}>
      <SafeAreaView style={s.safe}>
        <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={s.sheetHeader}>
            <Press onPress={close} accessibilityRole="button" style={s.textButton}><Text style={s.link}>Cancel</Text></Press>
            <Text style={s.sheetTitle}>{comparing ? 'Compare hikes' : editing ? 'Edit hike' : trail ? 'Rate this hike' : 'Log a hike'}</Text>
            {trail && !comparing ? <Press onPress={rate} disabled={!canContinue} accessibilityRole="button" accessibilityState={{ disabled: !canContinue }} style={s.textButton}><Text style={[s.link, !canContinue && s.disabled]}>{keepsRank || (sentiment && range.low === range.high) ? 'Save' : 'Next'}</Text></Press> : <View style={s.textButton} />}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.form}>
            {!trail && <TrailSearch query={query} onQuery={setQuery} hikes={hikes} onPick={setTrail} />}
            {trail && comparing && <>
              {picked}
              <Text accessibilityRole="header" style={s.question}>Which do you prefer?</Text>
              <View style={s.choices}>
                <Press accessibilityRole="button" accessibilityLabel={`I prefer ${trail.name}`} onPress={() => compare(true)} style={s.choice}><Text style={s.choiceName}>{trail.name}</Text><Text style={s.choiceHelp}>{trail.location || (editing ? 'Location not added' : 'New hike')}</Text></Press>
                <Press accessibilityRole="button" accessibilityLabel={`I prefer ${comparing.name}`} onPress={() => compare(false)} style={s.choice}><Text style={s.choiceName}>{comparing.name}</Text><Text style={s.choiceHelp}>{comparing.location ?? 'Location not added'}</Text>{comparingScore === undefined ? <Text style={s.choiceHelp}>Ranked #{hikes.indexOf(comparing) + 1}</Text> : <ScorePill score={comparingScore} sentiment={comparing.sentiment} />}</Press>
                <View style={s.or}><Text style={s.orText}>OR</Text></View>
              </View>
              <Press accessibilityRole="button" onPress={() => setBounds(null)} style={s.textButton}><Text style={s.link}>Back to rating</Text></Press>
            </>}
            {trail && !comparing && <>
              {editing ? <View style={s.card}>
                <Text style={s.fieldLabel}>Name</Text><TextInput accessibilityLabel="Hike name" value={trail.name} onChangeText={name => setTrail({ ...trail, name })} maxLength={120} style={[s.input, s.field]} />
                <Text style={s.fieldLabel}>Location</Text><TextInput accessibilityLabel="Hike location" placeholder="Optional" placeholderTextColor={colors.muted} value={trail.location ?? ''} onChangeText={location => setTrail({ ...trail, location })} maxLength={120} style={s.input} />
              </View> : picked}
              {clash && <Text accessibilityRole="alert" style={s.fieldError}>You already logged another hike with this name and place.</Text>}
              {current && !editing && <Text style={s.help}>You’ve been here before. {hikedText(visitsOf(current))}{hikedText(visitsOf(current)) && '. '}It’s ranked #{hikes.indexOf(current) + 1}, and you said “{current.sentiment}”.</Text>}
              {!isNewest && <Text style={s.help}>Your ranking follows your newest visit, so this one won’t change it. It still gets its own score.</Text>}
              <View style={s.card}><Text style={s.label}>How was it?</Text><View style={s.ratings}>{(['Loved it', 'It was okay', 'Not for me'] as const).map(value => {
                const chosen = sentiment === value;
                return <Press key={value} accessibilityRole="radio" accessibilityLabel={value} accessibilityState={{ checked: chosen }} onPress={() => setSentiment(value)} style={s.ratingOption}><View style={[s.circle, { borderColor: ratingColors[value].dark, backgroundColor: ratingColors[value][chosen ? 'dark' : 'soft'] }]}>{chosen && <Feather name="check" size={28} color={colors.white} />}</View><Text style={[s.ratingText, { color: ratingColors[value].dark }, chosen && s.chosenText]}>{value}</Text></Press>;
              })}</View>
                {keepsRank && range.low !== range.high && <Press accessibilityRole="button" accessibilityState={{ disabled: !canContinue }} disabled={!canContinue} onPress={() => narrow(range)} style={[s.textButton, s.again]}><Text style={[s.link, !canContinue && s.disabled]}>Compare again</Text></Press>}
                {current && isNewest && sentiment && !keepsRank && <Text style={[s.help, s.again]}>A new rating moves this hike, so its rank will change.</Text>}
              </View>
              <View style={s.card}><Text style={s.label}>How hard did it feel?</Text><View style={s.chips}>{difficultyLabels.map((option, i) => <Press key={option} accessibilityRole="radio" accessibilityLabel={`Difficulty: ${option}`} accessibilityState={{ checked: difficulty === i + 1 }} onPress={() => setDifficulty(i + 1)} style={[s.chip, difficulty === i + 1 && s.chosenChip]}><Text style={[s.chipText, difficulty === i + 1 && s.chosenChipText]}>{option}</Text></Press>)}</View></View>
              <PhotoPicker userId={userId} photos={photos} busy={addingPhotos} onBusy={setAddingPhotos} onAdd={addPhoto} onRemove={path => setPhotos(current => current.filter(item => item !== path))} />
              <View style={[s.card, s.details]}><Text style={s.label}>Add details (optional)</Text>
                {detailRow('date', 'Date hiked', hikedOn === today() ? 'Today' : formatDate(hikedOn))}
                {isOpen('date') && <View style={s.field}><DateField label="Date hiked" value={hikedOn} onChange={setHikedOn} style={s.input} />{!!dateError && <Text accessibilityRole="alert" style={s.fieldError}>{dateError}</Text>}</View>}
                {detailRow('size', 'Time and length', size)}
                {isOpen('size') && <>
                  <View style={[s.field, s.time]}>{(['hours', 'minutes'] as const).map(part => <View key={part} style={s.flex}><Text style={s.fieldLabel}>{part === 'hours' ? 'Hours' : 'Minutes'}</Text><TextInput accessibilityLabel={part === 'hours' ? 'Hours' : 'Minutes'} value={time[part]} onChangeText={text => setTime(current => ({ ...current, [part]: text }))} keyboardType="decimal-pad" style={s.input} maxLength={6} /></View>)}</View>
                  {duration === null && <Text accessibilityRole="alert" style={[s.fieldError, s.timeError]}>Enter a time longer than 0, using numbers.</Text>}
                  <View style={s.field}><Text style={s.fieldLabel}>Length in miles</Text><TextInput accessibilityLabel="Length in miles" value={length} onChangeText={setLength} keyboardType="decimal-pad" style={s.input} maxLength={8} />{!positive(length) && <Text accessibilityRole="alert" style={s.fieldError}>Enter a number greater than 0.</Text>}</View>
                </>}
                {detailRow('notes', 'Notes', notes.trim().split('\n')[0])}
                {isOpen('notes') && <View style={s.field}><TextInput accessibilityLabel="Hike notes" placeholder="What would you want to remember?" placeholderTextColor={colors.muted} value={notes} onChangeText={setNotes} multiline maxLength={2000} style={[s.input, s.notesInput]} textAlignVertical="top" /></View>}
              </View>
              {!clash && missing.length > 0 && <Text style={s.help}>To continue, choose {missing.join(' and ')}.</Text>}
            </>}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
      </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(32, 56, 44, 0.45)' },
  sheet: { width: '100%', maxWidth: 600, height: '100%', maxHeight: 780, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.cream },
  safe: { flex: 1, backgroundColor: colors.cream },
  flex: { flex: 1 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, paddingHorizontal: 12, paddingVertical: 8 },
  sheetTitle: { color: colors.ink, fontSize: 17, fontWeight: '600' },
  textButton: { minWidth: 64, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  link: { color: green, fontSize: 17 }, disabled: { color: colors.muted },
  form: { padding: 20, paddingBottom: 48, gap: 16 },
  card: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 16 },
  picked: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 8 }, pickedName: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: colors.ink },
  help: { fontSize: 15, lineHeight: 21, color: colors.muted },
  label: { fontSize: 17, color: colors.ink, fontWeight: '600', marginBottom: 14 },
  ratings: { flexDirection: 'row' }, ratingOption: { flex: 1, alignItems: 'center', gap: 8 },
  circle: { width: 60, height: 60, borderRadius: 30, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  ratingText: { fontSize: 15, textAlign: 'center' }, chosenText: { fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { minHeight: 48, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }, chosenChip: { backgroundColor: green, borderColor: green },
  chipText: { color: colors.ink, fontSize: 16, fontWeight: '500' }, chosenChipText: { color: colors.white, fontWeight: '600' },
  again: { marginTop: 14 },
  details: { paddingBottom: 4 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }, detailLabel: { fontSize: 16, color: colors.ink }, detailSummary: { flex: 1, textAlign: 'right', fontSize: 15, color: colors.muted },
  field: { marginBottom: 16 }, time: { flexDirection: 'row', gap: 12 }, timeError: { marginTop: -8, marginBottom: 16 }, fieldLabel: { fontSize: 15, color: colors.muted, marginBottom: 6 }, fieldError: { fontSize: 15, lineHeight: 21, color: colors.error, marginTop: 8 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 14, fontSize: 17, color: colors.ink, backgroundColor: colors.white, minHeight: 52 }, notesInput: { minHeight: 120 },
  question: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.3, color: colors.ink, textAlign: 'center', marginTop: 8 },
  choices: { flexDirection: 'row', gap: 12 },
  choice: { flex: 1, minWidth: 0, minHeight: 180, paddingVertical: 16, paddingHorizontal: 14, gap: 8, borderRadius: 14, borderWidth: 1.5, borderColor: green, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  choiceName: { fontSize: 18, lineHeight: 23, fontWeight: '600', color: colors.ink, textAlign: 'center', maxWidth: '100%' }, choiceHelp: { fontSize: 14, lineHeight: 19, color: colors.muted, textAlign: 'center' },
  or: { position: 'absolute', left: '50%', top: '50%', width: 40, height: 40, marginLeft: -20, marginTop: -20, borderRadius: 20, backgroundColor: green, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }, orText: { color: colors.white, fontSize: 13, fontWeight: '700' },
});
