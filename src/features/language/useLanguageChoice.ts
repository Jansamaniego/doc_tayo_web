import { useLingui } from '@lingui/react';

import { activateLocale } from '@/i18n/index.ts';
import { RELEASED_LOCALES, type Language } from '@/i18n/locale.ts';
import { writePreference } from '@/lib/preferences.ts';

// Each language is named in itself, and the label is in both, so someone who reads no English can
// find theirs. Not translated, like a brand name (plans/16-filipino.md 16.1).
const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', fil: 'Filipino' };
const LABEL = 'Language · Wika';

export interface LanguageChoice {
  label: string;
  value: Language;
  options: { value: Language; label: string; lang: string }[];
  /** Switches at once, with no reload (what is on screen and typed stays), and keeps it on this device. */
  choose: (language: Language) => void;
}

const isLanguage = (value: string): value is Language =>
  (RELEASED_LOCALES as readonly string[]).includes(value);

/** The released languages and the current one; `null` while there is only one to choose. */
export function useLanguageChoice(): LanguageChoice | null {
  const { i18n } = useLingui();
  if (RELEASED_LOCALES.length < 2) return null;
  return {
    label: LABEL,
    value: isLanguage(i18n.locale) ? i18n.locale : 'en',
    options: RELEASED_LOCALES.map((language) => ({
      value: language,
      label: LANGUAGE_NAMES[language],
      lang: language,
    })),
    choose: (language) => {
      writePreference('language', language);
      void activateLocale(language);
    },
  };
}

export { isLanguage };
