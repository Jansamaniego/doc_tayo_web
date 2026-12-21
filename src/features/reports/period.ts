import { addDays, parsePlainDate, toPlainDate } from '@/lib/datetime/plain-date.ts';

import type { GroupBy } from './report-search.ts';

export interface Period {
  from: string;
  to: string;
}

/** In the order a period is matched back to its name. */
export const PRESETS = ['thisMonth', 'last7', 'last30', 'lastMonth', 'thisYear'] as const;
export type Preset = (typeof PRESETS)[number];

const firstOfMonth = (date: string): string => `${date.slice(0, 7)}-01`;

/** The calendar days a quick choice means on `today`, the clinic's day. */
export function presetPeriod({ preset, today }: { preset: Preset; today: string }): Period {
  switch (preset) {
    case 'last7':
      return { from: addDays({ date: today, days: -6 }), to: today };
    case 'last30':
      return { from: addDays({ date: today, days: -29 }), to: today };
    case 'thisMonth':
      return { from: firstOfMonth(today), to: today };
    case 'lastMonth': {
      const to = addDays({ date: firstOfMonth(today), days: -1 });
      return { from: firstOfMonth(to), to };
    }
    case 'thisYear':
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
  }
}

export function matchPreset({
  period,
  today,
}: {
  period: Period;
  today: string;
}): Preset | undefined {
  return PRESETS.find((preset) => {
    const { from, to } = presetPeriod({ preset, today });
    return from === period.from && to === period.to;
  });
}

function daysBetween({ from, to }: Period): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays({ date: day, days: 1 })) days.push(day);
  return days;
}

function monthsBetween({ from, to }: Period): string[] {
  const start = parsePlainDate(from);
  if (!start) return [];
  const months: string[] = [];
  let { year, month } = start;
  for (;;) {
    const key = toPlainDate({ year, month, day: 1 }).slice(0, 7);
    if (key > to.slice(0, 7)) return months;
    months.push(key);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
}

/** The API answers only the days or months with data: the others are added as zeros (OP-6). */
export function fillGaps<Row extends { key: string | null }>({
  rows,
  groupBy,
  from,
  to,
  zero,
}: Period & { rows: Row[]; groupBy: GroupBy; zero: (key: string) => Row }): Row[] {
  if (groupBy !== 'day' && groupBy !== 'month') return rows;
  const known = new Map(rows.map((row) => [row.key, row]));
  const keys = groupBy === 'day' ? daysBetween({ from, to }) : monthsBetween({ from, to });
  return keys.map((key) => known.get(key) ?? zero(key));
}
