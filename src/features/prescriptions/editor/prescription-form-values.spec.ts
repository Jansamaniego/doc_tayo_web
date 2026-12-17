import { describe, expect, it } from 'vitest';

import { medicineAnswer, prescriptionAnswer } from '@/test/encounters.ts';

import {
  bodyFrom,
  emptyMedicine,
  formFieldOf,
  hasChanges,
  LIMITS,
  MAX_MEDICINES,
  problemsIn,
  typedText,
  valuesFrom,
  type MedicineRow,
} from './prescription-form-values.ts';

const row = (over: Partial<MedicineRow> = {}): MedicineRow => ({
  ...emptyMedicine(),
  genericName: 'Amoxicillin',
  instructions: 'One capsule three times a day',
  ...over,
});

describe('valuesFrom', () => {
  it('starts with no medicines when there is no prescription', () => {
    expect(valuesFrom(null)).toEqual({ rows: [], notes: '' });
  });

  it('turns the saved medicines into rows in their order, null as empty', () => {
    const values = valuesFrom(
      prescriptionAnswer({
        items: [
          medicineAnswer({ position: 1, genericName: 'Paracetamol', brandName: null }),
          medicineAnswer({ position: 2 }),
        ],
        notes: 'Back in a week',
      }),
    );
    expect(values.notes).toBe('Back in a week');
    expect(values.rows.map((medicine) => [medicine.genericName, medicine.brandName])).toEqual([
      ['Paracetamol', ''],
      ['Amoxicillin', 'Amoxil'],
    ]);
    // Each row has its own key, so moving one keeps what is typed in it.
    expect(new Set(values.rows.map((medicine) => medicine.key)).size).toBe(2);
  });
});

describe('bodyFrom', () => {
  it('sends the medicines in screen order, trimmed, blank optional fields as null', () => {
    expect(
      bodyFrom({
        rows: [
          row({ genericName: '  Amoxicillin ', brandName: ' ', strength: '500 mg' }),
          row({ genericName: 'Paracetamol', instructions: 'When needed', duration: '3 days' }),
        ],
        notes: '',
      }),
    ).toEqual({
      items: [
        {
          genericName: 'Amoxicillin',
          brandName: null,
          strength: '500 mg',
          dosageForm: null,
          quantity: null,
          instructions: 'One capsule three times a day',
          duration: null,
        },
        {
          genericName: 'Paracetamol',
          brandName: null,
          strength: null,
          dosageForm: null,
          quantity: null,
          instructions: 'When needed',
          duration: '3 days',
        },
      ],
      notes: null,
    });
  });

  it('keeps the notes exactly as typed, spaces included', () => {
    expect(bodyFrom({ rows: [row()], notes: '  Follow up\n on Monday ' }).notes).toBe(
      '  Follow up\n on Monday ',
    );
    expect(bodyFrom({ rows: [row()], notes: '   ' }).notes).toBeNull();
  });
});

describe('problemsIn', () => {
  it('asks for the generic name and the instructions of each medicine', () => {
    expect(
      problemsIn({ rows: [row(), row({ genericName: ' ', instructions: '' })], notes: '' }),
    ).toEqual([
      { field: 'items.1.genericName', medicine: 2, part: 'genericName', kind: 'required' },
      { field: 'items.1.instructions', medicine: 2, part: 'instructions', kind: 'required' },
    ]);
  });

  it.each([
    ['genericName', LIMITS.genericName],
    ['brandName', LIMITS.brandName],
    ['strength', LIMITS.strength],
    ['dosageForm', LIMITS.dosageForm],
    ['quantity', LIMITS.quantity],
    ['instructions', LIMITS.instructions],
    ['duration', LIMITS.duration],
  ] as const)('accepts %s at %i characters and refuses one more', (part, limit) => {
    expect(problemsIn({ rows: [row({ [part]: 'x'.repeat(limit) })], notes: '' })).toEqual([]);
    expect(problemsIn({ rows: [row({ [part]: 'x'.repeat(limit + 1) })], notes: '' })).toEqual([
      { field: `items.0.${part}`, medicine: 1, part, kind: 'too-long', limit },
    ]);
  });

  it('has the API limits', () => {
    expect(LIMITS).toEqual({
      genericName: 200,
      brandName: 200,
      strength: 50,
      dosageForm: 50,
      quantity: 50,
      instructions: 500,
      duration: 100,
      notes: 1000,
    });
    expect(MAX_MEDICINES).toBe(30);
  });

  it('accepts notes of 1 000 characters and refuses 1 001', () => {
    expect(problemsIn({ rows: [row()], notes: 'x'.repeat(1000) })).toEqual([]);
    expect(problemsIn({ rows: [row()], notes: 'x'.repeat(1001) })).toEqual([
      { field: 'notes', kind: 'too-long', limit: 1000 },
    ]);
  });
});

describe('formFieldOf', () => {
  it('turns the API field of a medicine into the form field', () => {
    expect(formFieldOf('items[1].instructions')).toBe('items.1.instructions');
    expect(formFieldOf('items.0.genericName')).toBe('items.0.genericName');
    expect(formFieldOf('notes')).toBe('notes');
    expect(formFieldOf('items')).toBe('items');
  });
});

describe('hasChanges', () => {
  it('compares with the saved prescription, ignoring spaces the API trims', () => {
    const saved = prescriptionAnswer();
    const values = valuesFrom(saved);
    expect(hasChanges({ values, saved })).toBe(false);
    const [first] = values.rows as [MedicineRow];
    expect(
      hasChanges({
        values: { ...values, rows: [{ ...first, genericName: ' Amoxicillin ' }] },
        saved,
      }),
    ).toBe(false);
    expect(
      hasChanges({ values: { ...values, rows: [{ ...first, genericName: 'Cefalexin' }] }, saved }),
    ).toBe(true);
    expect(hasChanges({ values: { ...values, notes: 'Rest' }, saved })).toBe(true);
    expect(hasChanges({ values: { ...values, rows: [first, row()] }, saved })).toBe(true);
  });

  it('counts a started prescription as a change only once something is typed', () => {
    expect(hasChanges({ values: { rows: [emptyMedicine()], notes: '' }, saved: null })).toBe(false);
    expect(
      hasChanges({
        values: { rows: [{ ...emptyMedicine(), strength: '5' }], notes: '' },
        saved: null,
      }),
    ).toBe(true);
  });
});

describe('typedText', () => {
  it('puts what was typed in a form that can be copied', () => {
    expect(
      typedText({
        rows: [row({ strength: '500 mg' }), row({ genericName: 'Paracetamol', instructions: '' })],
        notes: 'Rest',
      }),
    ).toBe('1. Amoxicillin, 500 mg: One capsule three times a day\n2. Paracetamol\nRest');
  });
});
