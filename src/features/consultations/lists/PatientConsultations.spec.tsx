import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import { createQueryClient } from '@/app/query-client.ts';
import { sessionStore } from '@/api/session/session-store.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { PatientConsultations } from './PatientConsultations.tsx';

const API = 'http://localhost:3000/api/v1';
const MAIN = 'a0000000-0000-4000-8000-000000000001';
const HAWAII = 'a0000000-0000-4000-8000-000000000002';

function signIn(permissions = ['encounters.read', 'patients.read']) {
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

const row = (over: Record<string, unknown> = {}) => ({
  id: 'en1',
  status: 'finalized',
  // 9:05 AM on 7 December in Manila.
  startedAt: '2026-12-07T01:05:00.000Z',
  finalizedAt: '2026-12-07T02:00:00.000Z',
  branch: { id: MAIN, name: 'Main' },
  practitioner: { membershipId: 'm1', profileId: 'p1', displayName: 'Dr. Dan Doctor, MD' },
  chiefComplaint: 'Cough for three days',
  diagnoses: [
    { icd10Code: 'J06.9', description: 'Acute upper respiratory infection', isPrimary: true },
    { icd10Code: null, description: 'Dehydration, mild', isPrimary: false },
  ],
  amendmentCount: 1,
  ...over,
});

/** The history (each read counted: every one is logged), the branches and the clinic. */
function serve(rows: unknown[] = [row()], total = rows.length) {
  const requests: URL[] = [];
  server.use(
    http.get(`${API}/patients/p1/encounters`, ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const page = Number(url.searchParams.get('page') ?? '1');
      const pageSize = Number(url.searchParams.get('pageSize') ?? '20');
      return HttpResponse.json({
        data: rows,
        meta: { page, pageSize, totalItems: total, totalPages: Math.ceil(total / pageSize) },
      });
    }),
    http.get(`${API}/branches`, () =>
      HttpResponse.json({
        data: [
          { id: MAIN, name: 'Main', timezone: null, isActive: true },
          { id: HAWAII, name: 'Hawaii', timezone: 'Pacific/Honolulu', isActive: false },
        ],
        meta: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
      }),
    ),
    http.get(`${API}/tenant`, () => HttpResponse.json({ data: { timezone: 'Asia/Manila' } })),
  );
  return requests;
}

const render = () =>
  renderWithProviders(<PatientConsultations patientId="p1" />, {
    queryClient: createQueryClient({
      onForbidden: () => undefined,
      onClinicLost: () => undefined,
      onTenantMismatch: () => undefined,
    }),
  });
const show = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Show consultations' }));
const list = () => screen.findByRole('list', { name: 'Consultations' });

beforeEach(() => {
  signIn();
});
afterEach(() => {
  sessionStore.set({ status: 'signed-out' });
});

describe('PatientConsultations (every read is logged, so nothing is read until asked)', () => {
  it('asks for nothing until Show consultations is pressed', async () => {
    const requests = serve();
    const user = userEvent.setup();
    const { container } = render();
    expect(screen.getByRole('heading', { name: 'Consultations' })).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(requests).toEqual([]);
    expect(await axe(container)).toHaveNoViolations();
    await show(user);
    await list();
    expect(requests).toHaveLength(1);
    expect(Object.fromEntries(requests[0]?.searchParams ?? [])).toEqual({
      page: '1',
      pageSize: '20',
    });
  });

  it('lists each one with its date in its branch’s zone, diagnoses primary first, and amendments', async () => {
    serve([
      row(),
      row({
        id: 'en2',
        status: 'draft',
        finalizedAt: null,
        startedAt: '2026-12-08T20:00:00.000Z',
        branch: { id: HAWAII, name: 'Hawaii' },
        chiefComplaint: null,
        diagnoses: [],
        amendmentCount: 0,
      }),
    ]);
    const user = userEvent.setup();
    const { container } = render();
    await show(user);
    const [first, second] = within(await list()).getAllByRole('listitem') as [
      HTMLElement,
      HTMLElement,
    ];
    const signed = within(first);
    expect(signed.getByRole('link', { name: /Mon, Dec 7, 2026, 9:05 AM/ })).toHaveAttribute(
      'href',
      '/consultations/en1',
    );
    expect(signed.getByText('Signed')).toBeInTheDocument();
    expect(signed.getByText('Cough for three days')).toBeInTheDocument();
    expect(
      signed.getByText('Acute upper respiratory infection (J06.9), primary'),
    ).toBeInTheDocument();
    expect(signed.getByText('Dehydration, mild')).toBeInTheDocument();
    expect(signed.getByText('1 amendment')).toBeInTheDocument();
    const draft = within(second);
    // 10:00 AM on 8 December in Honolulu.
    expect(draft.getByRole('link', { name: /Tue, Dec 8, 2026, 10:00 AM/ })).toBeInTheDocument();
    expect(draft.getByText('Hawaii (Pacific/Honolulu)')).toBeInTheDocument();
    expect(draft.getByText('In progress')).toBeInTheDocument();
    expect(draft.getByText('No diagnoses yet')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('adds voided ones on request, saying why each was voided is on its page', async () => {
    const requests = serve([row({ status: 'voided', finalizedAt: null })]);
    const user = userEvent.setup();
    render();
    await show(user);
    await list();
    await user.click(screen.getByRole('checkbox', { name: 'Show voided' }));
    await waitFor(() => {
      expect(requests.at(-1)?.searchParams.get('includeVoided')).toBe('true');
    });
    expect(within(await list()).getByText('Voided')).toBeInTheDocument();
  });

  it('moves between pages', async () => {
    const requests = serve([row()], 45);
    const user = userEvent.setup();
    render();
    await show(user);
    await list();
    await user.click(screen.getByRole('button', { name: /Next/ }));
    await waitFor(() => {
      expect(requests.at(-1)?.searchParams.get('page')).toBe('2');
    });
  });

  it('says when there are none', async () => {
    serve([]);
    const user = userEvent.setup();
    render();
    await show(user);
    expect(await screen.findByText('No consultations yet')).toBeInTheDocument();
  });

  it('shows a failed read with Try again, and reads again only when asked', async () => {
    let fail = true;
    const requests: URL[] = [];
    serve();
    server.use(
      http.get(`${API}/patients/p1/encounters`, ({ request }) => {
        requests.push(new URL(request.url));
        if (fail) {
          return HttpResponse.json(
            { error: { status: 500, code: 'INTERNAL_ERROR', message: 'x', requestId: 'r' } },
            { status: 500 },
          );
        }
        return HttpResponse.json({
          data: [row()],
          meta: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
        });
      }),
    );
    const user = userEvent.setup();
    render();
    await show(user);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(requests).toHaveLength(1);
    fail = false;
    await user.click(retry);
    await list();
    expect(requests).toHaveLength(2);
  });

  it('is not there at all without encounters.read', () => {
    signIn(['patients.read']);
    const { container } = render();
    expect(container).toBeEmptyDOMElement();
  });
});
