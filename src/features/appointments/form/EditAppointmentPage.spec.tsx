import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore, type Membership } from '@/api/session/session-store.ts';
import { notify } from '@/design-system/components/toast.tsx';
import { appointmentAnswer } from '@/test/appointments.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { EditAppointmentPage } from './EditAppointmentPage.tsx';

const API = 'http://localhost:3000/api/v1';
const MAIN = 'a0000000-0000-4000-8000-000000000001';
const ALL = ['appointments.read', 'appointments.manage', 'directory.read', 'services.read'];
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
const member = (n: number, name: string) => ({
  membershipId: `m${n}`,
  fullName: name,
  jobTitle: null,
  roles: [],
  practitioner: { profileId: `pr${n}`, displayName: name, specialization: null, isActive: true },
});
const errorBody = (status: number, code: string, details: unknown[] = []) =>
  HttpResponse.json(
    { error: { status, code, message: 'x', requestId: 'req-e', details } },
    { status },
  );

interface Sent {
  body: unknown;
  tenant: string | null;
}

/**
 * The appointment (9:00 to 9:30 on 7 December, Dr. Dan, Follow-up) and the pickers. `PATCH` answers
 * with each reply in turn (200 once they run out); `laterReads` is what a second read returns.
 */
function setup({
  appointment = {},
  replies = [],
  laterReads,
}: {
  appointment?: Record<string, unknown>;
  replies?: (() => Response)[];
  laterReads?: () => Response;
} = {}) {
  const sent: Sent[] = [];
  const asked = { reads: 0, directory: 0, services: 0, hours: [] as URL[] };
  const page = <Item,>(data: Item[]) => ({
    data,
    meta: { page: 1, pageSize: 100, totalItems: data.length, totalPages: data.length ? 1 : 0 },
  });
  server.use(
    http.get(`${API}/appointments/ap1`, () => {
      asked.reads += 1;
      if (asked.reads > 1 && laterReads) return laterReads();
      return HttpResponse.json({ data: appointmentAnswer({ id: 'ap1', ...appointment }) });
    }),
    http.get(`${API}/branches/${MAIN}`, () =>
      HttpResponse.json({ data: { id: MAIN, name: 'Main', timezone: null, isActive: true } }),
    ),
    http.get(`${API}/tenant`, () => HttpResponse.json({ data: { timezone: 'Asia/Manila' } })),
    http.get(`${API}/directory`, () => {
      asked.directory += 1;
      return HttpResponse.json(page([member(1, 'Dr. Dan Doctor, MD'), member(2, 'Dr. Ben Lim')]));
    }),
    http.get(`${API}/services`, () => {
      asked.services += 1;
      return HttpResponse.json(
        page([
          { id: 's1', name: 'Follow-up', defaultDurationMinutes: 15, isActive: true },
          { id: 's2', name: 'Procedure', defaultDurationMinutes: 90, isActive: true },
        ]),
      );
    }),
    http.get(`${API}/practitioners/:profileId/availability`, ({ request }) => {
      asked.hours.push(new URL(request.url));
      return HttpResponse.json({
        data: { date: '2026-12-07', timeZone: 'Asia/Manila', intervals: [] },
      });
    }),
    http.patch(`${API}/appointments/ap1`, async ({ request }) => {
      sent.push({
        body: await request.json(),
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      const reply = replies.shift();
      return reply
        ? reply()
        : HttpResponse.json({ data: appointmentAnswer({ id: 'ap1', version: 2 }) });
    }),
  );
  const onSaved = vi.fn();
  const view = renderWithProviders(<EditAppointmentPage appointmentId="ap1" onSaved={onSaved} />);
  return { sent, asked, onSaved, ...view };
}

const group = (name: RegExp) => within(screen.getByRole('group', { name }));
const practitioner = () => screen.getByRole('combobox', { name: 'Practitioner' });
const service = () => screen.getByRole('combobox', { name: 'Service' });
const purpose = () => screen.getByRole('textbox', { name: /Purpose of visit/ });
const ready = async () => {
  const select = await screen.findByRole('combobox', { name: 'Service' });
  await within(select).findByRole('option', { name: 'Procedure' });
};
const timeShown = (field: RegExp) =>
  ['Hour', 'Minute', 'AM or PM']
    .map((part) => group(field).getByLabelText<HTMLSelectElement>(part).value)
    .join(' ');
const startHour = (hour: string) =>
  userEvent.selectOptions(group(/^Start/).getByLabelText('Hour'), hour);
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
const shows = async (text: string) => {
  expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
};

/** The confirmations shown. */
let confirmed: MockInstance<typeof notify.success>;

beforeEach(() => {
  // 00:30 on 7 December in Manila.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-06T16:30:00.000Z') });
  confirmed = vi.spyOn(notify, 'success');
  signIn();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStore.set({ status: 'signed-out' });
});

describe('EditAppointmentPage: the form', () => {
  it('opens on a fresh read, filled in, without branch, patient or kind', async () => {
    const { container, asked } = setup();
    await ready();
    expect(screen.getByRole('heading', { level: 1, name: 'Edit appointment' })).toBeInTheDocument();
    expect(document.title).toBe('Edit appointment');
    expect(asked.reads).toBe(1);
    expect(screen.getByText('Juan Dela Cruz · P-000001 · Main')).toBeInTheDocument();
    expect(
      screen.getByText(
        'To change the branch or the patient, cancel this appointment and book again.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Branch' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /^Patient/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(practitioner()).toHaveValue('m1');
    });
    expect(service()).toHaveValue('s1');
    expect(group(/^Date/).getByLabelText('Day')).toHaveValue('7');
    expect(timeShown(/^Start/)).toBe('9 00 AM');
    expect(timeShown(/^End/)).toBe('9 30 AM');
    expect(purpose()).toHaveValue('Annual check-up');
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      '/appointments/ap1',
    );
    expect(await screen.findByText('This appointment’s own time counts as booked.')).toBeVisible();
    expect(await axe(container)).toHaveNoViolations();
  });

  it.each([
    ['a walk-in', { kind: 'walk_in', status: 'checked_in' }],
    ['a checked-in appointment', { status: 'checked_in' }],
    ['a cancelled appointment', { status: 'cancelled' }],
    ['a completed appointment', { status: 'completed' }],
  ])('says %s cannot be changed, and asks for no choices', async (_name, appointment) => {
    const { asked, sent } = setup({ appointment });
    expect(await screen.findByText('This appointment cannot be changed.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the appointment' })).toHaveAttribute(
      'href',
      '/appointments/ap1',
    );
    expect([asked.directory, asked.services, sent.length]).toEqual([0, 0, 0]);
  });

  it.each([
    ['directory.read', 'You cannot see practitioners, so you cannot edit appointments.'],
    ['services.read', 'You cannot see services, so you cannot edit appointments.'],
  ])('without %s says why it cannot be edited', async (key, reason) => {
    signIn({ permissions: ALL.filter((permission) => permission !== key) });
    const { asked } = setup();
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect([asked.directory, asked.services]).toEqual([0, 0]);
  });

  it('keeps a service that is no longer offered, and says so', async () => {
    setup({ appointment: { service: { id: 'old', name: 'Old service' } } });
    await ready();
    expect(service()).toHaveValue('old');
    expect(
      within(service()).getByRole('option', { name: 'Old service (no longer offered)' }),
    ).toBeInTheDocument();
    expect(timeShown(/^End/)).toBe('9 30 AM');
  });

  it('shows a practitioner who is no longer in the list', async () => {
    setup({
      appointment: {
        practitioner: { membershipId: 'gone', profileId: 'prg', displayName: 'Dr. Gone' },
      },
    });
    await ready();
    await waitFor(() => {
      expect(practitioner()).toHaveValue('gone');
    });
    expect(
      within(practitioner()).getByRole('option', { name: 'Dr. Gone (not in the list)' }),
    ).toBeInTheDocument();
  });

  it('keeps the booked length when moved, and takes a chosen service’s length', async () => {
    setup();
    await ready();
    await startHour('10');
    expect(timeShown(/^End/)).toBe('10 30 AM');
    await userEvent.selectOptions(service(), 's2');
    expect(timeShown(/^End/)).toBe('11 30 AM');
    await userEvent.selectOptions(service(), 's1');
    expect(timeShown(/^End/)).toBe('10 30 AM');
  });
});

describe('EditAppointmentPage: saving', () => {
  it('sends only the new times with the version, in the opened clinic', async () => {
    const { sent, onSaved } = setup({ appointment: { version: 3 } });
    await ready();
    await startHour('10');
    await save();
    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(sent).toEqual([
      {
        body: {
          version: 3,
          startsAt: '2026-12-07T02:00:00.000Z',
          endsAt: '2026-12-07T02:30:00.000Z',
        },
        tenant: 'clinic-a',
      },
    ]);
    expect(confirmed).toHaveBeenCalledWith('Appointment changed.');
  });

  it('removes the service and the purpose with null', async () => {
    const { sent } = setup();
    await ready();
    await userEvent.selectOptions(service(), '');
    await userEvent.clear(purpose());
    // Removing the service proposes the 30 minutes it already has.
    await save();
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]?.body).toEqual({ version: 1, serviceId: null, reason: null });
  });

  it('sends nothing when nothing changed', async () => {
    const { sent } = setup();
    await ready();
    await save();
    expect(await screen.findByText('Nothing to change.')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('shows the problems it finds and sends nothing', async () => {
    const { sent } = setup();
    await ready();
    await userEvent.selectOptions(group(/^End/).getByLabelText('Hour'), '8');
    await save();
    await shows('The end must be after the start.');
    expect(sent).toEqual([]);
  });

  it('keeps everything for a taken time and reads the free hours again', async () => {
    const { asked } = setup({ replies: [() => errorBody(409, 'APPOINTMENT_OVERLAP')] });
    await ready();
    await startHour('10');
    await waitFor(() => {
      expect(asked.hours.length).toBeGreaterThan(0);
    });
    const before = asked.hours.length;
    await save();
    await shows(
      'The practitioner already has an appointment at that time. Choose another time or practitioner.',
    );
    await waitFor(() => {
      expect(asked.hours.length).toBeGreaterThan(before);
    });
    expect(timeShown(/^Start/)).toBe('10 00 AM');
  });

  it('says under the field that the practitioner can no longer be booked', async () => {
    const { asked } = setup({ replies: [() => errorBody(422, 'NOT_A_PRACTITIONER')] });
    await ready();
    await userEvent.type(purpose(), '!');
    const before = asked.directory;
    await save();
    await shows('This practitioner can no longer be booked.');
    expect(practitioner()).toHaveValue('');
    expect(practitioner()).toHaveAccessibleDescription(/can no longer be booked/);
    await waitFor(() => {
      expect(asked.directory).toBeGreaterThan(before);
    });
    expect(purpose()).toHaveValue('Annual check-up!');
  });

  it('links to an archived patient', async () => {
    setup({ replies: [() => errorBody(409, 'PATIENT_ARCHIVED')] });
    await ready();
    await startHour('10');
    await save();
    await shows('This patient record is archived.');
    expect(screen.getByRole('link', { name: 'Open the patient record' })).toHaveAttribute(
      'href',
      '/patients/p1',
    );
  });

  it('goes back to the booked service when the new one is refused', async () => {
    const { asked } = setup({
      replies: [
        () =>
          errorBody(400, 'VALIDATION_FAILED', [
            { field: 'serviceId', code: 'INVALID_VALUE', message: 'x' },
          ]),
      ],
    });
    await ready();
    await userEvent.selectOptions(service(), 's2');
    const before = asked.services;
    await save();
    await shows('This service is no longer offered.');
    expect(service()).toHaveValue('s1');
    await waitFor(() => {
      expect(asked.services).toBeGreaterThan(before);
    });
  });

  it('after someone else saved first, lists their changes and keeps what was typed', async () => {
    const theirs = () =>
      HttpResponse.json({
        data: appointmentAnswer({
          id: 'ap1',
          version: 5,
          startsAt: '2026-12-07T03:00:00.000Z',
          endsAt: '2026-12-07T03:30:00.000Z',
          reason: 'Their purpose',
        }),
      });
    const { sent, onSaved } = setup({
      replies: [() => errorBody(409, 'VERSION_CONFLICT')],
      laterReads: theirs,
    });
    await ready();
    await userEvent.clear(purpose());
    await userEvent.type(purpose(), 'My purpose');
    await save();
    const notice = await screen.findByRole('alert', {
      name: 'Someone else changed this appointment while you were editing',
    });
    expect(notice).toHaveTextContent('Start: 9:00 AM → 11:00 AM');
    expect(notice).toHaveTextContent('Purpose of visit: Annual check-up → Their purpose');
    expect(notice).toHaveTextContent('You also changed this');
    // Their time now shows; what was typed stays.
    expect(timeShown(/^Start/)).toBe('11 00 AM');
    expect(purpose()).toHaveValue('My purpose');
    expect(onSaved).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
    await save();
    await waitFor(() => {
      expect(sent).toHaveLength(2);
    });
    expect(sent[1]?.body).toEqual({ version: 5, reason: 'My purpose' });
  });

  it.each(['VERSION_CONFLICT', 'CONFLICT'])(
    'after %s on an appointment that moved on, says what it shows now and offers no Save',
    async (code) => {
      setup({
        replies: [() => errorBody(409, code)],
        laterReads: () =>
          HttpResponse.json({
            data: appointmentAnswer({ id: 'ap1', status: 'checked_in', version: 2 }),
          }),
      });
      await ready();
      await userEvent.type(purpose(), '!');
      await save();
      await shows('This appointment was changed by someone else. Here is what it shows now.');
      expect(screen.getByText('Checked in')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Open the appointment' })).toBeInTheDocument();
      expect(purpose()).toHaveValue('Annual check-up!');
    },
  );

  it('says the appointment is gone when it is', async () => {
    setup({
      replies: [() => errorBody(404, 'NOT_FOUND')],
      laterReads: () => errorBody(404, 'NOT_FOUND'),
    });
    await ready();
    await userEvent.type(purpose(), '!');
    await save();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'We could not find this appointment' }),
    ).toBeInTheDocument();
  });

  it('says something chosen is gone when the appointment is still there', async () => {
    const { asked } = setup({ replies: [() => errorBody(404, 'NOT_FOUND')] });
    await ready();
    await userEvent.selectOptions(practitioner(), 'm2');
    const before = asked.directory;
    await save();
    await shows('Something you chose is no longer available.');
    await waitFor(() => {
      expect(asked.directory).toBeGreaterThan(before);
    });
    expect(practitioner()).toHaveValue('m2');
  });

  it('shows another failure with its request id and keeps the form', async () => {
    setup({ replies: [() => errorBody(500, 'INTERNAL_ERROR')] });
    await ready();
    await userEvent.type(purpose(), '!');
    await save();
    expect(await screen.findByText('Reference: req-e')).toBeInTheDocument();
    expect(purpose()).toHaveValue('Annual check-up!');
  });

  it('keeps the form, and its clinic, when another clinic is chosen in another tab', async () => {
    const { sent } = setup({ replies: [() => errorBody(409, 'TENANT_MISMATCH')] });
    await ready();
    await userEvent.type(purpose(), '!');
    server.use(
      http.get(`${API}/appointments/ap1`, () => errorBody(404, 'NOT_FOUND')),
      http.get(`${API}/branches/${MAIN}`, () => errorBody(404, 'NOT_FOUND')),
      http.get(`${API}/directory`, () => errorBody(404, 'NOT_FOUND')),
      http.get(`${API}/services`, () => errorBody(404, 'NOT_FOUND')),
    );
    act(() => {
      signIn({ activeTenantId: 'clinic-b' });
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(purpose()).toHaveValue('Annual check-up!');
    expect(practitioner()).toHaveValue('m1');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await save();
    await shows(
      'This page was opened for Sunrise Clinic. You are now working in Lakeside Clinic. Nothing was saved.',
    );
    expect(sent[0]?.tenant).toBe('clinic-a');
  });
});
