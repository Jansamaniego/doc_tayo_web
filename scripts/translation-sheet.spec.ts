import { describe, expect, it } from 'vitest';

import type { SourceEntry } from './translation-check.ts';
import {
  applyTranslations,
  batchOf,
  needsSecondRead,
  translationSheet,
} from './translation-sheet.ts';

// plans/16-filipino.md 16.3: the translator works in a spreadsheet, in the plan's order (sign-in and
// errors first, then the front desk's screens, then the rest), with health, consent and error text
// marked for the reviewer's second read (Q4a).

const source = (
  id: string,
  message: string,
  origins: string[],
  { translation = '', notes = [] }: { translation?: string; notes?: string[] } = {},
): SourceEntry => ({ id, message, translation, origins, notes });

const SIGN_IN = source('a1', 'Sign in', ['src/features/auth/login-form.tsx']);
const ERROR = source('a2', 'Fill in this field.', ['src/api/error-messages.ts']);
const BUTTON = source('a3', 'Choose on calendar', ['src/design-system/components/date-fields.tsx']);
const DAY = source('b1', 'Check in', ['src/features/appointments/day/DayList.tsx']);
const PATIENTS = source(
  'b2',
  '{0, plural, one {# patient} other {# patients}}',
  ['src/features/patients/list/PatientsPage.tsx'],
  { notes: ['placeholder {0}: list.data.meta.totalItems'] },
);
const REPORTS = source('c1', 'No-show rate', ['src/features/reports/ReportsPage.tsx']);
const ALLERGY = source('c2', 'No known allergies', [
  'src/features/clinical-summary/AllergyList.tsx',
]);
const SHARED = source('c3', 'Close', [
  'src/features/reports/ReportsPage.tsx',
  'src/features/auth/x.tsx',
]);

describe('batchOf: the order of the work (plans/16-filipino.md 16.3)', () => {
  it('puts sign-in, errors and what every screen shows first', () => {
    expect([SIGN_IN, ERROR, BUTTON].map(batchOf)).toEqual([1, 1, 1]);
    expect(batchOf(source('x', 'Menu', ['src/features/shell/AuthenticatedShell.tsx']))).toBe(1);
  });

  it("puts the front desk's day next: Home, Appointments, Patients", () => {
    expect([DAY, PATIENTS].map(batchOf)).toEqual([2, 2]);
    expect(batchOf(source('x', 'Up next', ['src/features/home/HomePage.tsx']))).toBe(2);
  });

  it('puts the rest last, and a message used in several places in its earliest batch', () => {
    expect([REPORTS, ALLERGY].map(batchOf)).toEqual([3, 3]);
    expect(batchOf(SHARED)).toBe(1);
  });
});

describe('needsSecondRead: health, consent and error text (Q4a)', () => {
  it('marks error messages and clinical text', () => {
    expect(needsSecondRead(ERROR)).toBe(true);
    expect(needsSecondRead(ALLERGY)).toBe(true);
    expect(
      needsSecondRead(source('x', 'Sign', ['src/features/consultations/record/SignDialog.tsx'])),
    ).toBe(true);
    expect(
      needsSecondRead(source('x', 'Dose', ['src/features/prescriptions/write/MedicineRow.tsx'])),
    ).toBe(true);
    expect(
      needsSecondRead(source('x', 'Valid until', ['src/features/prescription-public/Page.tsx'])),
    ).toBe(true);
  });

  it('marks consent wherever it is', () => {
    expect(
      needsSecondRead(
        source('x', 'The patient agreed to reminders.', ['src/features/patients/x.tsx']),
      ),
    ).toBe(true);
    expect(needsSecondRead(source('x', 'Consent given', ['src/features/reports/x.tsx']))).toBe(
      true,
    );
  });

  it('leaves the rest to the normal review', () => {
    expect([SIGN_IN, BUTTON, DAY, REPORTS].map(needsSecondRead)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});

describe("translationSheet: the translator's spreadsheet", () => {
  it('lists only what has no translation yet, in batches, with the notes and where each is used', () => {
    const done = source('d1', 'Save', ['src/features/auth/x.tsx'], { translation: 'I-save' });
    const csv = translationSheet([REPORTS, PATIENTS, done, ERROR, SIGN_IN]);
    expect(csv.split('\r\n')).toEqual([
      'id,batch,second read,english,notes,where,filipino',
      'a2,1,yes,Fill in this field.,,src/api/error-messages.ts,',
      'a1,1,,Sign in,,src/features/auth/login-form.tsx,',
      'b2,2,,"{0, plural, one {# patient} other {# patients}}",placeholder {0}: list.data.meta.totalItems,src/features/patients/list/PatientsPage.tsx,',
      'c1,3,,No-show rate,,src/features/reports/ReportsPage.tsx,',
      '',
    ]);
  });
});

describe('applyTranslations: the filled spreadsheet back into the catalogue', () => {
  const sheet = (...rows: string[]) =>
    ['id,batch,second read,english,notes,where,filipino', ...rows, ''].join('\r\n');

  it('takes the rows with a translation and leaves the empty ones', () => {
    const result = applyTranslations({
      csv: sheet(
        'a1,1,,Sign in,,src/features/auth/login-form.tsx,Mag-sign in',
        'c1,3,,No-show rate,,x,',
      ),
      entries: [SIGN_IN, REPORTS],
    });
    expect(result).toEqual({
      translations: { a1: 'Mag-sign in' },
      imported: 1,
      skipped: [],
      refused: [],
    });
  });

  // The English changed after the sheet was made: the translation was made for other words.
  it('skips a row whose English is no longer the message', () => {
    const changed = { ...SIGN_IN, message: 'Sign in to DocTayo' };
    const result = applyTranslations({
      csv: sheet('a1,1,,Sign in,,x,Mag-sign in', 'zz,1,,Gone,,x,Wala na'),
      entries: [changed],
    });
    expect(result.translations).toEqual({});
    expect(result.skipped).toEqual(['a1', 'zz']);
  });

  it('refuses a translation that loses a placeholder or a plural, and says why', () => {
    const result = applyTranslations({
      csv: sheet('b2,2,,"{0, plural, one {# patient} other {# patients}}",,x,# na pasyente'),
      entries: [PATIENTS],
    });
    expect(result.translations).toEqual({});
    expect(result.refused).toEqual([
      { id: 'b2', reason: expect.stringContaining('missing') as string },
    ]);
  });

  it('replaces an earlier translation (its review then becomes stale)', () => {
    const translated = { ...SIGN_IN, translation: 'Pumasok' };
    const result = applyTranslations({
      csv: sheet('a1,1,,Sign in,,x,Mag-sign in'),
      entries: [translated],
    });
    expect(result.translations).toEqual({ a1: 'Mag-sign in' });
  });
});
