import type { Prescription, PrescriptionBody } from '@/features/consultations/api/encounters.ts';

/** The parts of one medicine, as the API names them. */
export const MEDICINE_PARTS = [
  'genericName',
  'brandName',
  'strength',
  'dosageForm',
  'quantity',
  'instructions',
  'duration',
] as const;
export type MedicinePart = (typeof MEDICINE_PARTS)[number];

/** The API's limits (docs/prescriptions-integration.md, part A). */
export const LIMITS: Record<MedicinePart | 'notes', number> = {
  genericName: 200,
  brandName: 200,
  strength: 50,
  dosageForm: 50,
  quantity: 50,
  instructions: 500,
  duration: 100,
  notes: 1000,
};
export const MAX_MEDICINES = 30;

const REQUIRED: readonly MedicinePart[] = ['genericName', 'instructions'];

/** One medicine as typed; `key` keeps a row's fields with it when it moves. */
export type MedicineRow = Record<MedicinePart, string> & { key: string };

export interface PrescriptionValues {
  rows: MedicineRow[];
  notes: string;
}

let nextKey = 0;
function newKey(): string {
  nextKey += 1;
  return `medicine-${String(nextKey)}`;
}

export function emptyMedicine(): MedicineRow {
  return {
    key: newKey(),
    genericName: '',
    brandName: '',
    strength: '',
    dosageForm: '',
    quantity: '',
    instructions: '',
    duration: '',
  };
}

/** The saved prescription as the form holds it (no prescription: no medicines yet). */
export function valuesFrom(saved: Prescription | null): PrescriptionValues {
  if (!saved) return { rows: [], notes: '' };
  return {
    rows: saved.items.map((item) => ({
      key: newKey(),
      genericName: item.genericName,
      brandName: item.brandName ?? '',
      strength: item.strength ?? '',
      dosageForm: item.dosageForm ?? '',
      quantity: item.quantity ?? '',
      instructions: item.instructions,
      duration: item.duration ?? '',
    })),
    notes: saved.notes ?? '',
  };
}

/** What `PUT …/prescription` is sent: the rows in screen order, trimmed, blanks as `null`. */
export function bodyFrom({ rows, notes }: PrescriptionValues) {
  const blankAsNull = (value: string) => (value.trim() === '' ? null : value.trim());
  return {
    items: rows.map((row) => ({
      genericName: row.genericName.trim(),
      brandName: blankAsNull(row.brandName),
      strength: blankAsNull(row.strength),
      dosageForm: blankAsNull(row.dosageForm),
      quantity: blankAsNull(row.quantity),
      instructions: row.instructions.trim(),
      duration: blankAsNull(row.duration),
    })),
    // Kept as typed (the API does the same); blank means none.
    notes: notes.trim() === '' ? null : notes,
  } satisfies PrescriptionBody;
}

export type Problem =
  | { field: string; medicine: number; part: MedicinePart; kind: 'required' }
  | { field: string; medicine: number; part: MedicinePart; kind: 'too-long'; limit: number }
  | { field: 'notes'; kind: 'too-long'; limit: number };

/** What must be fixed before sending; the form puts each one under its field. */
export function problemsIn({ rows, notes }: PrescriptionValues): Problem[] {
  const problems: Problem[] = [];
  rows.forEach((row, index) => {
    for (const part of MEDICINE_PARTS) {
      const field = `items.${String(index)}.${part}`;
      const value = row[part].trim();
      if (value === '' && REQUIRED.includes(part)) {
        problems.push({ field, medicine: index + 1, part, kind: 'required' });
      } else if (value.length > LIMITS[part]) {
        problems.push({ field, medicine: index + 1, part, kind: 'too-long', limit: LIMITS[part] });
      }
    }
  });
  if (notes.length > LIMITS.notes)
    problems.push({ field: 'notes', kind: 'too-long', limit: LIMITS.notes });
  return problems;
}

/** The API names a medicine's field `items[1].instructions`; the form, `items.1.instructions`. */
export function formFieldOf(apiField: string): string {
  return apiField.replace(/\[(\d+)\]/g, '.$1');
}

/** Whether the form differs from what is saved, as the API would store it. */
export function hasChanges({
  values,
  saved,
}: {
  values: PrescriptionValues;
  saved: Prescription | null;
}): boolean {
  if (!saved) {
    return (
      values.notes.trim() !== '' ||
      values.rows.some((row) => MEDICINE_PARTS.some((part) => row[part].trim() !== ''))
    );
  }
  const mine = bodyFrom(values);
  const theirs = bodyFrom(valuesFrom(saved));
  return JSON.stringify(mine) !== JSON.stringify(theirs);
}

/** What was typed, one medicine a line, to copy when it can no longer be saved. */
export function typedText({ rows, notes }: PrescriptionValues): string {
  const lines = rows.map((row, index) => {
    const brand = row.brandName.trim();
    const what = [
      row.genericName.trim(),
      brand && `(${brand})`,
      row.strength.trim(),
      row.dosageForm.trim(),
      row.quantity.trim(),
      row.duration.trim(),
    ]
      .filter((part) => part !== '')
      .join(', ');
    const how = row.instructions.trim();
    return `${String(index + 1)}. ${what}${how ? `: ${how}` : ''}`;
  });
  return [...lines, ...(notes.trim() ? [notes] : [])].join('\n');
}
