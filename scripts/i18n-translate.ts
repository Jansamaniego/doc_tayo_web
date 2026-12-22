// The translator's spreadsheet (plans/16-filipino.md 16.3):
//   npm run i18n:translate -- export fil translate.csv   what has no translation yet, batch by batch
//   npm run i18n:translate -- import fil translate.csv   the filled "filipino" column into locales/fil.po
// Imported translations still need the reviewer (npm run i18n:review) before the language is released.
import { readFile, writeFile } from 'node:fs/promises';

import { formatter } from '@lingui/format-po';

import { parseCatalogue } from './translation-check.ts';
import { applyTranslations, translationSheet } from './translation-sheet.ts';

const [command, locale, file] = process.argv.slice(2);
if ((command !== 'export' && command !== 'import') || locale !== 'fil' || !file) {
  console.error('Usage: npm run i18n:translate -- export|import fil <file.csv>');
  process.exit(1);
}

const cataloguePath = `src/i18n/locales/${locale}.po`;
const content = await readFile(cataloguePath, 'utf8');
const entries = await parseCatalogue({ content, locale });

if (command === 'export') {
  const sheet = translationSheet(entries);
  await writeFile(file, sheet);
  console.log(
    `${String(sheet.split('\r\n').length - 2)} messages to translate written to ${file}.`,
  );
} else {
  const result = applyTranslations({ csv: await readFile(file, 'utf8'), entries });
  const po = formatter({ lineNumbers: false });
  const context = { locale, sourceLocale: 'en', filename: `${locale}.po` };
  const catalogue = await po.parse(content, context);
  for (const [id, translation] of Object.entries(result.translations)) {
    const message = catalogue[id];
    if (message) message.translation = translation;
  }
  await writeFile(cataloguePath, await po.serialize(catalogue, { ...context, existing: content }));
  console.log(`${String(result.imported)} translations written to ${cataloguePath}.`);
  if (result.skipped.length > 0) {
    console.log(
      `Skipped (the English changed since the sheet was made, or unknown): ${result.skipped.join(', ')}`,
    );
  }
  for (const { id, reason } of result.refused) console.log(`Refused ${id}: ${reason}`);
  if (result.refused.length > 0) process.exitCode = 1;
}
