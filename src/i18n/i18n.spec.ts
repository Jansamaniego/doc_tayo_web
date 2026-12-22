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

  // Filipino, like the pseudo-locale, is fetched when chosen (plans/16-filipino.md 16.0).
  it('has not loaded the Filipino catalogue before it is asked for', () => {
    i18n.activate('fil');
    expect(Object.keys(i18n.messages)).toHaveLength(0);
  });

  it('loads the Filipino catalogue when Filipino is chosen', async () => {
    await activateLocale('fil');
    expect(i18n.locale).toBe('fil');
    expect(Object.keys(i18n.messages).length).toBeGreaterThan(0);
  });

  // In a production build a message is only its id: a missing translation must fall back to English,
  // never show the id.
  it('shows English for a message that has no Filipino translation, never its id', async () => {
    await activateLocale('fil');
    expect(i18n._(sample.id)).toBe('API reachable');
  });

  it('marks the page with the language, so a screen reader pronounces it right', async () => {
    await activateLocale('fil');
    expect(document.documentElement.lang).toBe('fil');
    await activateLocale('pseudo');
    expect(document.documentElement.lang).toBe('en');
    await activateLocale('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('can return to English', async () => {
    await activateLocale('pseudo');
    await activateLocale('en');
    expect(i18n._(sample)).toBe('API reachable');
  });
});
