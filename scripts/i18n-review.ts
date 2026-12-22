// The reviewer's spreadsheet (plans/16-filipino.md 16.2, 16.3):
//   npm run i18n:review -- export fil review.csv   what needs a review, with an empty "approved" column
//   npm run i18n:review -- record fil review.csv   records the rows marked "yes" in src/i18n/review/fil.json
import { readFile, writeFile } from 'node:fs/promises';

import { parseCatalogue, recordReviews, reviewSheet, type Reviews } from './translation-check.ts';

const [command, locale, file] = process.argv.slice(2);
if ((command !== 'export' && command !== 'record') || locale !== 'fil' || !file) {
  console.error('Usage: npm run i18n:review -- export|record fil <file.csv>');
  process.exit(1);
}

const recordPath = `src/i18n/review/${locale}.json`;
const entries = await parseCatalogue({
  content: await readFile(`src/i18n/locales/${locale}.po`, 'utf8'),
  locale,
});
const reviews = JSON.parse(await readFile(recordPath, 'utf8')) as Reviews;

if (command === 'export') {
  const sheet = reviewSheet({ entries, reviews });
  await writeFile(file, sheet);
  console.log(`${String(sheet.split('\r\n').length - 2)} messages to review written to ${file}.`);
} else {
  const result = recordReviews({ csv: await readFile(file, 'utf8'), entries, reviews });
  const sorted = Object.fromEntries(
    Object.entries(result.reviews).sort(([a], [b]) => a.localeCompare(b)),
  );
  await writeFile(recordPath, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`${String(result.recorded)} reviews recorded in ${recordPath}.`);
  if (result.skipped.length > 0) {
    console.log(
      `Skipped (changed since the sheet was made, or unknown): ${result.skipped.join(', ')}`,
    );
  }
}
