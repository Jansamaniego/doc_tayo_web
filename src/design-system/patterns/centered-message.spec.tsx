import { render, screen } from '@testing-library/react';
import { SearchX } from 'lucide-react';
import { axe } from 'vitest-axe';
import { describe, expect, it } from 'vitest';

import { CenteredMessage } from './centered-message.tsx';

function renderMessage() {
  return render(
    <CenteredMessage
      icon={<SearchX />}
      title="We could not find that page"
      action={<a href="/">Go to Home</a>}
    >
      <p>The link may be old.</p>
    </CenteredMessage>,
  );
}

describe('CenteredMessage (not found, errors, misconfiguration)', () => {
  it('has the page title, a line of help and one way on', () => {
    renderMessage();
    expect(
      screen.getByRole('heading', { level: 1, name: 'We could not find that page' }),
    ).toBeInTheDocument();
    expect(screen.getByText('The link may be old.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Home' })).toBeInTheDocument();
  });

  it('shows the icon as decoration on the cool accent', () => {
    const { container } = renderMessage();
    const badge = container.querySelector('[data-illustration]');
    expect(badge).toHaveAttribute('aria-hidden', 'true');
    expect(badge).toHaveClass('bg-accent-cool', 'text-on-accent-cool');
  });

  it('is centred in a reading-width column', () => {
    renderMessage();
    expect(screen.getByRole('heading').parentElement).toHaveClass(
      'mx-auto',
      'max-w-reading',
      'items-center',
      'text-center',
    );
  });

  it('has no accessibility violations', async () => {
    const { container } = renderMessage();
    expect(await axe(container)).toHaveNoViolations();
  });
});
