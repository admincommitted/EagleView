const twoDigits = (value: number) => String(value).padStart(2, '0');

/** A day as the server keeps it: 2026-12-28. */
export const isoDay = (year: number, month: number, day: number) =>
  `${String(year).padStart(4, '0')}-${twoDigits(month + 1)}-${twoDigits(day)}`;

export function todayIso() {
  const now = new Date();
  return isoDay(now.getFullYear(), now.getMonth(), now.getDate());
}

export function monthStartIso() {
  const now = new Date();
  return isoDay(now.getFullYear(), now.getMonth(), 1);
}

/** 2026-12-28 as { year: 2026, month: 11, day: 28 }: month counts from 0, as in Date. */
export function partsOf(iso: string) {
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
  return { year, month: month - 1, day };
}

/** The days of a month in weeks from Monday; null = the place of another month's day. */
export function weeksOf(year: number, month: number) {
  const emptyPlaces = (new Date(year, month, 1).getDay() + 6) % 7;
  const dayCount = new Date(year, month + 1, 0).getDate();
  const places = [...Array<null>(emptyPlaces).fill(null), ...Array.from({ length: dayCount }, (_, index) => index + 1)];
  while (places.length % 7 > 0) places.push(null);
  return Array.from({ length: places.length / 7 }, (_, week) => places.slice(week * 7, week * 7 + 7));
}

/** How long ago, in the words of the web: 5 min ago, 3 h ago, 2 d ago. */
export function timeAgo(value: string) {
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (Number.isNaN(minutes)) return '';
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return `${Math.round(minutes / (24 * 60))} d ago`;
}
