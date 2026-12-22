import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { activateLocale } from '@/i18n/index.ts';

import {
  addDays,
  ageOn,
  comparePlainDates,
  daysInMonth,
  formatPlainDate,
  formatPlainDateRange,
  formatPlainMonth,
  localDateToPlainDate,
  parsePlainDate,
  plainDateToLocalDate,
  startOfWeek,
  toPlainDate,
} from './plain-date.ts';

// A plain date is a calendar day with no time and no time zone ("2026-11-21"): what a person types
// into a date field. These specs run in New York and in Manila: nothing may depend on either.
describe('parsePlainDate', () => {
  it('parses a real calendar date', () => {
    expect(parsePlainDate('2026-11-21')).toEqual({ year: 2026, month: 11, day: 21 });
  });

  it('knows leap years', () => {
    expect(parsePlainDate('2024-02-29')).not.toBeNull();
    expect(parsePlainDate('2026-02-29')).toBeNull();
    expect(parsePlainDate('1900-02-29')).toBeNull();
    expect(parsePlainDate('2000-02-29')).not.toBeNull();
  });

  it.each([
    '',
    '2026-2-3',
    '21/11/2026',
    '2026-13-01',
    '2026-00-10',
    '2026-04-31',
    '2026-11-00',
    'abcd-ef-gh',
    '2026-11-21T00:00',
  ])('rejects "%s"', (value) => {
    expect(parsePlainDate(value)).toBeNull();
  });
});

describe('toPlainDate / daysInMonth', () => {
  it('pads to YYYY-MM-DD', () => {
    expect(toPlainDate({ year: 2026, month: 3, day: 8 })).toBe('2026-03-08');
    expect(toPlainDate({ year: 987, month: 1, day: 2 })).toBe('0987-01-02');
  });

  it('counts the days of a month', () => {
    expect(daysInMonth({ year: 2026, month: 2 })).toBe(28);
    expect(daysInMonth({ year: 2024, month: 2 })).toBe(29);
    expect(daysInMonth({ year: 2026, month: 12 })).toBe(31);
    expect(daysInMonth({ year: 2026, month: 4 })).toBe(30);
  });
});

describe('comparePlainDates', () => {
  it('orders by calendar day', () => {
    expect(comparePlainDates('2026-01-01', '2026-01-02')).toBeLessThan(0);
    expect(comparePlainDates('2026-12-31', '2026-01-02')).toBeGreaterThan(0);
    expect(comparePlainDates('2026-05-05', '2026-05-05')).toBe(0);
  });
});

describe('formatPlainDate', () => {
  it('writes the month out, never an ambiguous number', () => {
    expect(formatPlainDate({ date: '2026-11-21', style: 'medium' })).toBe('Nov 21, 2026');
    expect(formatPlainDate({ date: '2026-11-21', style: 'weekday' })).toBe('Sat, Nov 21, 2026');
  });

  it('shows the same day whatever the computer time zone (edge: the first and last day of a year)', () => {
    expect(formatPlainDate({ date: '2026-01-01', style: 'medium' })).toBe('Jan 1, 2026');
    expect(formatPlainDate({ date: '2026-12-31', style: 'medium' })).toBe('Dec 31, 2026');
  });

  it('rejects an invalid date', () => {
    expect(() => formatPlainDate({ date: '2026-02-30', style: 'medium' })).toThrow();
  });
});

describe('plainDateToLocalDate / localDateToPlainDate (for the calendar widget)', () => {
  it.each(['2026-03-08', '2026-11-01', '2026-01-01', '2026-12-31', '2024-02-29', '2026-03-29'])(
    'round-trips %s without shifting the day (daylight-saving edges included)',
    (value) => {
      expect(localDateToPlainDate(plainDateToLocalDate(value))).toBe(value);
    },
  );

  it('uses the local calendar day as a container, never a UTC conversion', () => {
    const date = plainDateToLocalDate('2026-11-21');
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 10, 21]);
  });
});

describe('ageOn (from plain dates only: no time zone is involved)', () => {
  const age = (birthDate: string, today: string) => ageOn({ birthDate, today });

  it('counts years from 2 years old, changing on the birthday', () => {
    expect(age('1985-03-14', '2026-03-13')).toEqual({ unit: 'years', value: 40 });
    expect(age('1985-03-14', '2026-03-14')).toEqual({ unit: 'years', value: 41 });
    expect(age('1985-03-14', '2026-03-15')).toEqual({ unit: 'years', value: 41 });
  });

  it('counts months under 2 years, changing on the day of the month', () => {
    expect(age('2026-01-15', '2026-01-15')).toEqual({ unit: 'months', value: 0 });
    expect(age('2026-01-15', '2026-02-14')).toEqual({ unit: 'months', value: 0 });
    expect(age('2026-01-15', '2026-02-15')).toEqual({ unit: 'months', value: 1 });
    expect(age('2025-01-15', '2027-01-14')).toEqual({ unit: 'months', value: 23 });
    expect(age('2025-01-15', '2027-01-15')).toEqual({ unit: 'years', value: 2 });
  });

  it('gives a person born on 29 February their birthday on 1 March in a common year', () => {
    expect(age('2020-02-29', '2025-02-28')).toEqual({ unit: 'years', value: 4 });
    expect(age('2020-02-29', '2025-03-01')).toEqual({ unit: 'years', value: 5 });
    expect(age('2020-02-29', '2024-02-29')).toEqual({ unit: 'years', value: 4 });
  });

  it('is 0 months for a birth date after today (the API accepts tomorrow)', () => {
    expect(age('2026-01-16', '2026-01-15')).toEqual({ unit: 'months', value: 0 });
  });

  it.each(['', '2020-02-30', '15/01/2020'])('refuses %j as a date', (bad) => {
    expect(() => age(bad, '2026-01-15')).toThrow(RangeError);
    expect(() => age('2020-01-15', bad)).toThrow(RangeError);
  });
});

describe('addDays', () => {
  it.each([
    ['2026-12-07', 1, '2026-12-08'],
    ['2026-12-07', -1, '2026-12-06'],
    ['2026-12-07', 0, '2026-12-07'],
    ['2026-11-30', 1, '2026-12-01'],
    ['2026-12-01', -1, '2026-11-30'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2027-01-01', -1, '2026-12-31'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2028-03-01', -1, '2028-02-29'],
    ['2026-02-28', 1, '2026-03-01'],
    // Days on which New York (the runner) changes its clocks.
    ['2026-03-07', 1, '2026-03-08'],
    ['2026-10-31', 2, '2026-11-02'],
    ['2026-12-07', 366, '2027-12-08'],
  ])('%s %i days is %s', (date, days, expected) => {
    expect(addDays({ date, days })).toBe(expected);
  });

  it('refuses a date that is not real, and part of a day', () => {
    expect(() => addDays({ date: '2026-02-30', days: 1 })).toThrow(RangeError);
    expect(() => addDays({ date: '2026-12-07', days: 1.5 })).toThrow(RangeError);
  });
});

describe('startOfWeek (a week starts on Monday)', () => {
  // 7 to 13 December 2026 is Monday to Sunday.
  it.each([
    '2026-12-07',
    '2026-12-08',
    '2026-12-09',
    '2026-12-10',
    '2026-12-11',
    '2026-12-12',
    '2026-12-13',
  ])('%s belongs to the week of 7 December', (date) => {
    expect(startOfWeek(date)).toBe('2026-12-07');
  });

  it('crosses a month and a year', () => {
    expect(startOfWeek('2027-01-03')).toBe('2026-12-28');
    expect(startOfWeek('2026-12-06')).toBe('2026-11-30');
  });

  it('refuses a date that is not real', () => {
    expect(() => startOfWeek('2026-13-01')).toThrow(RangeError);
  });
});

describe('formatPlainMonth', () => {
  it('writes the month and year, and refuses anything else', () => {
    expect(formatPlainMonth('2027-01')).toBe('Jan 2027');
    expect(() => formatPlainMonth('2027-13')).toThrow(RangeError);
  });
});

describe('formatPlainDateRange', () => {
  // Intl puts thin spaces around the dash.
  it('writes the month and year once when both days share them', () => {
    expect(formatPlainDateRange({ from: '2026-12-01', to: '2026-12-21' })).toBe(
      'Dec 1\u2009–\u200921, 2026',
    );
  });

  it('names both months, or both years, when they differ', () => {
    expect(formatPlainDateRange({ from: '2026-11-25', to: '2026-12-21' })).toBe(
      'Nov 25\u2009–\u2009Dec 21, 2026',
    );
    expect(formatPlainDateRange({ from: '2025-12-25', to: '2026-01-02' })).toBe(
      'Dec 25, 2025\u2009–\u2009Jan 2, 2026',
    );
  });

  it('writes one day once', () => {
    expect(formatPlainDateRange({ from: '2026-12-21', to: '2026-12-21' })).toBe('Dec 21, 2026');
  });

  it('refuses a date that is not real', () => {
    expect(() => formatPlainDateRange({ from: '2026-02-30', to: '2026-03-01' })).toThrow(
      RangeError,
    );
  });
});

describe('in Filipino (plans/16-filipino.md 16.0)', () => {
  beforeEach(async () => {
    await activateLocale('fil');
  });
  afterEach(async () => {
    await activateLocale('en');
  });

  it('writes a date, a range and a month with Filipino month names', () => {
    expect(formatPlainDate({ date: '2026-12-22', style: 'medium' })).toBe('Dis 22, 2026');
    expect(formatPlainDate({ date: '2026-12-22', style: 'weekday' })).toBe('Mar, Dis 22, 2026');
    expect(formatPlainDateRange({ from: '2026-12-01', to: '2026-12-21' })).toBe('Dis 1–21, 2026');
    expect(formatPlainMonth('2026-11')).toBe('Nob 2026');
  });
});
