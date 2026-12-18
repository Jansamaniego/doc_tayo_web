import { i18n } from '@lingui/core';

import { messages as en } from './locales/en.po';

// English is the launch language. `pseudo` stretches every string so layouts are tested against
// longer text before Filipino arrives (Phase 16, plan.md §5.6.1).
export type Locale = 'en' | 'pseudo';

i18n.load({ en });
i18n.activate('en');
const loaded = new Set<Locale>(['en']);

/**
 * Switches the language. A catalogue other than English is fetched the first time it is asked for, so
 * it is not part of what every visitor downloads at startup.
 */
export async function activateLocale(locale: Locale): Promise<void> {
  if (locale === 'pseudo' && !loaded.has('pseudo')) {
    const { messages } = await import('./locales/pseudo.po');
    i18n.load({ pseudo: messages });
    loaded.add('pseudo');
  }
  i18n.activate(locale);
}

export { i18n };
