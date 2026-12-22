// A partial date is what a patient remembers: a year, a month of a year, or a day ("2018",
// "2018-03", "2018-03-05"). Like a plain date it has no time and no time zone; it is never turned
// into a date and time. The clinical summary uses it for onsets, starts and ends (backend 5.4a).

import { daysInMonth, formatPlainDate } from './plain-date.ts';
import { intlLocale } from '@/i18n/locale.ts';

/** The earliest year the API accepts. */
export const MIN_PARTIAL_YEAR = 1900;

export interface PartialDateParts {
  year: number;
  month?: number;
  day?: number;
}

export type PartialDateProblem =
  'year' | 'day-without-month' | 'not-a-date' | 'too-early' | 'in-the-future';

const pad = (value: number, length = 2): string => String(value).padStart(length, '0');

/** Strict `YYYY`, `YYYY-MM` or `YYYY-MM-DD` that exists in the calendar, or null. */
export function parsePartialDate(value: string): PartialDateParts | null {
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  if (match[2] === undefined) return { year };
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  if (match[3] === undefined) return { year, month };
  const day = Number(match[3]);
  if (day < 1 || day > daysInMonth({ year, month })) return null;
  return { year, month, day };
}

/**
 * What a year, an optional month (`'1'` to `'12'`, or '') and an optional day typed in a form make:
 * the value to send (zero padded, only what was entered; '' when all are empty), or why it cannot be.
 * `today` is today in the clinic's zone (`YYYY-MM-DD`): a date may not be after it.
 */
export function partialDateOf({
  year,
  month,
  day,
  today,
}: {
  year: string;
  month: string;
  day: string;
  today: string;
}): { value: string } | { problem: PartialDateProblem } {
  if (year === '' && month === '' && day === '') return { value: '' };
  if (!/^\d{4}$/.test(year)) return { problem: 'year' };
  if (day !== '' && month === '') return { problem: 'day-without-month' };
  const value =
    year +
    (month === '' ? '' : `-${pad(Number(month))}`) +
    (day === '' ? '' : `-${pad(Number(day))}`);
  if (!/^\d{1,2}$/.test(day || '1') || !parsePartialDate(value)) return { problem: 'not-a-date' };
  if (Number(year) < MIN_PARTIAL_YEAR) return { problem: 'too-early' };
  // Compared at its own precision: this month or this year has not ended yet.
  if (value > today.slice(0, value.length)) return { problem: 'in-the-future' };
  return { value };
}

/** "2018", "Mar 2018" or "Mar 5, 2018": as precise as it was entered. */
export function formatPartialDate(value: string): string {
  const parts = parsePartialDate(value);
  if (!parts) throw new RangeError(`Not a partial date: ${value}`);
  if (parts.month === undefined) return String(parts.year);
  if (parts.day === undefined) {
    // UTC is only a container here, so the month cannot shift with the computer's zone.
    return new Intl.DateTimeFormat(intlLocale(), {
      timeZone: 'UTC',
      year: 'numeric',
      month: 'short',
    }).format(new Date(Date.UTC(parts.year, parts.month - 1, 1)));
  }
  return formatPlainDate({ date: value, style: 'medium' });
}

/**
 * Whether an end (`date`) is before its start, compared at the coarser of the two precisions, as the
 * API does: `2020` is not before `2020-05`.
 */
export function isBeforeStart({ date, start }: { date: string; start: string }): boolean {
  const length = Math.min(date.length, start.length);
  return date.slice(0, length) < start.slice(0, length);
}
