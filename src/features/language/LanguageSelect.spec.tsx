import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLingui } from '@lingui/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { activateLocale } from '@/i18n/index.ts';
import { formatPlainDate } from '@/lib/datetime/plain-date.ts';
import { readPreference } from '@/lib/preferences.ts';
import { released } from '@/test/released-languages.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { LanguageSelect } from './LanguageSelect.tsx';

vi.mock('@/i18n/locale.ts', async (importOriginal) =>
  (await import('@/test/released-languages.ts')).releasingLanguages(await importOriginal()),
);

/**
 * A date written by a component that does not read the language itself. It follows a switch because
 * the page around it does (every page has a translated title): the router's memoised matches re-render
 * only what reads Lingui, and React then re-renders that page's children.
 */
function VisitDate() {
  return <p>{formatPlainDate({ date: '2026-12-22', style: 'medium' })}</p>;
}

/** A page beside the switch: a title, a date and a field someone is typing in. */
function Page() {
  // Reads the language, as every page does through its translated title.
  const { i18n } = useLingui();
  const [typed, setTyped] = useState('');
  return (
    <main lang={i18n.locale}>
      <h1>Visits</h1>
      <VisitDate />
      <label>
        Note
        <input
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
          }}
        />
      </label>
      <LanguageSelect />
    </main>
  );
}

const select = () => screen.getByRole('combobox', { name: 'Language · Wika' });

beforeEach(() => {
  released.value = ['en', 'fil'];
});
afterEach(async () => {
  window.localStorage.clear();
  await activateLocale('en');
});

describe('LanguageSelect (plans/16-filipino.md 16.1)', () => {
  it('is not shown while English is the only language offered', () => {
    released.value = ['en'];
    renderWithProviders(<Page />);
    expect(screen.queryByRole('combobox', { name: /Language/ })).not.toBeInTheDocument();
  });

  // Each language is named in itself, so someone who reads no English can find theirs.
  it('names each language in itself, under a label in both languages', () => {
    renderWithProviders(<Page />);
    expect(select()).toHaveValue('en');
    const options = screen.getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(['English', 'Filipino']);
    expect(options.map((option) => option.getAttribute('lang'))).toEqual(['en', 'fil']);
  });

  it('switches at once, keeps what was typed, and remembers the choice on this device', async () => {
    renderWithProviders(<Page />);
    await userEvent.type(screen.getByLabelText('Note'), 'kept');
    expect(screen.getByText('Dec 22, 2026')).toBeInTheDocument();

    await userEvent.selectOptions(select(), 'fil');

    expect(await screen.findByText('Dis 22, 2026')).toBeInTheDocument();
    expect(screen.getByLabelText('Note')).toHaveValue('kept');
    expect(select()).toHaveValue('fil');
    expect(select()).toHaveFocus();
    expect(document.documentElement.lang).toBe('fil');
    expect(readPreference('language')).toBe('fil');
  });

  it('has no accessibility violations', async () => {
    const { container } = renderWithProviders(<Page />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
