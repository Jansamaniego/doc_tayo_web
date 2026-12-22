import { createHash } from 'node:crypto';

import { formatter } from '@lingui/format-po';
import { parse, type Token } from '@messageformat/parser';

// plans/16-filipino.md 16.2: a translation reaches people only when it is complete, reviewed as it
// stands now, and keeps the English message's placeholders, plurals and tags (Q4a, Q79).

export interface Entry {
  /** Lingui's id for the message (a hash of the English). */
  id: string;
  /** The English message. */
  message: string;
  /** The translation; empty while there is none. */
  translation: string;
}

/** An entry as the catalogue has it: also where it is used and Lingui's notes on its placeholders. */
export interface SourceEntry extends Entry {
  origins: string[];
  notes: string[];
}

/** The review record of one language: message id -> `reviewHash` of what was reviewed. */
export type Reviews = Record<string, string>;

export interface CheckResult {
  total: number;
  missing: Entry[];
  /** Translated, never reviewed. */
  unreviewed: Entry[];
  /** Reviewed, but the English or the translation has changed since. */
  stale: Entry[];
  broken: { entry: Entry; reason: string }[];
}

/** What a reviewer saw: the English and the translation together. */
export function reviewHash({
  message,
  translation,
}: Pick<Entry, 'message' | 'translation'>): string {
  return createHash('sha256').update(`${message}\u0000${translation}`).digest('hex').slice(0, 16);
}

/** The current (not obsolete) messages of a PO catalogue, in file order. */
export async function parseCatalogue({
  content,
  locale,
}: {
  content: string;
  locale: string;
}): Promise<SourceEntry[]> {
  const catalogue = await formatter({ lineNumbers: false }).parse(content, {
    locale,
    sourceLocale: 'en',
    filename: `${locale}.po`,
  });
  return Object.entries(catalogue)
    .filter(([, value]) => !value.obsolete)
    .map(([id, value]) => ({
      id,
      message: value.message ?? id,
      translation: value.translation ?? '',
      origins: (value.origin ?? []).map(([file]) => file),
      notes: value.comments ?? [],
    }));
}

const TAG = /<\/?\d+\s*\/?>/g;

/**
 * What a message must keep in any language: its placeholders, its plural and select values with their
 * cases, and its numbered tags. Order and repeats do not matter (word order differs between languages).
 */
function structureOf(message: string): string[] {
  const found = new Set<string>();
  const walk = (tokens: Token[]) => {
    for (const token of tokens) {
      if (token.type === 'content') {
        for (const tag of token.value.match(TAG) ?? []) found.add(`tag ${tag.replace(/\s/g, '')}`);
      } else if (token.type === 'argument') {
        found.add(`{${token.arg}}`);
      } else if (token.type === 'function') {
        found.add(`{${token.arg}, ${token.key}}`);
      } else if (token.type !== 'octothorpe') {
        const cases = token.cases.map((one) => one.key).sort();
        found.add(`{${token.arg}, ${token.type}: ${cases.join(' ')}}`);
        for (const one of token.cases) walk(one.tokens);
      }
    }
  };
  walk(parse(message));
  return [...found].sort();
}

/** Why a translation cannot be shown, if it cannot. */
export function problemWith(entry: Entry): string | undefined {
  if (entry.translation === entry.id) return 'the translation is the message id';
  let expected: string[];
  let actual: string[];
  try {
    expected = structureOf(entry.message);
    actual = structureOf(entry.translation);
  } catch (error) {
    return `the translation does not parse: ${error instanceof Error ? error.message : String(error)}`;
  }
  const lost = expected.filter((part) => !actual.includes(part));
  const added = actual.filter((part) => !expected.includes(part));
  if (lost.length === 0 && added.length === 0) return undefined;
  return [
    lost.length > 0 ? `missing ${lost.join(', ')}` : '',
    added.length > 0 ? `unexpected ${added.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('; ');
}

export function checkTranslations({
  entries,
  reviews,
}: {
  entries: Entry[];
  reviews: Reviews;
}): CheckResult {
  const result: CheckResult = {
    total: entries.length,
    missing: [],
    unreviewed: [],
    stale: [],
    broken: [],
  };
  for (const entry of entries) {
    if (entry.translation === '') {
      result.missing.push(entry);
      continue;
    }
    const reason = problemWith(entry);
    if (reason) result.broken.push({ entry, reason });
    const review = reviews[entry.id];
    if (review === undefined) result.unreviewed.push(entry);
    else if (review !== reviewHash(entry)) result.stale.push(entry);
  }
  return result;
}

/**
 * A released language must be complete and reviewed. One not yet released may be work in progress,
 * but never broken: a broken placeholder fails even then.
 */
export function verdict({
  locale,
  released,
  result,
}: {
  locale: string;
  released: boolean;
  result: CheckResult;
}): { ok: boolean; lines: string[] } {
  const lines = [
    `${locale} (${released ? 'released' : 'not released'}): ${result.total} messages, ` +
      `${result.missing.length} missing, ${result.unreviewed.length} not reviewed, ` +
      `${result.stale.length} changed since review, ${result.broken.length} broken`,
  ];
  const show = (title: string, entries: Entry[]) => {
    if (entries.length === 0) return;
    lines.push(`  ${title}:`);
    for (const entry of entries.slice(0, 20)) lines.push(`    ${entry.id}  ${entry.message}`);
    if (entries.length > 20) lines.push(`    … and ${entries.length - 20} more`);
  };
  for (const { entry, reason } of result.broken)
    lines.push(`  broken ${entry.id}  ${entry.message}: ${reason}`);
  const complete =
    result.missing.length === 0 && result.unreviewed.length === 0 && result.stale.length === 0;
  if (released) {
    show('missing', result.missing);
    show('not reviewed', result.unreviewed);
    show('changed since review', result.stale);
  }
  return { ok: result.broken.length === 0 && (!released || complete), lines };
}

/** One CSV cell, quoted when it must be. */
export const cell = (value: string): string =>
  /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

/** The translated messages that need a review, as CSV for a spreadsheet: approve a row with "yes". */
export function reviewSheet({ entries, reviews }: { entries: Entry[]; reviews: Reviews }): string {
  const rows = entries.filter(
    (entry) => entry.translation !== '' && reviews[entry.id] !== reviewHash(entry),
  );
  return [
    'id,english,filipino,approved',
    ...rows.map((entry) => [entry.id, entry.message, entry.translation, ''].map(cell).join(',')),
  ]
    .map((line) => `${line}\r\n`)
    .join('');
}

/** RFC 4180 CSV: quoted cells may hold commas, quotes ("") and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text.charAt(index);
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else value += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(value);
      value = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      row.push(value);
      rows.push(row);
      row = [];
      value = '';
    } else value += char;
  }
  if (value !== '' || row.length > 0) rows.push([...row, value]);
  return rows;
}

/**
 * Records the rows of a filled review sheet marked approved ("yes"). A row whose English or translation
 * no longer matches the catalogue is skipped: what was approved is not what would be shown.
 */
export function recordReviews({
  csv,
  entries,
  reviews,
}: {
  csv: string;
  entries: Entry[];
  reviews: Reviews;
}): { reviews: Reviews; recorded: number; skipped: string[] } {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const next: Reviews = { ...reviews };
  const skipped: string[] = [];
  let recorded = 0;
  for (const [id = '', english = '', translation = '', approved = ''] of parseCsv(csv).slice(1)) {
    if (approved.trim().toLowerCase() !== 'yes') continue;
    const entry = byId.get(id);
    if (entry?.message !== english || entry.translation !== translation) {
      skipped.push(id);
      continue;
    }
    next[id] = reviewHash(entry);
    recorded += 1;
  }
  return { reviews: next, recorded, skipped };
}
