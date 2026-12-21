import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { AuditLogPage } from './AuditLogPage.tsx';

const API = 'http://localhost:3000/api/v1';

function signIn(permissions = ['audit.read', 'members.read', 'patients.read']) {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'me@example.com', fullName: 'Me' },
    memberships: [],
    activeTenantId: 'clinic-a',
    permissions,
    platformRole: 'none',
    practitionerProfileId: null,
    membershipId: null,
  });
}

const entry = (over: Record<string, unknown> = {}) => ({
  id: 'e1',
  occurredAt: '2026-12-21T01:00:00.000Z',
  action: 'patient.updated',
  actionLabel: 'Updated a patient',
  entityType: 'patient',
  entityId: 'p1',
  changedFields: ['phone', 'city'],
  actor: { membershipId: 'm1', fullName: 'Dr. Reyes' },
  requestId: 'req-1',
  ip: '203.0.113.7',
  ...over,
});
const system = entry({
  id: 'e2',
  action: 'encounter.viewed',
  actionLabel: 'Viewed a consultation',
  entityType: 'encounter',
  entityId: 'c1',
  changedFields: [],
  actor: null,
  requestId: null,
  ip: null,
});

const failure = (status: number, code: string, details: unknown[] = []) =>
  HttpResponse.json(
    { error: { status, code, message: 'x', requestId: 'req-9', details } },
    { status },
  );

/** Each answer is one page; `reply` replaces the next answer of the log. */
function serve({
  pages = [[entry(), system]],
  replies = [],
}: { pages?: unknown[][]; replies?: (() => Response)[] } = {}) {
  const searches: URL[] = [];
  server.use(
    http.get(`${API}/audit-logs`, ({ request }) => {
      const url = new URL(request.url);
      searches.push(url);
      const reply = replies.shift();
      if (reply) return reply();
      const index = Number(url.searchParams.get('cursor') ?? '0');
      return HttpResponse.json({
        data: pages[index],
        meta: { nextCursor: index + 1 < pages.length ? String(index + 1) : null },
      });
    }),
    http.get(`${API}/audit-logs/actions`, () =>
      HttpResponse.json({
        data: [
          { action: 'patient.updated', label: 'Updated a patient', category: 'patients' },
          { action: 'patient.archived', label: 'Archived a patient', category: 'patients' },
          { action: 'auth.login', label: 'Signed in', category: 'account' },
        ],
      }),
    ),
    http.get(`${API}/members`, () =>
      HttpResponse.json({
        data: [{ membershipId: 'm1', fullName: 'Dr. Reyes', status: 'active', roles: [] }],
        meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      }),
    ),
    http.get(`${API}/tenant`, () => HttpResponse.json({ data: { timezone: 'Asia/Manila' } })),
  );
  return searches;
}

const render = () => renderWithProviders(<AuditLogPage />);
const list = () => screen.findByRole('list', { name: 'Entries' });
const items = async () => within(await list()).getAllByRole('listitem');
const apply = () => screen.getByRole('button', { name: 'Apply' });
async function openDates(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(screen.getByRole('group', { name: 'Dates' })).getByRole('button'));
  return screen.findByRole('dialog', { name: 'Dates' });
}
const query = (searches: URL[], index = -1) => [...(searches.at(index)?.searchParams ?? [])];

beforeEach(() => {
  signIn();
  // 1 AM on the 22nd in Manila, still the 21st in New York.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T17:00:00.000Z') });
});
afterEach(() => {
  vi.useRealTimers();
  sessionStore.set({ status: 'signed-out' });
});

describe('AuditLogPage', () => {
  it('reads once on opening: the last 7 days by the clinic’s calendar', async () => {
    const searches = serve();
    const { container } = render();
    await list();
    expect(searches).toHaveLength(1);
    expect(query(searches)).toEqual([
      ['from', '2026-12-16'],
      ['to', '2026-12-22'],
    ]);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('says what happened, when in the clinic’s time, by whom and which fields', async () => {
    serve();
    render();
    const [first, second] = await items();
    expect(first).toHaveTextContent('Updated a patient');
    expect(first).toHaveTextContent('Dec 21, 2026 at 9:00 AM');
    expect(first).toHaveTextContent('Dr. Reyes');
    expect(first).toHaveTextContent('Changed: phone, city');
    expect(first).toHaveTextContent('req-1');
    expect(first).toHaveTextContent('203.0.113.7');
    expect(second).toHaveTextContent('System or public link');
    expect(second).not.toHaveTextContent('Changed:');
    expect(screen.getByText('Showing 2 entries')).toBeInTheDocument();
  });

  it('links a patient row to the patient, and never a consultation', async () => {
    serve();
    render();
    const [first, second] = await items();
    if (!first || !second) throw new Error('Expected two entries.');
    expect(within(first).getByRole('link', { name: 'Open patient record' })).toHaveAttribute(
      'href',
      '/patients/p1',
    );
    expect(within(second).queryByRole('link')).not.toBeInTheDocument();
  });

  it('has no patient link without patients.read', async () => {
    signIn(['audit.read']);
    serve();
    render();
    await list();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    // Nor a staff filter without members.read: nothing is asked for it.
    expect(screen.queryByRole('combobox', { name: 'Staff member' })).not.toBeInTheDocument();
  });

  it('reads nothing while filters are chosen, and once on Apply', async () => {
    const searches = serve();
    render();
    const user = userEvent.setup();
    await list();
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Staff member' }), 'm1');
    await user.click(screen.getByRole('button', { name: 'Actions: all' }));
    const dialog = screen.getByRole('dialog', { name: 'Choose actions' });
    expect(within(dialog).getByRole('group', { name: 'Patients' })).toBeInTheDocument();
    expect(within(dialog).getByRole('group', { name: 'Account' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Updated a patient' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Signed in' }));
    expect(await axe(document.body)).toHaveNoViolations();
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('button', { name: 'Actions: 2 chosen' })).toBeInTheDocument();
    expect(searches).toHaveLength(1);

    await user.click(apply());
    await waitFor(() => {
      expect(searches).toHaveLength(2);
    });
    expect(query(searches)).toEqual([
      ['from', '2026-12-16'],
      ['to', '2026-12-22'],
      ['action', 'patient.updated'],
      ['action', 'auth.login'],
      ['actorMembershipId', 'm1'],
    ]);
  });

  it('reads again on every Apply, even with the same filters', async () => {
    const searches = serve();
    render();
    await list();
    await userEvent.setup().click(apply());
    await waitFor(() => {
      expect(searches).toHaveLength(2);
    });
  });

  it('reads nothing on focus or when the connection returns', async () => {
    const searches = serve();
    render();
    await list();
    await act(async () => {
      window.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('offline'));
      window.dispatchEvent(new Event('online'));
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(searches).toHaveLength(1);
  });

  it('adds the next page with the applied filters, and stops at the last', async () => {
    const searches = serve({ pages: [[entry()], [system]] });
    render();
    const user = userEvent.setup();
    await list();
    // Chosen but not applied: the next page keeps the filters the list was read with.
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Staff member' }), 'm1');
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    await screen.findByText('Showing 2 entries');
    expect(searches).toHaveLength(2);
    expect(query(searches)).toEqual([
      ['from', '2026-12-16'],
      ['to', '2026-12-22'],
      ['cursor', '1'],
    ]);
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  it('keeps the dates, the person, the actions and Apply in one filter bar, the range on one button', async () => {
    serve();
    render();
    await list();
    const bar = screen.getByRole('group', { name: 'Filter the audit log' });
    expect(
      within(within(bar).getByRole('group', { name: 'Dates' })).getByRole('button'),
    ).toHaveTextContent('Dec 16 – 22, 2026');
    expect(within(bar).getByRole('button', { name: 'Apply' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'From' })).not.toBeInTheDocument();
  });

  it('refuses more than 92 days before sending', async () => {
    const searches = serve();
    render();
    const user = userEvent.setup();
    await list();
    const from = within(await openDates(user)).getByRole('group', { name: 'From' });
    await user.clear(within(from).getByRole('textbox', { name: 'Year' }));
    await user.type(within(from).getByRole('textbox', { name: 'Year' }), '2025');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await user.click(apply());
    expect(screen.getByText('Choose a range of at most 92 days.')).toBeInTheDocument();
    expect(searches).toHaveLength(1);
  });

  it('asks for both dates', async () => {
    const searches = serve();
    render();
    const user = userEvent.setup();
    await list();
    const to = within(await openDates(user)).getByRole('group', { name: 'To' });
    await user.clear(within(to).getByRole('textbox', { name: 'Day' }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await user.click(apply());
    expect(screen.getByText('Choose both dates.')).toBeInTheDocument();
    expect(searches).toHaveLength(1);
  });

  it('offers Try again after a 500: the look may not have been logged', async () => {
    const searches = serve({ replies: [() => failure(500, 'INTERNAL_ERROR')] });
    render();
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(searches).toHaveLength(1);
    await userEvent.setup().click(retry);
    await list();
    expect(searches).toHaveLength(2);
  });

  it('keeps the list when the next page fails, and tries that page again', async () => {
    const searches = serve({ pages: [[entry()], [system]] });
    render();
    const user = userEvent.setup();
    await list();
    server.use(http.get(`${API}/audit-logs`, () => failure(500, 'INTERNAL_ERROR'), { once: true }));
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    await screen.findByText('Showing 2 entries');
    expect(query(searches)).toContainEqual(['cursor', '1']);
  });

  it('shows the API’s message for a search it refuses', async () => {
    serve({
      replies: [
        () =>
          failure(400, 'VALIDATION_FAILED', [
            { field: 'to', code: 'OUT_OF_RANGE', message: 'At most 92 days' },
          ]),
      ],
    });
    render();
    expect(await screen.findByText('At most 92 days')).toBeInTheDocument();
  });

  it('says so when nothing matches', async () => {
    serve({ pages: [[]] });
    render();
    expect(await screen.findByText('Nothing was recorded for these filters')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });
});
