import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { ConsultationsPage, type ConsultationsSearch } from './ConsultationsPage.tsx';

const API = 'http://localhost:3000/api/v1';
const M1 = '00000000-0000-4000-8000-0000000000a1';
const M2 = '00000000-0000-4000-8000-0000000000b2';

function signIn({
  membershipId = null as string | null,
  practitioner = false,
  permissions = ['encounters.read', 'directory.read'],
  tenant = 'clinic-a',
} = {}) {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'me@example.com', fullName: 'Me' },
    memberships: [],
    activeTenantId: tenant,
    permissions,
    platformRole: 'none',
    practitionerProfileId: practitioner ? 'pr1' : null,
    membershipId,
  });
}
const asPractitioner = (over: Parameters<typeof signIn>[0] = {}) => {
  signIn({ membershipId: M1, practitioner: true, ...over });
};

const member = (id: string, name: string) => ({
  membershipId: id,
  userId: `u-${id}`,
  fullName: name,
  jobTitle: null,
  roles: [],
  practitioner: { profileId: `p-${id}`, displayName: name, specialization: null, isActive: true },
});
const row = (over: Record<string, unknown> = {}) => ({
  id: 'en1',
  status: 'draft',
  // 9:05 AM on 7 December in Manila.
  startedAt: '2026-12-07T01:05:00.000Z',
  appointmentId: null,
  patient: { id: 'p1', patientNumber: 'P-000001', firstName: 'Juan', lastName: 'Dela Cruz' },
  practitioner: { membershipId: M1, profileId: 'p-1', displayName: 'Dr. Dan Doctor, MD' },
  ...over,
});

/** The list (every request kept), the practitioners and the clinic. */
function serve({ rows = [row()], total = rows.length }: { rows?: unknown[]; total?: number } = {}) {
  const requests: URL[] = [];
  server.use(
    http.get(`${API}/encounters`, ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const page = Number(url.searchParams.get('page') ?? '1');
      const pageSize = Number(url.searchParams.get('pageSize') ?? '20');
      const totalPages = Math.ceil(total / pageSize);
      return HttpResponse.json({
        data: page > totalPages ? [] : rows,
        meta: { page, pageSize, totalItems: total, totalPages },
      });
    }),
    http.get(`${API}/directory`, () =>
      HttpResponse.json({
        data: [member(M1, 'Dr. Dan Doctor, MD'), member(M2, 'Dr. Ben Lim')],
        meta: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
      }),
    ),
    http.get(`${API}/tenant`, () => HttpResponse.json({ data: { timezone: 'Asia/Manila' } })),
  );
  return requests;
}

/** The page with an address that follows it, as the route does. */
function render(initial: ConsultationsSearch = {}) {
  const onSearchChange = vi.fn();
  function Page() {
    const [search, setSearch] = useState(initial);
    return (
      <ConsultationsPage
        search={search}
        onSearchChange={(next) => {
          onSearchChange(next);
          setSearch(next);
        }}
      />
    );
  }
  return { ...renderWithProviders(<Page />), onSearchChange };
}
const asked = (requests: URL[]) => Object.fromEntries(requests.at(-1)?.searchParams ?? []);
const list = async (name: string) => within(await screen.findByRole('table', { name }));
const picker = () => screen.getByRole('combobox', { name: 'Practitioner' });

beforeEach(() => {
  // A wide screen, so the lists are tables. Not undone: unstubbing would also drop the setup's stubs.
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: true,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});
afterEach(() => {
  sessionStore.set({ status: 'signed-out' });
});

describe('ConsultationsPage: the lists by status (no clinical text, not logged)', () => {
  it('opens on my unsigned ones when I am a practitioner, each opening the consultation', async () => {
    asPractitioner();
    const requests = serve();
    const { container } = render();
    expect(screen.getByRole('heading', { level: 1, name: 'Consultations' })).toBeInTheDocument();
    expect(document.title).toBe('Consultations');
    expect(screen.getByRole('tab', { name: 'Unsigned' })).toHaveAttribute('aria-selected', 'true');
    const rows = await list('Unsigned consultations');
    expect(rows.getByRole('link', { name: 'Juan Dela Cruz' })).toHaveAttribute(
      'href',
      '/consultations/en1',
    );
    expect(rows.getByText('P-000001')).toBeInTheDocument();
    expect(rows.getByText('Mon, Dec 7, 2026, 9:05 AM')).toBeInTheDocument();
    expect(rows.getByText('Dr. Dan Doctor, MD')).toBeInTheDocument();
    expect(asked(requests)).toEqual({
      practitionerMembershipId: M1,
      status: 'draft',
      page: '1',
      pageSize: '20',
    });
    expect(picker()).toHaveValue(M1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('says what the page is for under the title, keeps the picker in a filter bar and dates on one line (plans/17-ui-revamp.md §4)', async () => {
    asPractitioner();
    serve();
    render();
    const rows = await list('Unsigned consultations');
    const header = screen.getByRole('heading', { level: 1, name: 'Consultations' }).parentElement;
    expect(header).toHaveTextContent('Open one to read it, or to finish and sign an unsigned one.');
    const filters = screen.getByRole('group', { name: 'Choose what to show' });
    expect(within(filters).getByRole('combobox', { name: 'Practitioner' })).toBeInTheDocument();
    expect(rows.getByText('Mon, Dec 7, 2026, 9:05 AM')).toHaveClass('whitespace-nowrap');
    expect(rows.getByText('P-000001')).toHaveClass('num');
  });

  it('says where unsigned consultations come from when there are none', async () => {
    signIn();
    serve({ rows: [] });
    render();
    expect(
      await screen.findByText('They appear here once a doctor starts one.'),
    ).toBeInTheDocument();
  });

  it('starts on All practitioners for someone who is not one, sending no practitioner', async () => {
    signIn();
    const requests = serve();
    render();
    await list('Unsigned consultations');
    expect(picker()).toHaveValue('all');
    expect(asked(requests)).toEqual({ status: 'draft', page: '1', pageSize: '20' });
  });

  it.each([
    ['Signed', 'finalized', 'Signed consultations'],
    ['Voided', 'voided', 'Voided consultations'],
  ])('lists the %s ones on their tab, keeping the practitioner', async (tab, status, caption) => {
    asPractitioner();
    const requests = serve();
    const user = userEvent.setup();
    const { onSearchChange } = render({ practitioner: M2 });
    await list('Unsigned consultations');
    await user.click(screen.getByRole('tab', { name: tab }));
    await list(caption);
    expect(onSearchChange).toHaveBeenLastCalledWith({ status, practitioner: M2 });
    expect(asked(requests)).toEqual({
      practitionerMembershipId: M2,
      status,
      page: '1',
      pageSize: '20',
    });
  });

  it('changes the practitioner, All practitioners included, from the first page', async () => {
    asPractitioner();
    const requests = serve({ total: 45 });
    const user = userEvent.setup();
    const { onSearchChange } = render({ status: 'finalized', page: 2 });
    await list('Signed consultations');
    await screen.findByRole('option', { name: 'Dr. Ben Lim' });
    await user.selectOptions(picker(), 'all');
    expect(onSearchChange).toHaveBeenLastCalledWith({ status: 'finalized', practitioner: 'all' });
    await waitFor(() => {
      expect(asked(requests)).toEqual({ status: 'finalized', page: '1', pageSize: '20' });
    });
    await user.selectOptions(picker(), M2);
    await waitFor(() => {
      expect(asked(requests).practitionerMembershipId).toBe(M2);
    });
  });

  it('moves between pages, and goes back to the first when the tab changes', async () => {
    signIn();
    const requests = serve({ total: 45 });
    const user = userEvent.setup();
    const { onSearchChange } = render();
    await list('Unsigned consultations');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(onSearchChange).toHaveBeenLastCalledWith({ page: 2 });
    await waitFor(() => {
      expect(asked(requests).page).toBe('2');
    });
    await user.selectOptions(await screen.findByLabelText('Per page'), '50');
    await waitFor(() => {
      expect(asked(requests)).toMatchObject({ page: '1', pageSize: '50' });
    });
    await user.click(screen.getByRole('tab', { name: 'Signed' }));
    expect(onSearchChange).toHaveBeenLastCalledWith({ status: 'finalized' });
  });

  it('goes to the last page when the one in the address is past it', async () => {
    signIn();
    serve({ total: 25 });
    const { onSearchChange } = render({ page: 9 });
    await waitFor(() => {
      expect(onSearchChange).toHaveBeenLastCalledWith({ page: 2 });
    });
    await list('Unsigned consultations');
  });

  it.each([
    [undefined, 'No unsigned consultations'],
    ['finalized' as const, 'No signed consultations'],
    ['voided' as const, 'No voided consultations'],
  ])('says when there are none (%s)', async (status, message) => {
    signIn();
    serve({ rows: [] });
    render({ status });
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('shows a failed list with Try again', async () => {
    signIn();
    serve();
    server.use(
      http.get(`${API}/encounters`, () =>
        HttpResponse.json(
          { error: { status: 403, code: 'FORBIDDEN', message: 'x', requestId: 'r' } },
          { status: 403 },
        ),
      ),
    );
    render();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it.each([
    ['a practitioner their own', true, M1],
    ['anyone else everyone’s', false, null],
  ])('has no picker without directory.read, and lists for %s', async (_who, practitioner, id) => {
    signIn({ permissions: ['encounters.read'], practitioner, membershipId: M1 });
    const requests = serve();
    render({ practitioner: M2 });
    await list('Unsigned consultations');
    expect(screen.queryByRole('combobox', { name: 'Practitioner' })).toBeNull();
    expect(requests.at(-1)?.searchParams.get('practitionerMembershipId')).toBe(id);
  });

  it('shows nothing of the other clinic’s list after a switch', async () => {
    signIn();
    serve();
    render();
    await list('Unsigned consultations');
    server.use(
      http.get(`${API}/encounters`, () =>
        HttpResponse.json({
          data: [],
          meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
        }),
      ),
    );
    act(() => {
      signIn({ tenant: 'clinic-b' });
    });
    expect(screen.queryByText('Juan Dela Cruz')).not.toBeInTheDocument();
    expect(await screen.findByText('No unsigned consultations')).toBeInTheDocument();
  });
});
