import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { activateLocale } from '@/i18n/index.ts';

import { todayInZone } from './index.ts';
import {
  formatPartialDate,
  isBeforeStart,
  parsePartialDate,
  partialDateOf,
} from './partial-date.ts';

// 1:00 AM on 18 December in Manila is still 17 December in New York (the runner's zone).
const now = new Date('2026-12-17T17:00:00.000Z');
const today = todayInZone({ timeZone: 'Asia/Manila', now });

describe('partialDateOf: what a year, an optional month and an optional day make', () => {
  it('uses the clinic’s today, whatever the computer’s zone', () => {
    expect(today).toBe('2026-12-18');
  });

  it.each([
    [{ year: '2018', month: '', day: '' }, '2018'],
    [{ year: '2018', month: '3', day: '' }, '2018-03'],
    [{ year: '2018', month: '3', day: '5' }, '2018-03-05'],
    [{ year: '2018', month: '12', day: '31' }, '2018-12-31'],
    [{ year: '1900', month: '', day: '' }, '1900'],
    [{ year: '2026', month: '12', day: '18' }, '2026-12-18'],
    [{ year: '', month: '', day: '' }, ''],
  ])('%o is sent as "%s", zero padded, with only what was entered', (parts, value) => {
    expect(partialDateOf({ ...parts, today })).toEqual({ value });
  });

  it.each([
    [{ year: '201', month: '', day: '' }, 'year'],
    [{ year: '', month: '3', day: '' }, 'year'],
    [{ year: '2018', month: '', day: '5' }, 'day-without-month'],
    [{ year: '2023', month: '2', day: '30' }, 'not-a-date'],
    [{ year: '2023', month: '2', day: '0' }, 'not-a-date'],
    [{ year: '1899', month: '', day: '' }, 'too-early'],
    [{ year: '2026', month: '12', day: '19' }, 'in-the-future'],
    [{ year: '2027', month: '', day: '' }, 'in-the-future'],
  ])('%o is refused: %s', (parts, problem) => {
    expect(partialDateOf({ ...parts, today })).toEqual({ problem });
  });

  it('accepts this month and this year, which have not ended yet', () => {
    expect(partialDateOf({ year: '2026', month: '12', day: '', today })).toEqual({
      value: '2026-12',
    });
    expect(partialDateOf({ year: '2026', month: '', day: '', today })).toEqual({ value: '2026' });
  });
});

describe('parsePartialDate and formatPartialDate', () => {
  it('reads the three shapes, and nothing else', () => {
    expect(parsePartialDate('2018')).toEqual({ year: 2018 });
    expect(parsePartialDate('2018-03')).toEqual({ year: 2018, month: 3 });
    expect(parsePartialDate('2018-03-05')).toEqual({ year: 2018, month: 3, day: 5 });
    for (const bad of ['18', '2018-3', '2018-13', '2018-02-30', '2018-03-05T00:00', '']) {
      expect(parsePartialDate(bad)).toBeNull();
    }
  });

  it('shows each as entered, never as a date and time', () => {
    expect(formatPartialDate('2018')).toBe('2018');
    expect(formatPartialDate('2018-03')).toBe('Mar 2018');
    expect(formatPartialDate('2018-03-05')).toBe('Mar 5, 2018');
  });
});

describe('isBeforeStart: an end compared with its start at the coarser precision', () => {
  it.each([
    ['2020', '2020-05', false],
    ['2020-04', '2020', false],
    ['2019', '2020-05', true],
    ['2020-04', '2020-05-10', true],
    ['2020-05', '2020-05-10', false],
    ['2020-05-09', '2020-05-10', true],
    ['2020-05-10', '2020-05-10', false],
  ])('%s before %s: %s', (date, start, before) => {
    expect(isBeforeStart({ date, start })).toBe(before);
  });
});

describe('formatPartialDate in Filipino (plans/16-filipino.md 16.0)', () => {
  beforeEach(async () => {
    await activateLocale('fil');
  });
  afterEach(async () => {
    await activateLocale('en');
  });

  it('writes the month in Filipino, as precise as it was entered', () => {
    expect(formatPartialDate('2018')).toBe('2018');
    expect(formatPartialDate('2018-12')).toBe('Dis 2018');
    expect(formatPartialDate('2018-12-05')).toBe('Dis 5, 2018');
  });
});
