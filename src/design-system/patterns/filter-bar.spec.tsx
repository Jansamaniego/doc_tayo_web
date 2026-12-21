import { render, screen } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { describe, expect, it } from 'vitest';

import { FilterBar } from './filter-bar.tsx';

function renderBar(summary?: string) {
  return render(
    <FilterBar label="Filter staff" summary={summary}>
      <label>
        Search <input />
      </label>
      <label>
        Status <select />
      </label>
    </FilterBar>,
  );
}

describe('FilterBar (plans/17-ui-revamp.md R5)', () => {
  it('is a labelled group of filters', () => {
    renderBar();
    expect(screen.getByRole('group', { name: 'Filter staff' })).toBeInTheDocument();
  });

  it('lines the filters up at their tops, so a hint under one never pushes its neighbour down', () => {
    renderBar();
    const row = screen.getByLabelText('Search').closest('[data-filter-row]');
    expect(row).toHaveClass('flex', 'flex-wrap', 'items-start');
    expect(row).not.toHaveClass('items-end');
  });

  it('puts the result count under the whole bar and announces changes politely', () => {
    renderBar('12 staff members');
    const summary = screen.getByText('12 staff members');
    expect(summary.closest('[data-filter-row]')).toBeNull();
    expect(summary).toHaveAttribute('aria-live', 'polite');
  });

  it('has no accessibility violations', async () => {
    const { container } = renderBar('12 staff members');
    expect(await axe(container)).toHaveNoViolations();
  });
});
