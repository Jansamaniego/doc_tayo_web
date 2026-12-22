import { cell, parseCsv, problemWith, type SourceEntry } from './translation-check.ts';

// The translator's spreadsheet (plans/16-filipino.md 16.3): what has no translation yet, in the plan's
// order, with health, consent and error text marked for the reviewer's second read (Q4a).

const FIRST = [
  'src/features/auth/',
  'src/features/language/',
  'src/features/shell/',
  'src/api/',
  'src/app/',
  'src/design-system/',
  'src/lib/',
];
const FRONT_DESK = ['src/features/home/', 'src/features/appointments/', 'src/features/patients/'];
const CLINICAL = [
  'src/api/error-messages.ts',
  'src/features/consultations/',
  'src/features/clinical-summary/',
  'src/features/prescriptions/',
  'src/features/prescription-public/',
];

const under = (prefixes: string[]) => (origin: string) =>
  prefixes.some((prefix) => origin.startsWith(prefix));

/**
 * 1: sign-in, errors and what every screen shows; 2: the front desk's day (Home, Appointments,
 * Patients); 3: the rest. A message used in several places goes in its earliest batch.
 */
export function batchOf(entry: SourceEntry): 1 | 2 | 3 {
  if (entry.origins.some(under(FIRST))) return 1;
  if (entry.origins.some(under(FRONT_DESK))) return 2;
  return 3;
}

/** Health, consent and error text gets a second read by the reviewer (Q4a). */
export function needsSecondRead(entry: SourceEntry): boolean {
  return entry.origins.some(under(CLINICAL)) || /\b(consent|agree)/i.test(entry.message);
}

const HEADER = 'id,batch,second read,english,notes,where,filipino';

/** The messages with no translation yet, batch by batch, as CSV: the translator fills "filipino". */
export function translationSheet(entries: SourceEntry[]): string {
  const rows = entries
    .filter((entry) => entry.translation === '')
    .map((entry) => ({ entry, batch: batchOf(entry), where: entry.origins.join('; ') }))
    .sort(
      (a, b) =>
        a.batch - b.batch ||
        a.where.localeCompare(b.where) ||
        a.entry.message.localeCompare(b.entry.message),
    );
  return [
    HEADER,
    ...rows.map(({ entry, batch, where }) =>
      [
        entry.id,
        String(batch),
        needsSecondRead(entry) ? 'yes' : '',
        entry.message,
        entry.notes.join('; '),
        where,
        '',
      ]
        .map(cell)
        .join(','),
    ),
  ]
    .map((line) => `${line}\r\n`)
    .join('');
}

/**
 * The filled sheet's translations, by message id. A row whose English is no longer the message is
 * skipped (it was translated from other words); one that loses a placeholder, plural or tag is refused.
 */
export function applyTranslations({ csv, entries }: { csv: string; entries: SourceEntry[] }): {
  translations: Record<string, string>;
  imported: number;
  skipped: string[];
  refused: { id: string; reason: string }[];
} {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const translations: Record<string, string> = {};
  const skipped: string[] = [];
  const refused: { id: string; reason: string }[] = [];
  for (const [id = '', , , english = '', , , filipino = ''] of parseCsv(csv).slice(1)) {
    const translation = filipino.trim();
    if (translation === '') continue;
    const entry = byId.get(id);
    if (entry?.message !== english) {
      skipped.push(id);
      continue;
    }
    const reason = problemWith({ ...entry, translation });
    if (reason) {
      refused.push({ id, reason });
      continue;
    }
    translations[id] = translation;
  }
  return { translations, imported: Object.keys(translations).length, skipped, refused };
}
