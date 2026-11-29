import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import { renderWithProviders } from '@/test/render.tsx';

import { ChangedMeanwhile } from './changed-meanwhile.tsx';

describe('ChangedMeanwhile (someone else saved first)', () => {
  it('lists what changed, marks what was also typed, and takes the focus', async () => {
    const { container } = renderWithProviders(
      <ChangedMeanwhile
        title="Someone else saved first"
        unchanged="Nothing here changed."
        changes={[
          { key: 'start', label: 'Start', was: '9:00 AM', is: '10:00 AM', alsoMine: false },
          { key: 'reason', label: 'Purpose', was: 'A', is: 'B', alsoMine: true },
        ]}
      />,
    );
    const alert = screen.getByRole('alert', { name: 'Someone else saved first' });
    expect(alert).toHaveFocus();
    expect(alert).toHaveTextContent('Start: 9:00 AM → 10:00 AM');
    expect(alert).toHaveTextContent('Purpose: A → B');
    expect(alert).toHaveTextContent('You also changed this: your value is kept. Check it.');
    expect(alert).toHaveTextContent(
      'Your changes are still in the form. Check it, then press Save again.',
    );
    expect(alert).not.toHaveTextContent('Nothing here changed.');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('says so when none of the listed things changed', () => {
    renderWithProviders(
      <ChangedMeanwhile title="Saved" unchanged="Nothing here changed." changes={[]} />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Nothing here changed.');
  });
});
