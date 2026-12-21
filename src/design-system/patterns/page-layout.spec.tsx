import { render, screen } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { describe, expect, it } from 'vitest';

import { PageLayout } from './page-layout.tsx';

describe('PageLayout (plans/17-ui-revamp.md §2.4)', () => {
  it.each([
    ['content', 'max-w-content'],
    ['reading', 'max-w-reading'],
    ['form', 'max-w-form'],
  ] as const)('limits a %s page to %s, left-aligned', (width, limit) => {
    render(
      <PageLayout width={width}>
        <h1>Title</h1>
      </PageLayout>,
    );
    const page = screen.getByRole('heading').parentElement;
    expect(page).toHaveClass(limit, 'w-full');
    expect(page).not.toHaveClass('mx-auto');
  });

  it('puts the same distance between every section of a page', () => {
    render(
      <PageLayout width="reading">
        <h1>Title</h1>
      </PageLayout>,
    );
    expect(screen.getByRole('heading').parentElement).toHaveClass(
      'flex',
      'flex-col',
      'gap-section',
    );
  });

  it('has no accessibility violations', async () => {
    const { container } = render(
      <PageLayout width="content">
        <h1>Title</h1>
        <p>Text</p>
      </PageLayout>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
