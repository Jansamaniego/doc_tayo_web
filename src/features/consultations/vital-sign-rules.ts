import { t } from '@lingui/core/macro';

import type { components } from '@/api/schema';
import { fromClinicDateTime, todayInZone } from '@/lib/datetime/index.ts';

export type Measurements = Omit<components['schemas']['RecordVitalSignsDto'], 'measuredAt'>;
export type VitalSignField = keyof Measurements;
/** What was typed in each field. */
export type VitalSignsText = Record<VitalSignField, string>;

export const EMPTY_VITAL_SIGNS: VitalSignsText = {
  systolicMmhg: '',
  diastolicMmhg: '',
  heartRateBpm: '',
  respiratoryRate: '',
  temperatureC: '',
  oxygenSaturationPct: '',
  weightKg: '',
  heightCm: '',
};

/** The most sets one consultation may have (the API answers `409 CONFLICT` after it). */
export const MAX_VITAL_SIGN_SETS = 20;

interface Rule {
  decimals: 0 | 1 | 2;
  min: number;
  max: number;
  range: () => string;
}

// The API's limits (docs/consultations-integration.md, part B): they catch typing errors, not
// unusual patients.
const RULES: Record<VitalSignField, Rule> = {
  systolicMmhg: { decimals: 0, min: 40, max: 300, range: () => t`Enter 40 to 300 mmHg.` },
  diastolicMmhg: { decimals: 0, min: 20, max: 200, range: () => t`Enter 20 to 200 mmHg.` },
  heartRateBpm: {
    decimals: 0,
    min: 20,
    max: 250,
    range: () => t`Enter 20 to 250 beats per minute.`,
  },
  respiratoryRate: {
    decimals: 0,
    min: 4,
    max: 80,
    range: () => t`Enter 4 to 80 breaths per minute.`,
  },
  temperatureC: { decimals: 1, min: 30, max: 45, range: () => t`Enter 30.0 to 45.0 °C.` },
  oxygenSaturationPct: { decimals: 0, min: 50, max: 100, range: () => t`Enter 50 to 100%.` },
  weightKg: { decimals: 2, min: 0.3, max: 400, range: () => t`Enter 0.3 to 400 kg.` },
  heightCm: { decimals: 1, min: 20, max: 260, range: () => t`Enter 20 to 260 cm.` },
};

const FIELDS = Object.keys(RULES) as VitalSignField[];

/** The problem with one typed value, or undefined. Digits only: no sign, exponent or comma. */
function problemOf(field: VitalSignField, text: string): string | undefined {
  const rule = RULES[field];
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) {
    return rule.decimals === 0 ? t`Enter a whole number.` : t`Enter a number, for example 37.2.`;
  }
  const decimals = match[2]?.length ?? 0;
  if (decimals > rule.decimals) {
    if (rule.decimals === 0) return t`Enter a whole number.`;
    if (field === 'weightKg') return t`Use at most two decimals, for example 68.45.`;
    if (field === 'heightCm') return t`Use at most one decimal, for example 170.5.`;
    return t`Use at most one decimal, for example 37.2.`;
  }
  // Compared, never computed with: the typed decimal and the limit are the same double either way.
  const value = Number(text);
  if (value < rule.min || value > rule.max) return rule.range();
  return undefined;
}

export interface VitalSignsProblem {
  field: VitalSignField | 'measurements';
  message: string;
}

/** Everything wrong with a typed set, in the order of the form. */
export function vitalSignsProblems(typed: VitalSignsText): VitalSignsProblem[] {
  const text = (field: VitalSignField): string => typed[field].trim();
  if (FIELDS.every((field) => text(field) === '')) {
    return [{ field: 'measurements', message: t`Enter at least one measurement.` }];
  }
  const found = new Map<VitalSignField, string>();
  for (const field of FIELDS) {
    const problem = text(field) === '' ? undefined : problemOf(field, text(field));
    if (problem) found.set(field, problem);
  }
  const systolic = text('systolicMmhg');
  const diastolic = text('diastolicMmhg');
  if ((systolic === '') !== (diastolic === '')) {
    found.set(
      systolic === '' ? 'systolicMmhg' : 'diastolicMmhg',
      t`Enter both blood pressure numbers, or neither.`,
    );
  } else if (
    systolic !== '' &&
    !found.has('systolicMmhg') &&
    !found.has('diastolicMmhg') &&
    Number(systolic) <= Number(diastolic)
  ) {
    found.set('systolicMmhg', t`The systolic number must be higher than the diastolic.`);
  }
  return FIELDS.filter((field) => found.has(field)).map((field) => ({
    field,
    message: found.get(field) ?? '',
  }));
}

/**
 * The measurements to send, once `vitalSignsProblems` finds nothing: only what was measured, as JSON
 * numbers. `Number('37.2')` is the double that prints as 37.2, so the decimals arrive as typed.
 */
export function toMeasurements(typed: VitalSignsText): Measurements {
  const measurements: Measurements = {};
  for (const field of FIELDS) {
    const text = typed[field].trim();
    if (text !== '') measurements[field] = Number(text);
  }
  return measurements;
}

/** An earlier time today in the branch's zone, as the API wants it, or why it cannot be. */
export function measuredAtFor({
  time,
  timeZone,
  now = new Date(),
}: {
  /** `HH:mm`, or '' while not chosen. */
  time: string;
  timeZone: string;
  now?: Date;
}): { iso: string } | { problem: string } {
  if (time === '') return { problem: t`Choose the time it was measured.` };
  const iso = fromClinicDateTime({ date: todayInZone({ timeZone, now }), time, timeZone });
  if (new Date(iso).getTime() > now.getTime()) {
    return { problem: t`This time has not come yet. Choose an earlier time.` };
  }
  return { iso };
}
