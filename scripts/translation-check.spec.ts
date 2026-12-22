import { describe, expect, it } from 'vitest';

import {
  checkTranslations,
  parseCatalogue,
  recordReviews,
  reviewHash,
  reviewSheet,
  verdict,
  type Entry,
  type Reviews,
} from './translation-check.ts';

// plans/16-filipino.md 16.2: no Filipino message reaches anyone unless it is translated, reviewed in
// its current form, and keeps the English message's placeholders, plurals and tags.

const entry = (id: string, message: string, translation: string): Entry => ({
  id,
  message,
  translation,
});

/** A review of each entry as it stands. */
const reviewed = (...entries: Entry[]): Reviews =>
  Object.fromEntries(entries.map((one) => [one.id, reviewHash(one)]));

const HELLO = entry('aaaaaa', 'Hello, {name}.', 'Kumusta, {name}.');
const SAVE = entry('bbbbbb', 'Save', 'I-save');
const COUNT = entry(
  'cccccc',
  '{count, plural, one {# patient} other {# patients}}',
  '{count, plural, one {# pasyente} other {# na pasyente}}',
);
const LINK = entry('dddddd', 'Read the <0>guide</0>.', 'Basahin ang <0>gabay</0>.');

describe('parseCatalogue', () => {
  it('reads each current message with its id, translation, notes and where it is used, and skips obsolete ones', async () => {
    const po = [
      'msgid ""',
      'msgstr ""',
      '"Language: fil\\n"',
      '',
      '#. placeholder {name}: user.name',
      '#: src/features/home/HomePage.tsx',
      'msgid "Hello {name}"',
      'msgstr "Kumusta {name}"',
      '',
      'msgid "Save"',
      'msgstr ""',
      '',
      '#~ msgid "Old"',
      '#~ msgstr "Luma"',
      '',
    ].join('\n');
    expect(await parseCatalogue({ content: po, locale: 'fil' })).toEqual([
      {
        id: 'OVaF9k',
        message: 'Hello {name}',
        translation: 'Kumusta {name}',
        origins: ['src/features/home/HomePage.tsx'],
        notes: ['placeholder {name}: user.name'],
      },
      {
        id: expect.any(String) as string,
        message: 'Save',
        translation: '',
        origins: [],
        notes: [],
      },
    ]);
  });
});

describe('checkTranslations', () => {
  it('passes a complete, reviewed catalogue', () => {
    const entries = [HELLO, SAVE, COUNT, LINK];
    const result = checkTranslations({ entries, reviews: reviewed(...entries) });
    expect(result).toEqual({ total: 4, missing: [], unreviewed: [], stale: [], broken: [] });
  });

  it('finds a message with no translation', () => {
    const empty = entry('eeeeee', 'Cancel', '');
    const result = checkTranslations({ entries: [HELLO, empty], reviews: reviewed(HELLO) });
    expect(result.missing).toEqual([empty]);
    // A missing translation is not also "unreviewed": there is nothing to review yet.
    expect(result.unreviewed).toEqual([]);
  });

  it('finds a translation nobody has reviewed', () => {
    const result = checkTranslations({ entries: [HELLO, SAVE], reviews: reviewed(HELLO) });
    expect(result.unreviewed).toEqual([SAVE]);
  });

  it('treats a review as stale once the English or the Filipino changes', () => {
    const reviews = reviewed(HELLO, SAVE);
    const newEnglish = { ...HELLO, message: 'Hello again, {name}.' };
    const newFilipino = { ...SAVE, translation: 'Itago' };
    const result = checkTranslations({ entries: [newEnglish, newFilipino], reviews });
    expect(result.stale).toEqual([newEnglish, newFilipino]);
    expect(result.unreviewed).toEqual([]);
  });

  it.each([
    ['a lost placeholder', entry('f1', 'Hello, {name}.', 'Kumusta.')],
    ['a renamed placeholder', entry('f2', 'Hello, {name}.', 'Kumusta, {pangalan}.')],
    [
      'a plural on another value',
      entry(
        'f3',
        '{count, plural, one {# patient} other {# patients}}',
        '{total, plural, one {# pasyente} other {# na pasyente}}',
      ),
    ],
    [
      'a plural without its "other" case',
      entry(
        'f4',
        '{count, plural, one {# patient} other {# patients}}',
        '{count, plural, one {# pasyente}}',
      ),
    ],
    ['a lost tag', entry('f5', 'Read the <0>guide</0>.', 'Basahin ang gabay.')],
    ['a tag that does not close', entry('f6', 'Read the <0>guide</0>.', 'Basahin ang <0>gabay.')],
    ['a translation that does not parse', entry('f7', 'Hello, {name}.', 'Kumusta, {name.')],
    ['the message id instead of a translation', entry('Xs4as1', 'Save', 'Xs4as1')],
  ])('finds %s', (_case, broken) => {
    const result = checkTranslations({ entries: [broken], reviews: reviewed(broken) });
    expect(result.broken.map((problem) => problem.entry)).toEqual([broken]);
    expect(result.broken[0]?.reason).toEqual(expect.any(String));
  });

  it('accepts a different word order and a repeated placeholder', () => {
    const reordered = entry(
      'g1',
      '{name} booked {service}.',
      'Nag-book ng {service} si {name} ({name}).',
    );
    expect(
      checkTranslations({ entries: [reordered], reviews: reviewed(reordered) }).broken,
    ).toEqual([]);
  });
});

describe('verdict', () => {
  const incomplete = checkTranslations({ entries: [HELLO, SAVE], reviews: reviewed(HELLO) });

  it('fails a released language that is not complete and reviewed', () => {
    const { ok, lines } = verdict({ locale: 'fil', released: true, result: incomplete });
    expect(ok).toBe(false);
    expect(lines.join('\n')).toContain('1 not reviewed');
  });

  // Work in progress can merge while the language is not offered to anyone.
  it('reports the counts of a language not yet released, and passes', () => {
    const { ok, lines } = verdict({ locale: 'fil', released: false, result: incomplete });
    expect(ok).toBe(true);
    expect(lines.join('\n')).toMatch(/fil \(not released\): 2 messages, 0 missing, 1 not reviewed/);
  });

  // A broken placeholder would show raw text or crash a screen even in a test build.
  it('fails a broken translation even before release', () => {
    const broken = entry('f1', 'Hello, {name}.', 'Kumusta.');
    const result = checkTranslations({ entries: [broken], reviews: {} });
    expect(verdict({ locale: 'fil', released: false, result }).ok).toBe(false);
  });
});

describe('the review sheet (a spreadsheet the reviewer fills)', () => {
  it('lists what needs a review, with the English, the Filipino and an empty "approved" column', () => {
    const quoted = entry('h1', 'Say "yes", then save', 'Sabihin ang "oo", saka i-save');
    const csv = reviewSheet({
      entries: [HELLO, SAVE, quoted, entry('h2', 'Cancel', '')],
      reviews: reviewed(HELLO),
    });
    expect(csv.split('\r\n')).toEqual([
      'id,english,filipino,approved',
      'bbbbbb,Save,I-save,',
      'h1,"Say ""yes"", then save","Sabihin ang ""oo"", saka i-save",',
      '',
    ]);
  });

  it('records the rows marked approved, only if the message is still the one reviewed', () => {
    const changed = { ...SAVE, translation: 'Itago' };
    const csv = [
      'id,english,filipino,approved',
      'aaaaaa,"Hello, {name}.","Kumusta, {name}.",yes',
      'bbbbbb,Save,I-save,YES',
      'cccccc,"{count, plural, one {# patient} other {# patients}}","{count, plural, one {# pasyente} other {# na pasyente}}",',
      '',
    ].join('\r\n');
    const { reviews, recorded, skipped } = recordReviews({
      csv,
      entries: [HELLO, changed, COUNT],
      reviews: {},
    });
    expect(reviews).toEqual({ aaaaaa: reviewHash(HELLO) });
    expect(recorded).toBe(1);
    // The Filipino changed after the sheet was made: that row must be reviewed again.
    expect(skipped).toEqual(['bbbbbb']);
  });
});
