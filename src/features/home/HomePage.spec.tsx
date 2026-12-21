import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import { appointmentAnswer } from '@/test/appointments.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { HomePage } from './HomePage.tsx';

const API = 'http://localhost:3000/api/v1';
const MAIN = 'a0000000-0000-4000-8000-000000000001';
const OWNER = [
  'tenant.read',
  'tenant.settings.manage',
  'branches.read',
  'branches.manage',
  'members.read',
  'members.invite',
  'patients.read',
  'patients.manage',
  'appointments.read',
  'appointments.manage',
];
const RECEPTION = [
  'tenant.read',
  'patients.read',
  'patients.manage',
  'appointments.read',
  'appointments.manage',
];

function signIn({
  permissions = OWNER,
  membershipId = null,
  practitionerProfileId = null,
}: {
  permissions?: string[];
  membershipId?: string | null;
  practitionerProfileId?: string | null;
} = {}) {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'me@example.com', fullName: 'Dr. Olivia Owner' },
    memberships: [],
    activeTenantId: 'clinic-a',
    permissions,
    platformRole: 'none',
    practitionerProfileId,
    membershipId,
  });
}

/** 7 December 2026 in Manila: `hour` is the clinic's wall-clock hour. */
const at = (hour: number, minute = 0) =>
  new Date(Date.UTC(2026, 11, 7, hour - 8, minute)).toISOString();

function visit({
  id,
  hour,
  minute = 0,
  status = 'scheduled',
  firstName = 'Juan',
}: {
  id: string;
  hour: number;
  minute?: number;
  status?: string;
  firstName?: string;
}) {
  return appointmentAnswer({
    id,
    status,
    startsAt: at(hour, minute),
    endsAt: at(hour, minute + 30),
    patient: { id: `p-${id}`, patientNumber: 'P-000001', firstName, lastName: 'Santos' },
  });
}

/** Serves what Home reads; returns the appointment requests. */
function serve(appointments: unknown[] = []) {
  const requests: URL[] = [];
  const page = (data: unknown[]) => ({
    data,
    meta: { page: 1, pageSize: 100, totalItems: data.length, totalPages: data.length ? 1 : 0 },
  });
  server.use(
    http.get(`${API}/tenant`, () =>
      HttpResponse.json({ data: { name: 'Sunrise Clinic', timezone: 'Asia/Manila' } }),
    ),
    http.get(`${API}/branches`, () =>
      HttpResponse.json(page([{ id: MAIN, name: 'Main', timezone: null, isActive: true }])),
    ),
    http.get(`${API}/appointments`, ({ request }) => {
      requests.push(new URL(request.url));
      return HttpResponse.json(page(appointments));
    }),
  );
  return requests;
}

function renderHome() {
  return renderWithProviders(<HomePage fullName="Dr. Olivia Owner" clinicName="Sunrise Clinic" />);
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date(at(9, 10)) });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('HomePage greeting (plans/17-ui-revamp.md §4, Q5)', () => {
  it.each([
    [9, 'Good morning, Olivia.'],
    [14, 'Good afternoon, Olivia.'],
    [19, 'Good evening, Olivia.'],
  ])('greets by the hour in the clinic, not the computer (%i:00 in Manila)', async (hour, text) => {
    vi.setSystemTime(new Date(at(hour)));
    signIn();
    serve();
    renderHome();
    expect(await screen.findByRole('heading', { level: 1, name: text })).toBeInTheDocument();
  });

  it.each([
    ['Dra. Maya Multi', 'Maya'],
    ['Mr. Rey Reception', 'Rey'],
    ['Ana Cruz', 'Ana'],
    ['Dr Dan Doctor', 'Dan'],
  ])('skips a title before the first name (%s)', async (fullName, first) => {
    signIn();
    serve();
    renderWithProviders(<HomePage fullName={fullName} clinicName="Sunrise Clinic" />);
    expect(
      await screen.findByRole('heading', { level: 1, name: `Good morning, ${first}.` }),
    ).toBeInTheDocument();
  });

  it('names the day and the clinic under the greeting', async () => {
    signIn();
    serve();
    renderHome();
    const date = await screen.findByText('Mon, Dec 7, 2026');
    expect(date).toHaveClass('whitespace-nowrap');
    expect(date.closest('p')).toHaveTextContent('Sunrise Clinic');
  });
});

describe('HomePage up next and today', () => {
  const day = [
    visit({ id: 'a1', hour: 8, status: 'completed', firstName: 'Earlier' }),
    visit({ id: 'a2', hour: 9, minute: 30, firstName: 'Maria' }),
    visit({ id: 'a3', hour: 10, status: 'checked_in', firstName: 'Later' }),
    visit({ id: 'a4', hour: 11, status: 'no_show', firstName: 'Missed' }),
    visit({ id: 'a5', hour: 12, status: 'cancelled', firstName: 'Cancelled' }),
  ];

  it("shows the clinic's next patient to the front desk, with a way to open the appointment", async () => {
    signIn({ permissions: RECEPTION });
    const requests = serve(day);
    renderHome();
    const next = await screen.findByRole('region', { name: 'Up next' });
    expect(await within(next).findByText('9:30 AM')).toHaveClass('num');
    expect(next).toHaveTextContent('Santos, Maria');
    expect(within(next).getByRole('link', { name: 'Open appointment' })).toHaveAttribute(
      'href',
      '/appointments/a2',
    );
    const asked = requests[0];
    expect(asked?.searchParams.get('date')).toBe('2026-12-07');
    expect(asked?.searchParams.get('branchId')).toBe(MAIN);
    expect(asked?.searchParams.has('practitionerMembershipId')).toBe(false);
  });

  it('shows a doctor their own next patient', async () => {
    signIn({
      permissions: [...RECEPTION, 'directory.read'],
      membershipId: 'm-me',
      practitionerProfileId: 'pr-me',
    });
    const requests = serve(day);
    renderHome();
    await screen.findByText('Santos, Maria');
    expect(requests[0]?.searchParams.get('practitionerMembershipId')).toBe('m-me');
  });

  it('counts the day: booked leaves out cancelled, checked in counts those seen', async () => {
    signIn();
    serve(day);
    renderHome();
    const today = await screen.findByRole('region', { name: 'Today' });
    await within(today).findByText('4');
    const figure = (label: string) => within(today).getByText(label).closest('div');
    expect(figure('Booked')).toHaveTextContent('4');
    expect(figure('Checked in')).toHaveTextContent('2');
    expect(figure('No-show')).toHaveTextContent('1');
  });

  it('says so when nobody else is booked today', async () => {
    signIn();
    serve([visit({ id: 'a1', hour: 8, status: 'completed' })]);
    renderHome();
    expect(await screen.findByText('No one else is booked today.')).toBeInTheDocument();
  });

  it('asks for no appointments without appointments.read, and shows neither section', async () => {
    signIn({ permissions: ['tenant.read', 'patients.read'] });
    const requests = serve(day);
    renderHome();
    await screen.findByRole('heading', { level: 1, name: 'Good morning, Olivia.' });
    expect(screen.queryByRole('region', { name: 'Up next' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Today' })).not.toBeInTheDocument();
    expect(requests).toEqual([]);
  });
});

describe('HomePage quick actions and getting started', () => {
  it('offers what the role may do, the first one primary', async () => {
    signIn({ permissions: RECEPTION });
    serve();
    renderHome();
    const actions = await screen.findByRole('region', { name: 'Quick actions' });
    const links = within(actions).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Book an appointment',
      'Register a patient',
      'Find a patient',
    ]);
    expect(links[0]).toHaveAttribute('href', '/appointments/new');
    expect(links[0]).toHaveClass('bg-primary');
    expect(links[1]).not.toHaveClass('bg-primary');
  });

  it('hides an action the role may not take', async () => {
    signIn({ permissions: ['tenant.read', 'patients.read'] });
    serve();
    renderHome();
    const actions = await screen.findByRole('region', { name: 'Quick actions' });
    expect(
      within(actions)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Find a patient']);
  });

  it('shows getting started, as links, only to someone who can do the steps', async () => {
    signIn();
    serve();
    renderHome();
    const steps = await screen.findByRole('list', { name: 'Getting started' });
    expect(within(steps).getByRole('link', { name: /Add your branches/ })).toHaveAttribute(
      'href',
      '/clinic/branches',
    );
    expect(within(steps).getAllByRole('listitem')).toHaveLength(3);
  });

  it('shows no getting started to the front desk', async () => {
    signIn({ permissions: RECEPTION });
    serve();
    renderHome();
    await screen.findByRole('region', { name: 'Quick actions' });
    expect(screen.queryByRole('list', { name: 'Getting started' })).not.toBeInTheDocument();
  });

  it('never promises features with "coming soon", and has no accessibility violations', async () => {
    signIn();
    serve([visit({ id: 'a2', hour: 9, minute: 30, firstName: 'Maria' })]);
    const { container } = renderHome();
    await screen.findByText('Santos, Maria');
    expect(container.textContent).not.toMatch(/coming soon/i);
    expect(await axe(container)).toHaveNoViolations();
  });
});
