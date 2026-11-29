import { describe, expect, it } from 'vitest';

import { weekRange } from './week-range.ts';

describe('weekRange (the week heading, Monday to Sunday)', () => {
  it.each([
    ['2026-12-07', 'Dec 7 – 13, 2026'],
    ['2026-11-30', 'Nov 30 – Dec 6, 2026'],
    ['2026-12-28', 'Dec 28, 2026 – Jan 3, 2027'],
  ])('names the week of %s as %s', (monday, words) => {
    expect(weekRange(monday)).toBe(words);
  });
});
