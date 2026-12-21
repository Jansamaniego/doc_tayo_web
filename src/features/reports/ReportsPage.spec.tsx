import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import * as download from '@/lib/download.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';
import { mockWideScreen } from '@/test/wide-screen.ts';

import type { ReportSearch } from './report-search.ts';
import { ReportsPage, type ReportKind } from './ReportsPage.tsx';

const API = 'http://localhost:3000/api/v1';
const MAIN = 'a0000000-0000-4000-8000-000000000001';

mockWideScreen();

function signIn(permissions = ['reports.read', 'branches.read']) {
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

const counts = (total: number, noShowRate: number | null = null) => ({
  total,
  byStatus: { scheduled: 0, checked_in: 0, completed: total, cancelled: 0, no_show: 0 },
  walkIns: 0,
  remindersSent: 0,
  noShowRate,
});

interface Answer {
  rows: object[];
  totals: object;
}
const appointments = (over: Partial<Answer> = {}): Answer => ({
  rows: [{ key: '2026-12-02', label: '2026-12-02', ...counts(3, 0.25) }],
  totals: counts(3, 0.25),
  ...over,
});

function serve({
  answer = appointments(),
  reply,
}: { answer?: Answer; reply?: () => Response } = {}) {
  const requests: URL[] = [];
  server.use(
    http.get(`${API}/reports/:report`, ({ request }) => {
      requests.push(new URL(request.url));
      return reply ? reply() : HttpResponse.json({ data: answer });
    }),
    http.get(`${API}/tenant`, () => HttpResponse.json({ data: { timezone: 'Asia/Manila' } })),
    http.get(`${API}/branches`, () =>
      HttpResponse.json({
        data: [{ id: MAIN, name: 'Main', timezone: null, isActive: true }],
        meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      }),
    ),
  );
  return requests;
}

const changes: ReportSearch[] = [];
const EMPTY: ReportSearch = {
  from: undefined,
  to: undefined,
  groupBy: undefined,
  branchId: undefined,
};
const render = (report: ReportKind = 'appointments', search: Partial<ReportSearch> = {}) =>
  renderWithProviders(
    <ReportsPage
      report={report}
      search={{ ...EMPTY, ...search }}
      onSearchChange={(next) => changes.push(next)}
    />,
  );
const table = () => screen.findByRole('table');
const total = (name: string) =>
  screen.getByText(name, { selector: 'dt' }).nextElementSibling?.textContent;
const query = (requests: URL[]) => Object.fromEntries(requests.at(-1)?.searchParams ?? []);

beforeEach(() => {
  signIn();
  changes.length = 0;
  // 1 AM on the 22nd in Manila, still the 21st in New York.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T17:00:00.000Z') });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStore.set({ status: 'signed-out' });
});

describe('ReportsPage', () => {
  it('asks for this month so far, by the clinic’s calendar, grouped by day', async () => {
    const requests = serve();
    const { container } = render();
    await table();
    expect(requests).toHaveLength(1);
    expect(requests[0]?.pathname).toBe('/api/v1/reports/appointments');
    expect(query(requests)).toEqual({ from: '2026-12-01', to: '2026-12-22', groupBy: 'day' });
    expect(screen.getByRole('combobox', { name: 'Period' })).toHaveValue('thisMonth');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows the totals, and every day with zeros where there is no data', async () => {
    serve();
    render();
    const rows = within(await table()).getAllByRole('row');
    expect(rows).toHaveLength(23); // the header and 22 days
    expect(rows[1]).toHaveTextContent('Dec 1, 2026');
    expect(rows[2]).toHaveTextContent('Dec 2, 2026');
    expect(rows[2]).toHaveTextContent('25%');
    expect(rows[1]).toHaveTextContent('—');
    expect(total('Total')).toBe('3');
    expect(total('No-show rate')).toBe('25%');
    expect(total('Reminders sent')).toBe('0');
  });

  it('draws the chart, hidden from screen readers since the table says it all', async () => {
    serve();
    const { container } = render();
    await table();
    expect(screen.getByRole('figure', { name: 'Appointments per day' })).toBeInTheDocument();
    expect(container.querySelectorAll('figure rect')).toHaveLength(1);
    expect(container.querySelector('figure svg')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('[style]')).toBeNull();
  });

  it('shows a rate of null as a dash, never 0%', async () => {
    serve({ answer: appointments({ rows: [], totals: counts(0) }) });
    render();
    await table();
    expect(total('No-show rate')).toBe('—');
  });

  it('sends the address’s period, grouping and branch', async () => {
    const requests = serve({ answer: appointments({ rows: [] }) });
    render('appointments', {
      from: '2026-01-05',
      to: '2026-02-10',
      groupBy: 'month',
      branchId: MAIN,
    });
    const rows = within(await table()).getAllByRole('row');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Month'),
      expect.stringContaining('Jan 2026'),
      expect.stringContaining('Feb 2026'),
    ]);
    expect(query(requests)).toEqual({
      from: '2026-01-05',
      to: '2026-02-10',
      groupBy: 'month',
      branchId: MAIN,
    });
    expect(screen.getByRole('combobox', { name: 'Period' })).toHaveValue('custom');
  });

  it('puts a chosen period, grouping and branch in the address', async () => {
    serve();
    render();
    const user = userEvent.setup();
    await table();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Period' }), 'lastMonth');
    expect(changes.at(-1)).toEqual({ ...EMPTY, from: '2026-11-01', to: '2026-11-30' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Group by' }), 'service');
    expect(changes.at(-1)).toEqual({ ...EMPTY, groupBy: 'service' });
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Branch' }), MAIN);
    expect(changes.at(-1)).toEqual({ ...EMPTY, branchId: MAIN });
  });

  it('keeps the period, the grouping, the branch and a custom range in one filter bar', async () => {
    serve();
    render();
    await table();
    const bar = screen.getByRole('group', { name: 'Report filters' });
    expect(within(bar).getByRole('combobox', { name: 'Period' })).toBeInTheDocument();
    expect(within(bar).getByRole('combobox', { name: 'Group by' })).toBeInTheDocument();
    expect(await within(bar).findByRole('combobox', { name: 'Branch' })).toBeInTheDocument();
    await userEvent
      .setup()
      .selectOptions(within(bar).getByRole('combobox', { name: 'Period' }), 'custom');
    expect(within(bar).getByRole('group', { name: 'Dates' })).toBeInTheDocument();
  });

  it('offers the two date fields for a custom range', async () => {
    serve();
    render();
    await table();
    expect(screen.queryByRole('group', { name: 'Dates' })).not.toBeInTheDocument();
    const user = userEvent.setup();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Period' }), 'custom');
    // The range is one button; its From and To open from it.
    await user.click(within(screen.getByRole('group', { name: 'Dates' })).getByRole('button'));
    const dialog = await screen.findByRole('dialog', { name: 'Dates' });
    expect(within(dialog).getByRole('group', { name: 'From' })).toBeInTheDocument();
    expect(within(dialog).getByRole('group', { name: 'To' })).toBeInTheDocument();
  });

  it('asks for nothing while the end is before the start, and says so', async () => {
    const requests = serve();
    render('appointments', { from: '2026-12-10', to: '2026-12-01' });
    expect(
      await screen.findByText('The end date must be on or after the start date.'),
    ).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });

  it('shows the API’s message for a range it refuses', async () => {
    serve({
      reply: () =>
        HttpResponse.json(
          {
            error: {
              status: 400,
              code: 'VALIDATION_FAILED',
              message: 'x',
              requestId: 'req-7',
              details: [{ field: 'to', code: 'x', message: 'The range is at most 366 days' }],
            },
          },
          { status: 400 },
        ),
    });
    render('appointments', { from: '2024-01-01', to: '2026-12-01' });
    expect(await screen.findByText('The range is at most 366 days')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Dates' })).toBeInTheDocument();
  });

  it('names a service-less group, and shows named groups as the API gave them', async () => {
    serve({
      answer: appointments({ rows: [{ key: null, label: 'No service', ...counts(2) }] }),
    });
    render('appointments', { groupBy: 'service' });
    const rows = within(await table()).getAllByRole('row');
    expect(rows).toHaveLength(2);
    expect(rows[1]).toHaveTextContent('No service');
  });

  it('says so when no group has data', async () => {
    serve({ answer: appointments({ rows: [], totals: counts(0) }) });
    render('appointments', { groupBy: 'practitioner' });
    expect(await screen.findByText('Nothing in this period')).toBeInTheDocument();
  });

  it('has no branch choice without branches.read', async () => {
    signIn(['reports.read']);
    serve();
    render();
    await table();
    expect(screen.queryByRole('combobox', { name: 'Branch' })).not.toBeInTheDocument();
  });

  it('counts consultations, with the note that each has its own date', async () => {
    const none = { started: 4, signed: 3, voided: 1, amended: 2, prescriptionsIssued: 5 };
    const requests = serve({ answer: { rows: [], totals: none } });
    render('consultations', { groupBy: 'service' });
    await table();
    // Not a grouping this report has.
    expect(query(requests).groupBy).toBe('day');
    expect(total('Prescriptions issued')).toBe('5');
    expect(screen.getByText(/counted on the day it happened/)).toBeInTheDocument();
  });

  it('counts patients, by day or month only and with no branch', async () => {
    const requests = serve({
      answer: { rows: [], totals: { registered: 7, activeTotal: 40 } },
    });
    const { container } = render('patients', { branchId: MAIN, groupBy: 'month' });
    await table();
    expect(query(requests)).not.toHaveProperty('branchId');
    expect(total('Registered')).toBe('7');
    expect(total('Active at the end of the period')).toBe('40');
    expect(screen.queryByRole('combobox', { name: 'Branch' })).not.toBeInTheDocument();
    const groups = within(screen.getByRole('combobox', { name: 'Group by' })).getAllByRole(
      'option',
    );
    expect(groups.map((option) => option.textContent)).toEqual(['Day', 'Month']);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('links the three reports, keeping the period and branch', async () => {
    serve();
    render('appointments', { from: '2026-12-01', to: '2026-12-05', groupBy: 'service' });
    const tabs = screen.getByRole('navigation', { name: 'Report types' });
    expect(within(tabs).getByRole('link', { name: 'Appointments' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(tabs).getByRole('link', { name: 'Consultations' })).toHaveAttribute(
      'href',
      '/reports/consultations?from=2026-12-01&to=2026-12-05',
    );
    await table();
  });

  it('downloads the rows on screen as CSV', async () => {
    const save = vi.spyOn(download, 'saveBlob').mockImplementation(() => undefined);
    serve({ answer: appointments({ rows: [{ key: 'p1', label: '=Dr. X', ...counts(3, 0.5) }] }) });
    render('appointments', { groupBy: 'practitioner' });
    await table();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Download CSV' }));
    const saved = save.mock.calls[0]?.[0];
    expect(saved?.fileName).toBe('appointments-2026-12-01-to-2026-12-22.csv');
    await waitFor(async () => {
      expect(await saved?.blob.text()).toBe(
        'Practitioner,Total,Completed,Cancelled,No-shows,Walk-ins,No-show rate,Reminders sent\r\n' +
          "'=Dr. X,3,3,0,0,0,50%,0\r\n",
      );
    });
  });
});
