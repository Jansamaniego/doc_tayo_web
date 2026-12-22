import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/api/errors.ts';
import { InShell } from '@/lib/in-shell.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { RouteErrorPage } from './RouteErrorPage.tsx';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

const apiError = new ApiError({
  status: 403,
  code: 'TENANT_SUSPENDED',
  message: 'server text',
  details: [],
  requestId: 'req-42',
});

describe('RouteErrorPage', () => {
  it('says plainly that the page could not load, with a picture', () => {
    const { container } = renderWithProviders(
      <RouteErrorPage error={new Error('x')} reset={() => undefined} />,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'We could not load this page' }),
    ).toBeInTheDocument();
    expect(container.querySelector('[data-illustration]')).not.toBeNull();
  });

  it('has a main of its own on its own, and none inside the app shell', () => {
    const { unmount } = renderWithProviders(
      <RouteErrorPage error={new Error('x')} reset={() => undefined} />,
    );
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
    unmount();
    renderWithProviders(
      <InShell.Provider value>
        <RouteErrorPage error={new Error('x')} reset={() => undefined} />
      </InShell.Provider>,
    );
    expect(screen.queryByRole('main')).not.toBeInTheDocument();
  });

  it('shows plain-language text for an API error, never the technical code', () => {
    renderWithProviders(<RouteErrorPage error={apiError} reset={() => undefined} />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText("This clinic's access is suspended for now.")).toBeInTheDocument();
    expect(screen.queryByText(/TENANT_SUSPENDED/)).not.toBeInTheDocument();
  });

  it('gives support the request id', () => {
    renderWithProviders(<RouteErrorPage error={apiError} reset={() => undefined} />);
    expect(screen.getByText('Details for support')).toBeInTheDocument();
    expect(screen.getByText(/req-42/)).toBeInTheDocument();
  });

  it('shows a generic message and no support details for an unexpected error', () => {
    renderWithProviders(
      <RouteErrorPage error={new Error('boom: internal detail')} reset={() => undefined} />,
    );
    expect(screen.getByText('Try again, or come back in a minute.')).toBeInTheDocument();
    expect(screen.queryByText(/boom/)).not.toBeInTheDocument();
    expect(screen.queryByText('Details for support')).not.toBeInTheDocument();
  });

  it('calls reset when Try again is pressed', async () => {
    const reset = vi.fn();
    renderWithProviders(<RouteErrorPage error={apiError} reset={reset} />);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('has no accessibility violations', async () => {
    const { container } = renderWithProviders(
      <RouteErrorPage error={apiError} reset={() => undefined} />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
