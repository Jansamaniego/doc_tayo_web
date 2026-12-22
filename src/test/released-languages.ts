import type * as Locale from '@/i18n/locale.ts';

/**
 * Filipino is offered only once released (plans/16-filipino.md 16.4). A spec that shows the language
 * choice releases it here, after mocking the locale module with `releasingLanguages`:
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
