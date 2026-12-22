import { i18n } from '@lingui/core';

// The languages, and the one place that names a locale for the Intl formatters (lint enforces it).
// No catalogue is imported here, so src/lib can read the locale cheaply. plans/16-filipino.md 16.0.

/** `pseudo` accents every string so hard-coded text stands out (tests and Storybook only). */
export type Locale = 'en' | 'fil' | 'pseudo';

/** A language a person may choose. */
export type Language = 'en' | 'fil';

/**
 * The languages the app offers. A language is listed only while every message is translated and
 * approved: `npm run i18n:check` fails otherwise, so no unapproved translation reaches anyone (Q4a, 16.4).
 * Filipino is translated but withdrawn for now (the product owner, 2026-12-22): English only, no switcher.
 */
export const RELEASED_LOCALES: readonly Language[] = ['en'];

/** The saved language if it is released, otherwise English. */
export function localeToStart({
  saved,
  released,
}: {
  saved: Language;
  released: readonly Language[];
}): Language {
  return released.includes(saved) ? saved : 'en';
}

/** The locale every date and number formatter uses: the active language's (Philippine English otherwise). */
export function intlLocale(): string {
  return i18n.locale === 'fil' ? 'fil-PH' : 'en-PH';
}

/** The `lang` of the page: what a screen reader pronounces the text as. */
export function documentLanguage(locale: Locale): string {
  return locale === 'fil' ? 'fil' : 'en';
}

/** A formatter built once per language, from `make(locale)`, and rebuilt after a switch. */
export function perLocale<Formatter>(make: (locale: string) => Formatter): () => Formatter {
  const built = new Map<string, Formatter>();
  return () => {
    const locale = intlLocale();
    let formatter = built.get(locale);
    if (formatter === undefined) {
      formatter = make(locale);
      built.set(locale, formatter);
    }
    return formatter;
  };
}
