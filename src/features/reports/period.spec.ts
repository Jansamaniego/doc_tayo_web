import { describe, expect, it } from 'vitest';

import { fillGaps, matchPreset, presetPeriod } from './period.ts';

describe('presetPeriod', () => {
  const today = '2026-12-21';
  it.each([
    ['last7', '2026-12-15', today],
    ['last30', '2026-11-22', today],
    ['thisMonth', '2026-12-01', today],
    ['lastMonth', '2026-11-01', '2026-11-30'],
    ['thisYear', '2026-01-01', today],
  ] as const)('%s', (preset, from, to) => {
    expect(presetPeriod({ preset, today })).toEqual({ from, to });
    expect(matchPreset({ period: { from, to }, today })).toBeDefined();
  });

  it('crosses the year for the month before January', () => {
    expect(presetPeriod({ preset: 'lastMonth', today: '2027-01-05' })).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('matches no preset for other dates', () => {
    expect(matchPreset({ period: { from: '2026-12-02', to: today }, today })).toBeUndefined();
  });
});

describe('fillGaps', () => {
  const row = (key: string) => ({ key, label: key, n: 1 });
  const zero = (key: string) => ({ key, label: key, n: 0 });

  it('adds the days with no data, in order', () => {
    expect(
      fillGaps({
        rows: [row('2026-11-30')],
        groupBy: 'day',
        from: '2026-11-29',
        to: '2026-12-01',
        zero,
      }),
    ).toEqual([zero('2026-11-29'), row('2026-11-30'), zero('2026-12-01')]);
  });

  it('adds the months with no data, across a year', () => {
    expect(
      fillGaps({
        rows: [row('2027-01')],
        groupBy: 'month',
        from: '2026-11-30',
        to: '2027-01-01',
        zero,
      }).map((r) => [r.key, r.n]),
    ).toEqual([
      ['2026-11', 0],
      ['2026-12', 0],
      ['2027-01', 1],
    ]);
  });

  it('leaves named groups as the API gave them', () => {
    const rows = [row('p1')];
    expect(
      fillGaps({ rows, groupBy: 'practitioner', from: '2026-12-01', to: '2026-12-31', zero }),
    ).toEqual(rows);
  });
});
