import type * as Locale from '@/i18n/locale.ts';

/**
 * The released languages a spec sees (plans/16-filipino.md 16.1): English only by default, so a spec
 * shows the choice hidden, or releases Filipino here to show it, after mocking the locale module:
 *
 *   vi.mock('@/i18n/locale.ts', async (importOriginal) =>
 *     (await import('@/test/released-languages.ts')).releasingLanguages(await importOriginal()),
 *   );
 */
export const released: { value: Locale.Language[] } = { value: ['en'] };

export function releasingLanguages(actual: typeof Locale): typeof Locale {
  return {
    ...actual,
    get RELEASED_LOCALES() {
      return released.value;
    },
  };
}
