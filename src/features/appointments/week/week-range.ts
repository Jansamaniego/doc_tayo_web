import { addDays, formatPlainDate, parsePlainDate } from '@/lib/datetime/plain-date.ts';

const withoutYear = (words: string): string => words.replace(/, \d{4}$/, '');

/** "Dec 7 – 13, 2026": the week that starts on `monday`, naming a month or year only where needed. */
export function weekRange(monday: string): string {
  const sunday = addDays({ date: monday, days: 6 });
  const first = parsePlainDate(monday);
  const last = parsePlainDate(sunday);
  if (!first || !last) throw new RangeError(`Not a valid date: ${monday}`);
  const start = formatPlainDate({ date: monday, style: 'medium' });
  const end = formatPlainDate({ date: sunday, style: 'medium' });
  if (first.year !== last.year) return `${start} – ${end}`;
  if (first.month !== last.month) return `${withoutYear(start)} – ${end}`;
  return `${withoutYear(start)} – ${last.day}, ${last.year}`;
}
