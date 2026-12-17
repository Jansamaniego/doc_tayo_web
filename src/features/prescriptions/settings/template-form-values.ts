import type { PrescriptionTemplate, PrescriptionTemplateBody } from '../api/template.ts';

/** The API's limits (docs/prescriptions-integration.md, part D). */
export const LIMITS = { headerLine: 120, footerNote: 300 };
export const MAX_HEADER_LINES = 3;

export type PaperSize = PrescriptionTemplate['paperSize'];
export const PAPER_SIZES: readonly PaperSize[] = ['half_letter', 'a5', 'letter', 'a4'];

/** One header line as typed; `key` keeps its text with it when another line is removed. */
export interface LineRow {
  key: string;
  text: string;
}

export interface SettingsValues {
  lines: LineRow[];
  footerNote: string;
  showClinicHours: boolean;
  /** `embed` places the stored signature; `wet` leaves a line to sign by hand. */
  signature: 'embed' | 'wet';
  paperSize: PaperSize;
}

let nextKey = 0;
export function emptyLine(): LineRow {
  nextKey += 1;
  return { key: `line-${String(nextKey)}`, text: '' };
}

/** The saved template as the form holds it. */
export function valuesFrom(saved: PrescriptionTemplate): SettingsValues {
  return {
    lines: saved.headerLines.map((text) => ({ ...emptyLine(), text })),
    footerNote: saved.footerNote ?? '',
    showClinicHours: saved.showClinicHours,
    signature: saved.embedSignature ? 'embed' : 'wet',
    paperSize: saved.paperSize,
  };
}

/** What `PUT` is sent: the whole template, trimmed, with the `version` that was read (`0` creates). */
export function bodyFrom({
  values,
  version,
}: {
  values: SettingsValues;
  version: number;
}): PrescriptionTemplateBody {
  const note = values.footerNote.trim();
  return {
    headerLines: values.lines.map((line) => line.text.trim()),
    footerNote: note === '' ? null : note,
    showClinicHours: values.showClinicHours,
    embedSignature: values.signature === 'embed',
    paperSize: values.paperSize,
    version,
  };
}

export type Problem =
  | { field: string; kind: 'required' }
  | { field: string; kind: 'too-long'; limit: number }
  | { field: 'headerLines'; kind: 'too-many' };

/** What must be fixed before sending; the form puts each one under its field. */
export function problemsIn(values: SettingsValues): Problem[] {
  const problems: Problem[] = [];
  if (values.lines.length > MAX_HEADER_LINES) {
    problems.push({ field: 'headerLines', kind: 'too-many' });
  }
  values.lines.forEach((line, index) => {
    const field = `headerLines.${String(index)}`;
    const text = line.text.trim();
    if (text === '') problems.push({ field, kind: 'required' });
    else if (text.length > LIMITS.headerLine) {
      problems.push({ field, kind: 'too-long', limit: LIMITS.headerLine });
    }
  });
  if (values.footerNote.trim().length > LIMITS.footerNote) {
    problems.push({ field: 'footerNote', kind: 'too-long', limit: LIMITS.footerNote });
  }
  return problems;
}

/** Whether the form differs from what is saved, as the API would store it. */
export function hasChanges({
  values,
  saved,
}: {
  values: SettingsValues;
  saved: PrescriptionTemplate;
}): boolean {
  const mine = bodyFrom({ values, version: saved.version });
  const theirs = bodyFrom({ values: valuesFrom(saved), version: saved.version });
  return JSON.stringify(mine) !== JSON.stringify(theirs);
}

/** The API names a line's field `headerLines[1]`; the form, `headerLines.1`. */
export function formFieldOf(apiField: string): string {
  return apiField.replace(/\[(\d+)\]/g, '.$1');
}
