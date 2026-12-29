import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, Press } from './HikeScreens';
import { Hike } from './hikes';
import { insertHike, Journal, newId, NewHike, renameTrail, replaceHike, toggle } from './journal';

// Made-up reviews of real trails, best first. Their place in this list is their rank.
const sampleHikes: Hike[] = [
  { id: 'demo-skyline', name: 'Skyline Trail', location: 'Pierce, Washington', sentiment: 'Loved it', difficulty: 4, durationMinutes: 285, lengthMiles: 5.5, hikedOn: '2026-08-15', notes: 'Wildflowers the whole way up, and the mountain never left the view.' },
  { id: 'demo-snow', name: 'Snow Lake', location: 'King, Washington', sentiment: 'Loved it', difficulty: 3, durationMinutes: 240, lengthMiles: 7.2, hikedOn: '2026-07-19', notes: 'Cold swim at the top. Worth getting to the lot early.' },
  { id: 'demo-rattlesnake', name: 'Rattlesnake Ledge', location: 'King, Washington', sentiment: 'Loved it', difficulty: 2, durationMinutes: 135, lengthMiles: 4, hikedOn: '2026-10-03', notes: 'Came back on a weekday and had the ledge almost to myself.' },
  { id: 'demo-wallace', name: 'Wallace Falls', location: 'Snohomish, Washington', sentiment: 'Loved it', difficulty: 3, durationMinutes: 180, lengthMiles: 5.6, hikedOn: '2026-04-11', notes: 'Best after a week of rain.' },
  { id: 'demo-twentytwo', name: 'Lake Twentytwo', location: 'Snohomish, Washington', sentiment: 'It was okay', difficulty: 3, durationMinutes: 210, lengthMiles: 5.4, hikedOn: '2026-06-06', notes: 'Pretty lake, but the trail was mostly puddles.' },
  { id: 'demo-poo', name: 'Poo Poo Point', location: 'King, Washington', sentiment: 'It was okay', difficulty: 3, durationMinutes: 150, lengthMiles: 3.8, hikedOn: '2026-05-02', notes: 'Watching the paragliders was the best part.' },
  { id: 'demo-rattlesnake-first', name: 'Rattlesnake Ledge', location: 'King, Washington', sentiment: 'It was okay', difficulty: 2, durationMinutes: 150, lengthMiles: 4, hikedOn: '2025-08-23', notes: 'Too crowded to enjoy the view.' },
  { id: 'demo-mailbox', name: 'Mailbox Peak', location: 'King, Washington', sentiment: 'Not for me', difficulty: 5, durationMinutes: 390, lengthMiles: 9.4, hikedOn: '2026-09-12', notes: 'Fog at the top, and my knees complained for days.' },
];

// A journal for looking around without an account. It lives in memory only: nothing here reads or changes
// the hikes saved on this device or in an account.
export function useDemo() {
  const [journal, setJournal] = useState<Journal>();
  const change = (update: (current: Journal) => Journal) => setJournal(current => current && update(current));
  return {
    start: () => setJournal({ hikes: sampleHikes, saved: [], unsent: [] }),
    leave: () => setJournal(undefined),
    journal: journal && {
      hikes: journal.hikes,
      saved: journal.saved,
      addHike: (hike: NewHike, rank: number) => change(current => ({ ...current, hikes: insertHike(current.hikes, { ...hike, id: newId() }, rank) })),
      updateHike: (hike: Hike, rank?: number) => change(current => ({ ...current, hikes: replaceHike(renameTrail(current.hikes, current.hikes.find(item => item.id === hike.id) ?? hike, hike), hike, rank) })),
      toggleSaved: (id: string) => change(current => ({ ...current, saved: toggle(current.saved, id) })),
    },
  };
}

// Stays on top of every screen, so samples are never mistaken for someone's real hikes.
export function DemoBar({ onLeave }: { onLeave: () => void }) {
  return <View style={s.bar}><Text style={s.text}><Text style={s.bold}>Demo.</Text> The hikes are samples, and nothing you add is saved.</Text><Press accessibilityRole="button" onPress={onLeave} style={s.leave}><Text style={s.leaveText}>Leave demo</Text></Press></View>;
}

export function TryDemo({ onStart }: { onStart: () => void }) {
  return <View style={s.card}><Text style={s.title}>New here?</Text><Text style={s.help}>See a filled-in journal and rank a hike yourself. No account needed, and nothing is saved.</Text><Press accessibilityRole="button" onPress={onStart} style={s.start}><Text style={s.startText}>Try the demo</Text></Press></View>;
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 24, paddingVertical: 4, backgroundColor: colors.soft }, text: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.ink }, bold: { fontWeight: '700' },
  leave: { minHeight: 48, justifyContent: 'center' }, leaveText: { fontSize: 15, fontWeight: '600', color: colors.green },
  card: { padding: 20, marginBottom: 20, borderRadius: 12, backgroundColor: colors.soft }, title: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2, color: colors.ink }, help: { fontSize: 15, lineHeight: 22, color: colors.ink, marginTop: 4 },
  start: { minHeight: 48, alignSelf: 'flex-start', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 20, marginTop: 14, backgroundColor: colors.green }, startText: { fontSize: 16, fontWeight: '600', color: colors.white },
});
