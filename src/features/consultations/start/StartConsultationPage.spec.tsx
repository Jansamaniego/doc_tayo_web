import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore, type Membership } from '@/api/session/session-store.ts';
import { appointmentAnswer } from '@/test/appointments.ts';
import { encounterAnswer } from '@/test/encounters.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { StartConsultationPage } from './StartConsultationPage.tsx';

const API = 'http://localhost:3000/api/v1';
const MAIN = 'a0000000-0000-4000-8000-000000000001';
const AP = 'ap000000-0000-4000-8000-000000000001';
const ALL = ['encounters.read', 'encounters.intake', 'appointments.read', 'directory.read'];
const clinic = (tenantId: string, tenantName: string): Membership => ({
  tenantId,
  tenantName,
  tenantStatus: 'active',
  membershipStatus: 'active',
  roles: [],
});
function signIn({ permissions = ALL, activeTenantId = 'clinic-a' } = {}) {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'me@example.com', fullName: 'Me' },
    memberships: [clinic('clinic-a', 'Sunrise Clinic'), clinic('clinic-b', 'Lakeside Clinic')],
    activeTenantId,
    permissions,
    platformRole: 'none',
    practitionerProfileId: null,
    membershipId: null,
  });
}
const member = (id: string, name: string) => ({
  membershipId: id,
  fullName: name,
  jobTitle: null,
  roles: [],
  practitioner: { profileId: `p-${id}`, displayName: name, specialization: null, isActive: true },
});
const errorBody = (status: number, code: string, details: unknown[] = []) =>
  HttpResponse.json(
    { error: { status, code, message: 'x', requestId: 'req-s', details } },
    { status },
  );
const checkedIn = appointmentAnswer({
  status: 'checked_in',
  checkedInAt: '2026-12-07T00:58:00.000Z',
});

interface Sent {
  body: unknown;
  key: string | null;
  tenant: string | null;
}

/**
 * The appointment, its consultations (`existing`, then `later` after a refusal), the practitioners and
 * the branch. `POST /encounters` answers with each reply in turn (201 once they run out).
 */
function setup({
  appointment = checkedIn,
  existing = [],
  later,
  replies = [],
}: {
  appointment?: ReturnType<typeof appointmentAnswer>;
  existing?: unknown[];
  later?: unknown[];
  replies?: (() => Response | Promise<Response>)[];
} = {}) {
  const sent: Sent[] = [];
  const asked = { lists: 0, directory: 0 };
  const page = <Item,>(data: Item[]) => ({
    data,
    meta: { page: 1, pageSize: 100, totalItems: data.length, totalPages: data.length ? 1 : 0 },
  });
  server.use(
    http.get(`${API}/appointments/${AP}`, () => HttpResponse.json({ data: appointment })),
    http.get(`${API}/encounters`, ({ request }) => {
      asked.lists += 1;
      expect(new URL(request.url).searchParams.get('appointmentId')).toBe(AP);
      return HttpResponse.json(page(asked.lists > 1 && later ? later : existing));
    }),
    http.get(`${API}/directory`, () => {
      asked.directory += 1;
      return HttpResponse.json(
        page([member('m1', 'Dr. Dan Doctor, MD'), member('m2', 'Dr. Ben Lim')]),
      );
    }),
    http.get(`${API}/branches/${MAIN}`, () =>
      HttpResponse.json({ data: { id: MAIN, name: 'Main', timezone: null, isActive: true } }),
    ),
    http.get(`${API}/tenant`, () => HttpResponse.json({ data: { timezone: 'Asia/Manila' } })),
    http.post(`${API}/encounters`, async ({ request }) => {
      sent.push({
        body: await request.json(),
        key: request.headers.get('idempotency-key'),
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      const reply = replies.shift();
      return reply
        ? reply()
        : HttpResponse.json({ data: encounterAnswer({ id: 'new-1' }) }, { status: 201 });
    }),
  );
  const onOpen = vi.fn();
  const view = renderWithProviders(<StartConsultationPage appointmentId={AP} onOpen={onOpen} />);
  return { sent, asked, onOpen, ...view };
}

const practitioner = () => screen.findByRole('combobox', { name: 'Practitioner' });
const ready = async () => {
  const select = await practitioner();
  await within(select).findByRole('option', { name: 'Dr. Ben Lim' });
  return select;
};
const start = () => userEvent.click(screen.getByRole('button', { name: 'Start consultation' }));
const shows = async (text: string) => {
  expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-07T01:10:00.000Z') });
  signIn();
});
afterEach(() => {
  vi.useRealTimers();
  sessionStore.set({ status: 'signed-out' });
});

describe('StartConsultationPage', () => {
  it('shows whom it is for, with the appointment’s practitioner chosen', async () => {
    const { container } = setup();
    const select = await ready();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Start a consultation' }),
    ).toBeInTheDocument();
    expect(document.title).toBe('Start a consultation');
    expect(screen.getByText('Juan Dela Cruz · P-000001')).toBeInTheDocument();
    expect(screen.getByText('Main · Mon, Dec 7, 2026 · 9:00 AM – 9:30 AM')).toBeInTheDocument();
    expect(select).toHaveValue('m1');
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      `/appointments/${AP}`,
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('opens the consultation the appointment already has, starting nothing', async () => {
    const { onOpen, sent } = setup({
      existing: [{ id: 'old-1', status: 'draft' }],
    });
    await waitFor(() => {
      expect(onOpen).toHaveBeenCalledWith('old-1');
    });
    expect(sent).toEqual([]);
  });

  it('does not count a voided consultation', async () => {
    const { onOpen } = setup({ existing: [{ id: 'gone', status: 'voided' }] });
    await ready();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('starts it with the chosen practitioner, a key and the opened clinic', async () => {
    const { sent, onOpen } = setup();
    await userEvent.selectOptions(await ready(), 'm2');
    await start();
    await waitFor(() => {
      expect(onOpen).toHaveBeenCalledWith('new-1');
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toEqual({
      patientId: 'p1',
      branchId: MAIN,
      practitionerMembershipId: 'm2',
      appointmentId: AP,
    });
    expect(sent[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent[0]?.tenant).toBe('clinic-a');
  });

  it('starts one for a double press, and reuses the key for a retry', async () => {
    let release: () => void = () => undefined;
    const held = () =>
      new Promise<Response>((resolve) => {
        release = () => {
          resolve(HttpResponse.json({ data: encounterAnswer({ id: 'new-1' }) }, { status: 201 }));
        };
      });
    const { sent, onOpen } = setup({ replies: [() => HttpResponse.error(), held] });
    await ready();
    await start();
    await shows('We could not connect. Check your internet connection and try again.');
    await start();
    await waitFor(() => {
      expect(sent).toHaveLength(2);
    });
    await userEvent.click(screen.getByRole('button', { name: 'Starting…' }));
    act(() => {
      release();
    });
    await waitFor(() => {
      expect(onOpen).toHaveBeenCalledTimes(1);
    });
    expect(sent).toHaveLength(2);
    expect(sent[1]?.key).toBe(sent[0]?.key);
  });

  it('opens the consultation someone else started meanwhile', async () => {
    const { onOpen } = setup({
      replies: [() => errorBody(409, 'CONFLICT')],
      later: [{ id: 'theirs', status: 'draft' }],
    });
    await ready();
    await start();
    await waitFor(() => {
      expect(onOpen).toHaveBeenCalledWith('theirs');
    });
  });

  it('says the appointment is no longer checked in', async () => {
    setup({ replies: [() => errorBody(409, 'CONFLICT')] });
    await ready();
    await start();
    await shows('This appointment is no longer checked in.');
    expect(screen.getByRole('link', { name: 'Open the appointment' })).toHaveAttribute(
      'href',
      `/appointments/${AP}`,
    );
  });

  it('links to an archived patient', async () => {
    setup({ replies: [() => errorBody(409, 'PATIENT_ARCHIVED')] });
    await ready();
    await start();
    await shows('This patient record is archived.');
    expect(screen.getByRole('link', { name: 'Open the patient record' })).toHaveAttribute(
      'href',
      '/patients/p1',
    );
  });

  it('says under the field that a practitioner cannot sign, and reads the list again', async () => {
    const { asked } = setup({ replies: [() => errorBody(422, 'NOT_A_PRACTITIONER')] });
    const select = await ready();
    const before = asked.directory;
    await start();
    await shows('This practitioner can no longer be chosen.');
    expect(select).toHaveValue('');
    expect(select).toHaveAccessibleDescription(/can no longer be chosen/);
    await waitFor(() => {
      expect(asked.directory).toBeGreaterThan(before);
    });
  });

  it('says the branch is closed', async () => {
    setup({
      replies: [
        () =>
          errorBody(400, 'VALIDATION_FAILED', [
            { field: 'branchId', code: 'INVALID_VALUE', message: 'x' },
          ]),
      ],
    });
    await ready();
    await start();
    await shows('This branch is closed.');
  });

  it('names the clinic when another was chosen meanwhile', async () => {
    const { sent } = setup({ replies: [() => errorBody(409, 'TENANT_MISMATCH')] });
    await ready();
    act(() => {
      signIn({ activeTenantId: 'clinic-b' });
    });
    await start();
    await shows(
      'This page was opened for Sunrise Clinic. You are now working in Lakeside Clinic. Nothing was saved.',
    );
    expect(sent[0]?.tenant).toBe('clinic-a');
  });

  it.each(['scheduled', 'cancelled', 'completed'])(
    'cannot start one for a %s appointment',
    async (status) => {
      const { sent } = setup({ appointment: appointmentAnswer({ status }) });
      await shows('Only a checked-in appointment can start a consultation.');
      expect(screen.queryByRole('button', { name: 'Start consultation' })).not.toBeInTheDocument();
      expect(sent).toEqual([]);
    },
  );

  it('says how to start one without an appointment in the address', async () => {
    // An unexpected request fails the test.
    renderWithProviders(<StartConsultationPage appointmentId={undefined} onOpen={vi.fn()} />);
    await shows('Start a consultation from a checked-in appointment.');
    expect(screen.getByRole('link', { name: 'Appointments' })).toHaveAttribute(
      'href',
      '/appointments',
    );
  });

  it('says it cannot find an unknown appointment', async () => {
    setup();
    server.use(http.get(`${API}/appointments/${AP}`, () => errorBody(404, 'NOT_FOUND')));
    await shows('We could not find this appointment');
  });

  it.each([
    ['appointments.read', 'You cannot see appointments, so you cannot start a consultation here.'],
    ['directory.read', 'You cannot see practitioners, so you cannot start a consultation here.'],
  ])('without %s says why', async (key, reason) => {
    signIn({ permissions: ALL.filter((permission) => permission !== key) });
    // An unexpected request fails the test.
    renderWithProviders(<StartConsultationPage appointmentId={AP} onOpen={vi.fn()} />);
    expect(await screen.findByText(reason)).toBeInTheDocument();
  });
});
