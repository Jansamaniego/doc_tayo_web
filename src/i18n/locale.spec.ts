import { afterEach, describe, expect, it } from 'vitest';

import { activateLocale } from './index.ts';
import { intlLocale, localeToStart, perLocale, RELEASED_LOCALES } from './locale.ts';

afterEach(async () => {
  await activateLocale('en');
});

describe('released languages (plans/16-filipino.md 16.0)', () => {
  // Filipino was released in 16.4, once every message was translated and approved (npm run i18n:check).
  it('offers English and Filipino', () => {
    expect(RELEASED_LOCALES).toEqual(['en', 'fil']);
  });

  it('starts in the saved language only when it is released', () => {
    expect(localeToStart({ saved: 'en', released: ['en'] })).toBe('en');
    expect(localeToStart({ saved: 'fil', released: ['en'] })).toBe('en');
    expect(localeToStart({ saved: 'fil', released: ['en', 'fil'] })).toBe('fil');
  });
});

describe('intlLocale: the one locale every date and number formatter uses', () => {
  it('is Philippine English in English and in the pseudo-locale', async () => {
    expect(intlLocale()).toBe('en-PH');
    await activateLocale('pseudo');
    expect(intlLocale()).toBe('en-PH');
  });

  it('is Filipino in Filipino', async () => {
    await activateLocale('fil');
    expect(intlLocale()).toBe('fil-PH');
  });
});

describe('perLocale', () => {
  it('builds a formatter once per language, and another after a switch', async () => {
    let built = 0;
    const month = perLocale((locale) => {
      built += 1;
      return new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
    });
    const december = new Date(Date.UTC(2026, 11, 1));
    expect(month().format(december)).toBe('December');
    expect(month()).toBe(month());
    await activateLocale('fil');
    expect(month().format(december)).toBe('Disyembre');
    await activateLocale('en');
    month();
    expect(built).toBe(2);
  });
});
