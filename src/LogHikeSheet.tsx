import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, Press } from './HikeScreens';
import { DateField } from './DateField';
import { difficultyLabels, Hike, positiveNumber, today, validDate } from './hikes';
import { comparisonBounds } from './ranking';
import { hasHike, NewHike } from './journal';
import { useWide } from './Navigation';

const green = colors.green;

// The form and the comparison step. Give it a new key each time it opens so it starts empty.
export function LogHikeSheet({ visible, initialName, hikes, onSave, onClose }: { visible: boolean; initialName: string; hikes: Hike[]; onSave: (hike: NewHike, rank: number) => void; onClose: () => void }) {
  const wide = useWide();
  const [name, setName] = useState(initialName);
  const [notes, setNotes] = useState('');
  const [sentiment, setSentiment] = useState<Hike['sentiment']>();
  const [difficulty, setDifficulty] = useState(0);
  const [location, setLocation] = useState('');
  const [duration, setDuration] = useState('');
  const [length, setLength] = useState('');
  const [initialDate] = useState(() => today());
  const [hikedOn, setHikedOn] = useState(initialDate);
  const [bounds, setBounds] = useState<{ low: number; high: number } | null>(null);
  const [formError, setFormError] = useState('');
  // Another browser tab can add a hike mid-comparison, which moves the ranks. Go back to the form and compare again.
  useEffect(() => setBounds(null), [hikes]);
  function save() {
    if (!canSave) return;
    if (hasHike(hikes, name)) { setFormError('This hike is already ranked. Add a different hike to build your list.'); return; }
    narrow(comparisonBounds(hikes, sentiment));
  }
  // Each comparison halves the range. When nothing is left to compare, the hike has its rank.
  function narrow(next: { low: number; high: number }) {
    if (next.low !== next.high) { setBounds(next); return; }
    setBounds(null);
    onSave({ name: name.trim(), sentiment, difficulty, notes: notes.trim(), location: location.trim() || undefined, durationMinutes: positiveNumber(duration), lengthMiles: positiveNumber(length), hikedOn: hikedOn.trim() || undefined }, next.low);
  }
  function compare(preferNew: boolean) {
    if (!bounds) return;
    const mid = Math.floor((bounds.low + bounds.high) / 2);
    narrow(preferNew ? { low: bounds.low, high: mid } : { low: mid + 1, high: bounds.high });
  }
  function close() {
    if (name !== initialName || notes.trim() || sentiment || difficulty || location.trim() || duration.trim() || length.trim() || hikedOn !== initialDate) {
      if (Platform.OS === 'web') {
        if (window.confirm('Discard this hike? Your changes haven’t been saved.')) onClose();
        return;
      }
      Alert.alert('Discard this hike?', 'Your changes haven’t been saved.', [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: onClose },
      ]);
    } else onClose();
  }
  const positive = (value: string) => !value.trim() || positiveNumber(value) !== undefined;
  const dateError = !hikedOn.trim() ? '' : !validDate(hikedOn) ? 'Enter a full date, or clear it.' : hikedOn.trim() > today() ? 'Choose today or an earlier date.' : '';
  const missing = [!name.trim() && 'a hike name', !sentiment && 'how it went', !difficulty && 'the difficulty'].filter(Boolean);
  const canSave = Boolean(!missing.length && positive(duration) && positive(length) && !dateError);
  return (
    <Modal visible={visible} animationType={wide ? 'fade' : 'slide'} presentationStyle={wide ? 'overFullScreen' : 'pageSheet'} transparent={wide} onRequestClose={close}>
      <View style={[s.flex, wide && s.backdrop]}>
      <View style={wide ? s.card : s.flex}>
      <SafeAreaView style={s.safe}>
        <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={s.sheetHeader}>
            <Press onPress={close} accessibilityRole="button" style={s.textButton}><Text style={s.link}>Cancel</Text></Press>
            <Text style={s.sheetTitle}>{bounds ? 'Compare hikes' : 'Log a hike'}</Text>
            <Press onPress={save} disabled={!canSave || !!bounds} accessibilityRole="button" accessibilityState={{ disabled: !canSave || !!bounds }} style={s.textButton}><Text style={[s.link, (!canSave || !!bounds) && s.disabled]}>Save</Text></Press>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.form}>
{bounds ? <View style={{ gap: 20 }}><Text style={s.title}>Which hike did you enjoy more?</Text><Text style={s.subtitle}>Think about the whole experience.</Text><Press accessibilityRole="button" accessibilityLabel={`I enjoyed ${name.trim()} more`} onPress={() => compare(true)} style={s.choiceCard}><Text style={s.choiceMeta}>New hike</Text><Text style={s.choiceName}>{name.trim()}</Text></Press><Text style={s.or}>or</Text><Press accessibilityRole="button" accessibilityLabel={`I enjoyed ${hikes[Math.floor((bounds.low + bounds.high) / 2)].name} more`} onPress={() => compare(false)} style={s.choiceCard}><Text style={s.choiceMeta}>Ranked #{Math.floor((bounds.low + bounds.high) / 2) + 1}</Text><Text style={s.choiceName}>{hikes[Math.floor((bounds.low + bounds.high) / 2)].name}</Text></Press><Press accessibilityRole="button" onPress={() => setBounds(null)} style={s.textButton}><Text style={s.link}>Back to details</Text></Press></View> : <>
            {missing.length > 0 && <Text style={[s.subtitle, { marginTop: 0, marginBottom: 20 }]}>To save, add {missing.join(', ').replace(/, ([^,]*)$/, ' and $1')}.</Text>}
            <Text style={s.label}>Hike name</Text>
            <TextInput accessibilityLabel="Hike name" placeholder="e.g. Mount Tammany" placeholderTextColor={colors.muted} value={name} onChangeText={value => { setName(value); setFormError(''); }} maxLength={120} style={s.input} autoCapitalize="words" />{!!formError && <Text accessibilityRole="alert" style={s.fieldError}>{formError}</Text>}
            <Text style={[s.label, { marginTop: 24 }]}>How was the hike?</Text><View style={{ gap: 8 }}>{(['Loved it', 'It was okay', 'Not for me'] as const).map(value => <Press key={value} accessibilityRole="radio" accessibilityState={{ checked: sentiment === value }} onPress={() => setSentiment(value)} style={[s.input, s.option, sentiment === value && { backgroundColor: colors.soft, borderColor: green }]}><Text style={s.link}>{value}</Text>{sentiment === value && <Feather name="check" size={20} color={green} />}</Press>)}</View><Text style={s.subtitle}>Compare with past hikes. Scores unlock after seven ranked hikes.</Text>
            <Rating label="Difficulty" description="How hard did it feel to you?" value={difficulty} onChange={setDifficulty} />
            <View style={{ marginBottom: 20 }}><Text style={s.label}>Date hiked (optional)</Text><DateField label="Date hiked" value={hikedOn} onChange={setHikedOn} style={s.input} />{!!dateError && <Text accessibilityRole="alert" style={s.fieldError}>{dateError}</Text>}</View>
            {[{ label: 'Location', value: location, change: setLocation, numeric: false }, { label: 'Duration in minutes', value: duration, change: setDuration, numeric: true }, { label: 'Length in miles', value: length, change: setLength, numeric: true }].map(field => <View key={field.label} style={{ marginBottom: 20 }}><Text style={s.label}>{field.label} (optional)</Text><TextInput accessibilityLabel={field.label} value={field.value} onChangeText={field.change} keyboardType={field.numeric ? 'decimal-pad' : 'default'} style={s.input} maxLength={field.numeric ? 8 : 120} />{field.numeric && !positive(field.value) && <Text accessibilityRole="alert" style={s.fieldError}>Enter a number greater than 0.</Text>}</View>)}<Text style={s.label}>Notes <Text style={s.optional}>(optional)</Text></Text>
            <TextInput accessibilityLabel="Hike notes" placeholder="What would you want to remember?" placeholderTextColor={colors.muted} value={notes} onChangeText={setNotes} multiline maxLength={2000} style={[s.input, s.notesInput]} textAlignVertical="top" />
            </>}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
      </View>
      </View>
    </Modal>
  );
}

function Rating({ label, description, value, onChange }: { label: string; description: string; value: number; onChange: (value: number) => void }) {
  return <View style={s.rating}>
    <Text style={s.label}>{label}</Text><Text style={s.ratingHelp}>{description}</Text>
    <View style={s.ratingOptions}>{difficultyLabels.map((option, i) => <Press key={option} accessibilityRole="radio" accessibilityLabel={`${label}: ${option}`} accessibilityState={{ checked: value === i + 1 }} onPress={() => onChange(i + 1)} style={[s.ratingButton, value === i + 1 && s.selectedRating]}><Text style={[s.ratingNumber, value === i + 1 && s.primaryText]}>{option}</Text></Press>)}</View>
  </View>;
}

const s = StyleSheet.create({
  backdrop: { alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(32, 56, 44, 0.45)' },
  card: { width: '100%', maxWidth: 600, height: '100%', maxHeight: 780, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.cream },
  safe: { flex: 1, backgroundColor: colors.cream },
  flex: { flex: 1 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.4, color: colors.ink },
  subtitle: { fontSize: 16, lineHeight: 23, color: colors.muted, marginTop: 7 },
  choiceCard: { minHeight: 88, padding: 20, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, justifyContent: 'center', gap: 4 },
  choiceMeta: { fontSize: 13, color: colors.muted },
  choiceName: { fontSize: 20, lineHeight: 25, fontWeight: '600', color: colors.ink },
  or: { textAlign: 'center', fontSize: 15, color: colors.muted, marginVertical: -8 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  primaryText: { fontSize: 16, fontWeight: '600', color: colors.white, textAlign: 'center' },
  fieldError: { fontSize: 15, lineHeight: 21, color: colors.error, marginTop: 8 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, paddingHorizontal: 12, paddingVertical: 8 },
  textButton: { minWidth: 64, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  link: { color: green, fontSize: 17 },
  disabled: { color: colors.muted },
  sheetTitle: { color: colors.ink, fontSize: 17, fontWeight: '600' },
  form: { padding: 24, paddingBottom: 48 },
  label: { fontSize: 17, color: colors.ink, fontWeight: '600', marginBottom: 10 },
  optional: { fontWeight: '400', color: colors.muted, fontSize: 15 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 14, fontSize: 17, color: colors.ink, backgroundColor: colors.white, minHeight: 52 },
  notesInput: { minHeight: 120 },
  rating: { marginVertical: 28 },
  ratingHelp: { color: colors.muted, fontSize: 14, marginBottom: 14 },
  ratingOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  ratingButton: { minHeight: 48, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  selectedRating: { backgroundColor: green, borderColor: green },
  ratingNumber: { color: colors.ink, fontSize: 17, fontWeight: '500' },
});
