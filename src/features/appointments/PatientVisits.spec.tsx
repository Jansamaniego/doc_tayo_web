import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import { appointmentAnswer } from '@/test/appointments.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { PatientVisits } from './PatientVisits.tsx';

const API = 'http://localhost:3000/api/v1';
const MAIN = 'a0000000-0000-4000-8000-000000000001';
const HAWAII = 'a0000000-0000-4000-8000-000000000002';

function signIn(permissions = ['appointments.read', 'directory.read']) {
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

/** `total` visits, newest first, in the pages asked for. */
function serve(visits: unknown[] = [appointmentAnswer()], total = visits.length) {
  const requests: URL[] = [];
  const branchRequests: URL[] = [];
  server.use(
    http.get(`${API}/patients/p1/appointments`, ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const page = Number(url.searchParams.get('page') ?? '1');
      const pageSize = Number(url.searchParams.get('pageSize') ?? '20');
      return HttpResponse.json({
        data: visits,
        meta: { page, pageSize, totalItems: total, totalPages: Math.ceil(total / pageSize) },
      });
    }),
    http.get(`${API}/branches`, ({ request }) => {
      branchRequests.push(new URL(request.url));
      const data = [
        { id: MAIN, name: 'Main', timezone: null, isActive: true },
        { id: HAWAII, name: 'Hawaii', timezone: 'Pacific/Honolulu', isActive: false },
      ];
      return HttpResponse.json({
        data,
        meta: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
      });
    }),
    http.get(`${API}/tenant`, () => HttpResponse.json({ data: { timezone: 'Asia/Manila' } })),
  );
  return { requests, branchRequests };
}

const render = () => renderWithProviders(<PatientVisits patientId="p1" />);
const rows = () => screen.findByRole('list', { name: 'Visits' });
const last = (requests: URL[]) => requests.at(-1)?.searchParams;

beforeEach(() => {
  signIn();
});
afterEach(() => {
  vi.restoreAllMocks();
  sessionStore.set({ status: 'signed-out' });
});

describe('PatientVisits', () => {
  it('is not there, and asks nothing, without appointments.read', () => {
    signIn(['patients.read']);
    // An unexpected request fails the test.
    const { container } = render();
    expect(container).toBeEmptyDOMElement();
  });

  it('starts on Upcoming: still scheduled, 20 a page', async () => {
    const { requests } = serve();
    const { container } = render();
    expect(screen.getByRole('region', { name: 'Visits' })).toBeInTheDocument();
    await rows();
    expect(last(requests)?.get('status')).toBe('scheduled');
    expect(last(requests)?.get('pageSize')).toBe('20');
    expect(last(requests)?.get('page')).toBe('1');
    expect(screen.getByRole('tab', { name: 'Upcoming' })).toHaveAttribute('aria-selected', 'true');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows every status under History', async () => {
    const { requests } = serve();
    render();
    await rows();
    await userEvent.click(screen.getByRole('tab', { name: 'History' }));
    await waitFor(() => {
      expect(last(requests)?.has('status')).toBe(false);
    });
  });

  it('shows each visit in its own branch’s time, naming deactivated branches too', async () => {
    const { branchRequests } = serve([
      appointmentAnswer({ id: 'm' }),
      appointmentAnswer({ id: 'h', branchId: HAWAII, status: 'cancelled', service: null }),
    ]);
    render();
    const [main, hawaii] = within(await rows()).getAllByRole('listitem') as [
      HTMLElement,
      HTMLElement,
    ];
    expect(main).toHaveTextContent('Mon, Dec 7, 2026');
    expect(main).toHaveTextContent('9:00 AM – 9:30 AM');
    expect(main).toHaveTextContent('Main');
    expect(main).toHaveTextContent('Dr. Dan Doctor, MD');
    expect(main).toHaveTextContent('Follow-up');
    expect(main).toHaveTextContent('Annual check-up');
    expect(main).toHaveTextContent('Scheduled');
    expect(
      within(main).getByRole('link', { name: 'Mon, Dec 7, 2026, 9:00 AM to 9:30 AM' }),
    ).toHaveAttribute('href', '/appointments/m');
    expect(hawaii).toHaveTextContent('Sun, Dec 6, 2026');
    expect(hawaii).toHaveTextContent('3:00 PM – 3:30 PM');
    expect(hawaii).toHaveTextContent('Hawaii (Pacific/Honolulu)');
    expect(hawaii).toHaveTextContent('No service');
    expect(hawaii).toHaveTextContent('Cancelled');
    // Every branch, not only the active ones.
    expect(branchRequests[0]?.searchParams.has('isActive')).toBe(false);
  });

  it('never shows a time for a branch it cannot find', async () => {
    serve([appointmentAnswer({ branchId: 'a0000000-0000-4000-8000-00000000000f' })]);
    render();
    const row = within(await rows()).getByRole('listitem');
    expect(row).toHaveTextContent('Unknown branch');
    expect(row).toHaveTextContent('Time not available');
    expect(row).not.toHaveTextContent(/\d:\d{2} (AM|PM)/);
  });

  it('pages through the visits, and starts again when the tab changes', async () => {
    const { requests } = serve([appointmentAnswer()], 45);
    render();
    await rows();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(last(requests)?.get('page')).toBe('2');
    });
    await userEvent.click(screen.getByRole('tab', { name: 'History' }));
    await waitFor(() => {
      expect(last(requests)?.has('status')).toBe(false);
    });
    expect(last(requests)?.get('page')).toBe('1');
  });

  // The list is empty while it loads, and one tab is often shorter than the other. A page that gets
  // shorter is scrolled back by the browser, so everything on screen jumps. jsdom measures nothing,
  // so the height is given here.
  it.each([
    ['the tab', () => userEvent.click(screen.getByRole('tab', { name: 'History' }))],
    ['the page', () => userEvent.click(screen.getByRole('button', { name: 'Next' }))],
    ['the page size', () => userEvent.selectOptions(screen.getByLabelText('Per page'), '50')],
  ])('does not get shorter when %s changes', async (_name, change) => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(640);
    serve([appointmentAnswer()], 45);
    render();
    await rows();
    const area = screen.getByTestId('visits-area');
    expect(area.style.minHeight).toBe('');
    await change();
    expect(area.style.minHeight).toBe('640px');
    await rows();
    expect(area.style.minHeight).toBe('640px');
  });

  it.each([
    ['Upcoming', 'No upcoming visits'],
    ['History', 'No visits yet'],
  ])('says there is nothing under %s', async (tab, words) => {
    serve([]);
    render();
    await userEvent.click(screen.getByRole('tab', { name: tab }));
    expect(await screen.findByText(words)).toBeInTheDocument();
  });

  it('shows a failure with its request id and tries again', async () => {
    serve();
    let fail = true;
    server.use(
      http.get(`${API}/patients/p1/appointments`, () =>
        fail
          ? HttpResponse.json(
              { error: { status: 500, code: 'INTERNAL_ERROR', message: 'No', requestId: 'req-v' } },
              { status: 500 },
            )
          : HttpResponse.json({
              data: [appointmentAnswer()],
              meta: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
            }),
      ),
    );
    render();
    expect(await screen.findByText('Reference: req-v')).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await rows()).toBeInTheDocument();
  });
});
