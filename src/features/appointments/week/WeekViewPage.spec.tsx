import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import { readPreference } from '@/lib/preferences.ts';
import { appointmentAnswer } from '@/test/appointments.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { WeekViewPage } from './WeekViewPage.tsx';
import type { WeekSearch } from './week-search.ts';

const API = 'http://localhost:3000/api/v1';
const MAIN = 'a0000000-0000-4000-8000-000000000001';
const ANNEX = 'a0000000-0000-4000-8000-000000000002';
const DAN = 'b0000000-0000-4000-8000-000000000001';
const ALL = ['appointments.read', 'appointments.manage', 'directory.read', 'branches.read'];

function signIn({
  permissions = ALL,
  practitionerProfileId = null,
}: { permissions?: string[]; practitionerProfileId?: string | null } = {}) {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'me@example.com', fullName: 'Me' },
    memberships: [],
    activeTenantId: 'clinic-a',
    permissions,
    platformRole: 'none',
    practitionerProfileId,
    membershipId: null,
  });
}

const visit = (id: string, startsAt: string, endsAt: string, over: Record<string, unknown> = {}) =>
  appointmentAnswer({ id, startsAt, endsAt, ...over });
const named = (firstName: string, lastName: string) => ({
  patient: { id: 'p', patientNumber: 'P-000009', firstName, lastName },
});

/** Serves the pages of `appointments`, `pageSize` at a time. */
function serve(appointments: unknown[] = [appointmentAnswer()], perPage = 100) {
  const requests: URL[] = [];
  const page = <Item,>(data: Item[]) => ({
    data,
    meta: { page: 1, pageSize: 100, totalItems: data.length, totalPages: 1 },
  });
  server.use(
    http.get(`${API}/appointments`, ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const current = Number(url.searchParams.get('page'));
      return HttpResponse.json({
        data: appointments.slice((current - 1) * perPage, current * perPage),
        meta: {
          page: current,
          pageSize: perPage,
          totalItems: appointments.length,
          totalPages: Math.ceil(appointments.length / perPage),
        },
      });
    }),
    http.get(`${API}/branches`, () =>
      HttpResponse.json(
        page([
          { id: MAIN, name: 'Main', timezone: null, isActive: true },
          { id: ANNEX, name: 'Annex', timezone: null, isActive: true },
        ]),
      ),
    ),
    http.get(`${API}/tenant`, () => HttpResponse.json({ data: { timezone: 'Asia/Manila' } })),
    http.get(`${API}/directory`, () =>
      HttpResponse.json(
        page([
          {
            membershipId: DAN,
            fullName: 'Dan',
            jobTitle: null,
            roles: [],
            practitioner: {
              profileId: 'pr1',
              displayName: 'Dr. Dan Doctor, MD',
              specialization: null,
              isActive: true,
            },
          },
        ]),
      ),
    ),
  );
  return requests;
}

function Harness({ initial = {} }: { initial?: WeekSearch }) {
  const [search, setSearch] = useState<WeekSearch>(initial);
  return (
    <>
      <WeekViewPage search={search} onSearchChange={setSearch} />
      <output data-testid="url-state">{JSON.stringify(search)}</output>
    </>
  );
}
const urlState = () => JSON.parse(screen.getByTestId('url-state').textContent) as WeekSearch;
const heading = (range: string) =>
  screen.findByRole('heading', { level: 2, name: `Week of ${range}` });
const day = (name: string) => within(screen.getByRole('region', { name: new RegExp(name) }));
const asked = async (requests: URL[], name: string, value: string | null) => {
  await waitFor(() => {
    expect(requests.at(-1)?.searchParams.get(name) ?? null).toBe(value);
  });
};
const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });

beforeEach(() => {
  // 00:30 on Monday 7 December in Manila; still Sunday 6 December in New York (the runner).
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-06T16:30:00.000Z') });
  window.localStorage.clear();
  signIn();
});
afterEach(() => {
  vi.useRealTimers();
  sessionStore.set({ status: 'signed-out' });
});

describe('WeekViewPage: the week', () => {
  it('shows Monday to Sunday of the branch’s week, asking from Monday to Sunday', async () => {
    const requests = serve();
    const { container } = renderWithProviders(<Harness />);
    expect(screen.getByRole('heading', { level: 1, name: 'Appointments' })).toBeInTheDocument();
    await heading('Dec 7 – 13, 2026');
    await screen.findByText('1 appointment found');
    expect(requests[0]?.searchParams.get('from')).toBe('2026-12-07');
    expect(requests[0]?.searchParams.get('to')).toBe('2026-12-13');
    expect(requests[0]?.searchParams.has('date')).toBe(false);
    expect(requests[0]?.searchParams.get('branchId')).toBe(MAIN);
    expect(requests[0]?.searchParams.get('status')).toBe('scheduled,checked_in');
    expect(screen.getAllByRole('heading', { level: 3 }).map((item) => item.textContent)).toEqual([
      'Mon, Dec 7, 2026 · Today',
      'Tue, Dec 8, 2026',
      'Wed, Dec 9, 2026',
      'Thu, Dec 10, 2026',
      'Fri, Dec 11, 2026',
      'Sat, Dec 12, 2026',
      'Sun, Dec 13, 2026',
    ]);
    expect(day('Tue, Dec 8').getByText('No appointments')).toBeInTheDocument();
    expect(document.title).toBe('Appointments by week');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('keeps a Sunday evening in the branch in the week it ends', async () => {
    vi.setSystemTime(new Date('2026-12-13T12:00:00.000Z')); // Sunday 8 PM in Manila
    const requests = serve([]);
    renderWithProviders(<Harness />);
    await heading('Dec 7 – 13, 2026');
    await asked(requests, 'from', '2026-12-07');
  });

  it('shows the week that holds the day in the address', async () => {
    const requests = serve([]);
    renderWithProviders(<Harness initial={{ from: '2026-12-03' }} />);
    await heading('Nov 30 – Dec 6, 2026');
    await asked(requests, 'from', '2026-11-30');
  });

  it('moves a week back and forward, and to this week', async () => {
    const requests = serve([]);
    renderWithProviders(<Harness />);
    await heading('Dec 7 – 13, 2026');
    await user().click(screen.getByRole('button', { name: 'Next week' }));
    await asked(requests, 'from', '2026-12-14');
    expect(urlState().from).toBe('2026-12-14');
    await user().click(screen.getByRole('button', { name: 'Previous week' }));
    await asked(requests, 'from', '2026-12-07');
    // This week is not kept in the address: the view goes on following it.
    expect(urlState().from).toBeUndefined();
    await user().click(screen.getByRole('button', { name: 'Previous week' }));
    await asked(requests, 'from', '2026-11-30');
    await user().click(screen.getByRole('button', { name: 'This week' }));
    await asked(requests, 'from', '2026-12-07');
    expect(urlState().from).toBeUndefined();
  });

  it('reads every page before drawing, and keeps each day in time order', async () => {
    const requests = serve(
      [
        visit('a', '2026-12-07T01:00:00.000Z', '2026-12-07T01:30:00.000Z', named('Ana', 'Uno')),
        visit('b', '2026-12-07T02:00:00.000Z', '2026-12-07T02:30:00.000Z', named('Ben', 'Dos')),
        visit('c', '2026-12-09T01:00:00.000Z', '2026-12-09T01:30:00.000Z', named('Cai', 'Tres')),
      ],
      2,
    );
    renderWithProviders(<Harness />);
    await screen.findByText('3 appointments found');
    expect(requests.map((url) => url.searchParams.get('page'))).toEqual(['1', '2']);
    expect(
      day('Mon, Dec 7')
        .getAllByRole('link', { name: /AM to/ })
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/appointments/a', '/appointments/b']);
    const row = day('Wed, Dec 9').getByRole('listitem');
    // The week is narrow: a range that shares AM or PM says it once, and never wraps.
    expect(row).toHaveTextContent('9:00–9:30 AM');
    expect(within(row).getAllByText('9:00–9:30 AM')[0]).toHaveClass('num'); // tabular figures, no wrap
    expect(row).toHaveTextContent('Tres, Cai');
    expect(row).toHaveTextContent('Dr. Dan Doctor, MD');
    expect(row).toHaveTextContent('Scheduled');
    expect(within(row).getByRole('link', { name: '9:00 AM to 9:30 AM, Cai Tres' })).toHaveAttribute(
      'href',
      '/appointments/c',
    );
  });

  it('puts an appointment over midnight on its first day only', async () => {
    serve([visit('late', '2026-12-08T15:30:00.000Z', '2026-12-08T16:30:00.000Z')]);
    renderWithProviders(<Harness />);
    await screen.findByText('1 appointment found');
    expect(day('Tue, Dec 8').getByRole('listitem')).toHaveTextContent(
      '11:30 PM – 12:30 AM (next day)',
    );
    expect(day('Wed, Dec 9').queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('counts walk-ins instead of listing them', async () => {
    const walkIn = (id: string, startsAt: string) =>
      visit(id, startsAt, startsAt, { kind: 'walk_in', status: 'checked_in' });
    serve([
      walkIn('w1', '2026-12-07T00:45:00.000Z'),
      walkIn('w2', '2026-12-07T01:45:00.000Z'),
      walkIn('w3', '2026-12-08T01:45:00.000Z'),
    ]);
    renderWithProviders(<Harness />);
    await screen.findByText('2 walk-ins');
    expect(day('Mon, Dec 7').queryByRole('listitem')).not.toBeInTheDocument();
    expect(day('Mon, Dec 7').queryByText('No appointments')).not.toBeInTheDocument();
    expect(day('Tue, Dec 8').getByText('1 walk-in')).toBeInTheDocument();
  });

  it('opens a day in the day view with the same branch and filters', async () => {
    serve();
    renderWithProviders(<Harness initial={{ branch: ANNEX, practitioner: DAN, status: 'all' }} />);
    await screen.findByText('1 appointment found');
    expect(screen.getByRole('link', { name: 'Tue, Dec 8, 2026' })).toHaveAttribute(
      'href',
      `/appointments?branch=${ANNEX}&date=2026-12-08&practitioner=${DAN}&status=all`,
    );
    const views = screen.getByRole('navigation', { name: 'Calendar view' });
    expect(within(views).getByRole('link', { name: 'Day' })).toHaveAttribute(
      'href',
      `/appointments?branch=${ANNEX}&practitioner=${DAN}&status=all`,
    );
    expect(within(views).getByRole('link', { name: 'Week' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

describe('WeekViewPage: the layout (plans/17-ui-revamp.md §4)', () => {
  it('keeps the branch, practitioner, week and view choices in one filter bar', async () => {
    serve();
    renderWithProviders(<Harness />);
    await screen.findByText('1 appointment found');
    const filters = screen.getByRole('group', { name: 'Choose what to show' });
    expect(within(filters).getByRole('combobox', { name: 'Branch' })).toBeInTheDocument();
    expect(within(filters).getByRole('button', { name: 'Next week' })).toBeInTheDocument();
    expect(within(filters).getByRole('navigation', { name: 'Calendar view' })).toBeInTheDocument();
  });

  it('shows seven equal columns when there is room, a sideways row on tablets, a list on phones', async () => {
    serve();
    renderWithProviders(<Harness />);
    await screen.findByText('1 appointment found');
    const days = screen.getByTestId('week-days');
    expect(days.parentElement).toHaveClass('@container');
    expect(days).toHaveClass(
      'flex-col',
      'md:flex-row',
      'md:overflow-x-auto',
      '@6xl:grid',
      '@6xl:grid-cols-7',
    );
    for (const day of within(days).getAllByRole('region')) {
      expect(day).toHaveClass('md:w-64', 'md:shrink-0', '@6xl:w-auto');
    }
  });
});

describe('WeekViewPage: branch and filters', () => {
  it('remembers a chosen branch, and sends the practitioner and tab', async () => {
    const requests = serve([]);
    renderWithProviders(<Harness />);
    await user().selectOptions(await screen.findByRole('combobox', { name: 'Branch' }), 'Annex');
    await asked(requests, 'branchId', ANNEX);
    expect(readPreference('lastBranchId')).toBe(ANNEX);
    const filter = screen.getByRole('combobox', { name: 'Practitioner' });
    await within(filter).findByRole('option', { name: 'Dr. Dan Doctor, MD' });
    await user().selectOptions(filter, DAN);
    await asked(requests, 'practitionerMembershipId', DAN);
    await user().click(screen.getByRole('tab', { name: 'All' }));
    await asked(requests, 'status', null);
    expect(urlState()).toEqual({ branch: ANNEX, practitioner: DAN, status: 'all' });
  });

  it('offers no practitioner filter without directory.read', async () => {
    signIn({ permissions: ['appointments.read', 'branches.read'] });
    serve([]);
    renderWithProviders(<Harness />);
    await screen.findByText('No appointments this week.');
    expect(screen.queryByRole('combobox', { name: 'Practitioner' })).not.toBeInTheDocument();
  });

  it('says there are no appointments this week', async () => {
    serve([]);
    const { container } = renderWithProviders(<Harness />);
    expect(await screen.findByText('No appointments this week.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3, name: /Dec 7/ })).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows a failure with its request id and tries again', async () => {
    serve();
    let fail = true;
    server.use(
      http.get(`${API}/appointments`, () =>
        fail
          ? HttpResponse.json(
              { error: { status: 500, code: 'INTERNAL_ERROR', message: 'No', requestId: 'req-w' } },
              { status: 500 },
            )
          : HttpResponse.json({
              data: [appointmentAnswer()],
              meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
            }),
      ),
    );
    renderWithProviders(<Harness />);
    expect(await screen.findByText('Reference: req-w')).toBeInTheDocument();
    fail = false;
    await user().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('1 appointment found')).toBeInTheDocument();
  });

  it('says to add a branch when there is no active one', async () => {
    serve();
    server.use(
      http.get(`${API}/branches`, () =>
        HttpResponse.json({
          data: [],
          meta: { page: 1, pageSize: 100, totalItems: 0, totalPages: 0 },
        }),
      ),
    );
    renderWithProviders(<Harness />);
    expect(
      await screen.findByText('Add an active branch before booking appointments.'),
    ).toBeInTheDocument();
  });
});
