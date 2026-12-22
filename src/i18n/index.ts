import { i18n } from '@lingui/core';

import { documentLanguage, type Locale } from './locale.ts';
import { messages as en } from './locales/en.po';

// English is the launch language and the only catalogue in the startup JavaScript. Filipino
// (plans/16-filipino.md) and `pseudo` are fetched the first time they are chosen.
export type { Locale } from './locale.ts';

i18n.load({ en });
i18n.activate('en');
const loaded = new Set<Locale>(['en']);

async function load(locale: Locale): Promise<void> {
  if (loaded.has(locale)) return;
  const { messages } =
    locale === 'fil' ? await import('./locales/fil.po') : await import('./locales/pseudo.po');
  i18n.load({ [locale]: messages });
  loaded.add(locale);
}

/** Switches the language, and marks the page with it so a screen reader pronounces it right. */
export async function activateLocale(locale: Locale): Promise<void> {
  await load(locale);
  i18n.activate(locale);
  document.documentElement.lang = documentLanguage(locale);
}

export { i18n };
