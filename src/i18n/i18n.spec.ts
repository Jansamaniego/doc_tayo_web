import { msg } from '@lingui/core/macro';
import { afterEach, describe, expect, it } from 'vitest';

import { activateLocale, i18n } from './index.ts';

const sample = msg`API reachable`;

afterEach(async () => {
  await activateLocale('en');
});

describe('i18n', () => {
  it('starts in English, the launch language', () => {
    expect(i18n.locale).toBe('en');
    expect(i18n._(sample)).toBe('API reachable');
  });

  // Only tests and the style guide use the pseudo-locale: its catalogue is not part of what every
  // visitor downloads at startup (the bundle budget, plan.md §11), so it is loaded when asked for.
  it('has not loaded the pseudo catalogue before it is asked for', () => {
    i18n.activate('pseudo');
    expect(i18n._(sample)).toBe('API reachable');
  });

  // Lingui's pseudo-locale accents every letter, so a string that was NOT translated through the
  // catalogue (hard-coded text) stands out on screen. It does not lengthen text: the length stress
  // for Filipino-sized strings is added in Phase 2 (plans/01-foundation.md, As Built).
  it('has a pseudo-locale that visibly transforms every translated string', async () => {
    await activateLocale('pseudo');
    const pseudoText = i18n._(sample);
    expect(pseudoText).not.toBe('API reachable');
    expect(pseudoText).toMatch(/[^ -~]/);
  });

  it('can return to English', async () => {
    await activateLocale('pseudo');
    await activateLocale('en');
    expect(i18n._(sample)).toBe('API reachable');
  });
});
