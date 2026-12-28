export type Hike = {
  id: string;
  name: string;
  difficulty: number;
  notes: string;
  location?: string;
  photo?: string; // A sample's scenery, from the web.
  photos?: string[]; // Places in the account's photo storage.
  durationMinutes?: number;
  lengthMiles?: number;
  hikedOn?: string; // YYYY-MM-DD, with no time, so it never shifts between time zones
  sentiment?: 'Loved it' | 'It was okay' | 'Not for me';
  rankOrder?: number; // Place among an account's hikes with the same rating. Hikes kept only on this device have none.
};

export type FriendReview = Hike & { author: string; initials: string; when: string; score: number };

export const difficultyLabels = ['Easy', 'Fairly easy', 'Moderate', 'Hard', 'Very hard'];

// Fictional reviews for exploring the frontend. Photos are illustrative scenery,
// not verified photographs of the named trails. No live friend or trail data.
export const friendReviews: FriendReview[] = [
  {
    id: 'sample-tammany', name: 'Mount Tammany', location: 'New Jersey',
    author: 'Maya Chen', initials: 'MC', when: 'Yesterday', sentiment: 'Loved it', score: 9.1, difficulty: 4,
    notes: 'Steep right from the start, but the view made the climb worth it. I’d go early next time and leave more time at the top.',
    photo: 'https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'sample-breakneck', name: 'Breakneck Ridge', location: 'New York',
    author: 'Alex Rivera', initials: 'AR', when: '2 days ago', sentiment: 'Loved it', score: 8.3, difficulty: 5,
    notes: 'The scramble was my favorite part. More hands-on climbing than I expected; my legs definitely felt it the next day.',
    photo: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'sample-lake', name: 'Lake Minnewaska', location: 'New York',
    author: 'Sam Patel', initials: 'SP', when: '3 days ago', sentiment: 'Loved it', score: 8.7, difficulty: 2,
    notes: 'A slower day by the water. This is the one I’d pick when I want a long catch-up with a friend instead of a tough climb.',
    photo: 'https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1200&q=80',
  },
];

// Reads a typed distance or duration. Accepts 3.5 and 3,5, since some phone keyboards only offer a comma.
// Returns undefined for anything else, including 1,000, which could mean one or one thousand.
export function positiveNumber(text: string): number | undefined {
  const value = text.trim();
  if (!/^(\d+\.?\d*|\.\d+|\d*,\d{1,2})$/.test(value)) return undefined;
  const number = Number(value.replace(',', '.'));
  return number > 0 ? number : undefined;
}

// Durations are stored in minutes, and typed and shown as hours and minutes.
export function splitMinutes(total: number) {
  const rounded = Math.round(total * 100) / 100;
  const hours = Math.floor(rounded / 60);
  return { hours, minutes: Math.round((rounded - hours * 60) * 100) / 100 };
}
export function formatDuration(total: number) {
  const { hours, minutes } = splitMinutes(total);
  return [hours > 0 && `${hours} hr`, (minutes > 0 || !hours) && `${minutes} min`].filter(Boolean).join(' ');
}
// Either box can stay empty. Returns undefined for no time at all, and null for something that isn't a time.
export function readDuration(hours: string, minutes: string): number | undefined | null {
  if (!hours.trim() && !minutes.trim()) return undefined;
  const [h, m] = [hours, minutes].map(text => /^\s*0*\s*$/.test(text) ? 0 : positiveNumber(text));
  return h === undefined || m === undefined || h + m === 0 ? null : h * 60 + m;
}

// Today on this person's calendar. toISOString would give tomorrow's date on a US evening.
export function today(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}

function dateParts(text: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  if (!match) return undefined;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  // JavaScript turns February 30 into March 2, so check that nothing moved.
  return year >= 1900 && date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
}

export const validDate = (text: string) => dateParts(text) !== undefined;
export const formatDate = (text: string) => dateParts(text)?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) ?? '';
// "today", "yesterday", "3 days ago", then the date, on this person's calendar.
export function loggedText(time: string, now = new Date()) {
  const day = today(new Date(time));
  const days = Math.round((dateParts(today(now))!.getTime() - dateParts(day)!.getTime()) / 86400000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 7 ? `${days} days ago` : formatDate(day);
}
// "Hiked Mar 1, 2026", or "Hiked 2 times · Dec 26, 2026 · Mar 1, 2026". A visit without a date only counts.
export function hikedText(visits: Hike[]) {
  const dates = visits.flatMap(visit => visit.hikedOn ? formatDate(visit.hikedOn) : []);
  return visits.length > 1 ? [`Hiked ${visits.length} times`, ...dates].join(' · ') : dates.length ? `Hiked ${dates[0]}` : '';
}
