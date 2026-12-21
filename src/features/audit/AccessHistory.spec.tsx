import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { AccessHistory } from './AccessHistory.tsx';

const API = 'http://localhost:3000/api/v1';

function signIn({ permissions = ['audit.read'], tenantId = 'clinic-a' } = {}) {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'me@example.com', fullName: 'Me' },
    memberships: [],
    activeTenantId: tenantId,
    permissions,
    platformRole: 'none',
    practitionerProfileId: null,
    membershipId: null,
  });
}

const entry = (over: Record<string, unknown> = {}) => ({
  id: 'e1',
  occurredAt: '2026-12-18T02:42:00.000Z',
  action: 'encounter.viewed',
  actionLabel: 'Opened a consultation',
  entityType: 'encounter',
  entityId: 'c1',
  changedFields: [],
  actor: { membershipId: 'm1', fullName: 'Dr. Reyes' },
  requestId: 'req-1',
  ip: null,
  ...over,
});
const link = entry({
  id: 'e2',
  actionLabel: 'Opened a prescription link',
  actor: null,
});

const failure = (status: number, code: string) =>
  HttpResponse.json(
    { error: { status, code, message: 'x', requestId: 'req-9', details: [] } },
    { status },
  );

function serve({
  pages = [[entry(), link]],
  replies = [],
}: { pages?: unknown[][]; replies?: (() => Response)[] } = {}) {
  const reads: URL[] = [];
  server.use(
    http.get(`${API}/patients/p1/access-log`, ({ request }) => {
      const url = new URL(request.url);
      reads.push(url);
      const reply = replies.shift();
      if (reply) return reply();
      const index = Number(url.searchParams.get('cursor') ?? '0');
      return HttpResponse.json({
        data: pages[index],
        meta: { nextCursor: index + 1 < pages.length ? String(index + 1) : null },
      });
    }),
  );
  return reads;
}

const render = (queryClient?: QueryClient) =>
  renderWithProviders(
    <AccessHistory patientId="p1" timeZone="Asia/Manila" />,
    queryClient ? { queryClient } : {},
  );
const show = () => screen.getByRole('button', { name: 'Show access history' });
const items = async () =>
  within(await screen.findByRole('list', { name: 'Access history entries' })).getAllByRole(
    'listitem',
  );

beforeEach(() => {
  signIn();
});
afterEach(() => {
  sessionStore.set({ status: 'signed-out' });
});

describe('AccessHistory', () => {
  it('is not there without audit.read', () => {
    signIn({ permissions: ['patients.read'] });
    const { container } = render();
    expect(container).toBeEmptyDOMElement();
  });

  it('reads nothing until asked, then once', async () => {
    const reads = serve();
    const { container } = render();
    expect(screen.getByRole('region', { name: 'Access history' })).toBeInTheDocument();
    expect(reads).toHaveLength(0);
    await userEvent.setup().click(show());
    await items();
    expect(reads).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Show access history' })).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('says who did what, and when in the clinic’s time', async () => {
    serve();
    render();
    await userEvent.setup().click(show());
    const [first, second] = await items();
    expect(first).toHaveTextContent('Dr. Reyes opened a consultation, Dec 18, 2026, 10:42 AM');
    expect(second).toHaveTextContent('System or public link opened a prescription link,');
  });

  it('keeps the answer under the clinic it was read in', async () => {
    serve();
    const queryClient = new QueryClient();
    render(queryClient);
    await userEvent.setup().click(show());
    await items();
    expect(queryClient.getQueryCache().getAll()[0]?.queryKey).toEqual([
      'clinic-a',
      'audit',
      'access',
      'p1',
    ]);
  });

  it('asks again only when pressed again after a clinic switch', async () => {
    const reads = serve();
    render();
    await userEvent.setup().click(show());
    await items();
    signIn({ tenantId: 'clinic-b' });
    await waitFor(() => {
      expect(show()).toBeInTheDocument();
    });
    expect(reads).toHaveLength(1);
  });

  it('adds older entries with Load more', async () => {
    const reads = serve({ pages: [[entry()], [link]] });
    render();
    const user = userEvent.setup();
    await user.click(show());
    await user.click(await screen.findByRole('button', { name: 'Load more' }));
    await waitFor(async () => {
      expect(await items()).toHaveLength(2);
    });
    expect(reads.at(-1)?.searchParams.get('cursor')).toBe('1');
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  it('says a patient of another clinic was not found', async () => {
    serve({ replies: [() => failure(404, 'NOT_FOUND')] });
    render();
    await userEvent.setup().click(show());
    expect(await screen.findByText('This patient was not found.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('offers Try again after a 500', async () => {
    const reads = serve({ replies: [() => failure(500, 'INTERNAL_ERROR')] });
    render();
    const user = userEvent.setup();
    await user.click(show());
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    await items();
    expect(reads).toHaveLength(2);
  });

  it('says so when nothing is recorded', async () => {
    serve({ pages: [[]] });
    render();
    await userEvent.setup().click(show());
    expect(await screen.findByText('Nothing is recorded yet.')).toBeInTheDocument();
  });
});
