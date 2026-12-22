// `npm run i18n:check` (CI): each translated catalogue must be complete, reviewed and intact before its
// language is released (plans/16-filipino.md 16.2). See scripts/translation-check.ts.
import { readFile } from 'node:fs/promises';

import { RELEASED_LOCALES } from '../src/i18n/locale.ts';
import { checkTranslations, parseCatalogue, verdict, type Reviews } from './translation-check.ts';

const TRANSLATED = ['fil'] as const;

let ok = true;
for (const locale of TRANSLATED) {
  const content = await readFile(`src/i18n/locales/${locale}.po`, 'utf8');
  const reviews = JSON.parse(await readFile(`src/i18n/review/${locale}.json`, 'utf8')) as Reviews;
  const result = checkTranslations({ entries: await parseCatalogue({ content, locale }), reviews });
  const report = verdict({ locale, released: RELEASED_LOCALES.includes(locale), result });
  for (const line of report.lines) console.log(line);
  ok &&= report.ok;
}
if (!ok) {
  console.error(
    'A released language needs every message translated and reviewed, and none broken.',
  );
  process.exitCode = 1;
}
