import { render, screen } from '@testing-library/react';
import { SearchX } from 'lucide-react';
import { axe } from 'vitest-axe';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/render.tsx';

import { CenteredMessage, RecordNotFound } from './centered-message.tsx';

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

describe('RecordNotFound (a record that is missing, or another clinic’s)', () => {
  it('names the record, says why without telling which, and offers the way back', async () => {
    const { container } = renderWithProviders(
      <RecordNotFound
        title="We could not find this patient"
        back={<a href="/patients">All patients</a>}
      />,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'We could not find this patient' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('The link may be wrong, or the record may belong to another clinic.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All patients' })).toHaveAttribute('href', '/patients');
    expect(container.querySelector('[data-illustration]')).not.toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });
});
