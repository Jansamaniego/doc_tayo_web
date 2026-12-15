import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore, type Membership } from '@/api/session/session-store.ts';
import { notify } from '@/design-system/components/toast.tsx';
import { appointmentAnswer } from '@/test/appointments.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { useAppointment } from '../api/appointments.ts';
import { AppointmentButtons } from './AppointmentButtons.tsx';
import { useStatusActions } from './use-status-actions.tsx';

const API = 'http://localhost:3000/api/v1';
const ID = 'ap1';
const JUAN = 'Juan Dela Cruz';
const clinic = (tenantId: string, tenantName: string): Membership => ({
  tenantId,
  tenantName,
  tenantStatus: 'active',
  membershipStatus: 'active',
  roles: [],
});
function signIn({
  activeTenantId = 'clinic-a',
  permissions = ['appointments.read', 'appointments.manage'],
} = {}) {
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
const errorBody = (status: number, code: string) =>
  HttpResponse.json({ error: { status, code, message: 'x', requestId: 'req-b' } }, { status });

interface Sent {
  action: string;
  body: unknown;
  tenant: string | null;
}

/**
 * One appointment on the server. An action answers with `reply` when given, else changes it. Pass
 * `then` for what the server holds after a refusal.
 */
function setup({
  initial = {},
  reply,
  then,
}: {
  initial?: Record<string, unknown>;
  reply?: () => Response | Promise<Response>;
  then?: Record<string, unknown>;
} = {}) {
  const sent: Sent[] = [];
  let reads = 0;
  let held = appointmentAnswer({ id: ID, ...initial });
  server.use(
    http.get(`${API}/appointments/${ID}`, () => {
      reads += 1;
      return HttpResponse.json({ data: held });
    }),
    http.post(`${API}/appointments/${ID}/:action`, async ({ request, params }) => {
      const action = String(params.action);
      sent.push({
        action,
        body: await request.json(),
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      if (reply) {
        if (then) held = appointmentAnswer({ id: ID, ...then });
        return reply();
      }
      const status = {
        'check-in': 'checked_in',
        cancel: 'cancelled',
        'no-show': 'no_show',
      }[action];
      held = { ...held, status: status ?? held.status, version: held.version + 1 };
      return HttpResponse.json({ data: held });
    }),
  );
  const view = renderWithProviders(<Harness />);
  return { sent, reads: () => reads, ...view };
}

function Harness() {
  const appointment = useAppointment(ID);
  const heading = useRef<HTMLHeadingElement>(null);
  const actions = useStatusActions({ focusTarget: heading });
  return (
    <main>
      <h1 ref={heading} tabIndex={-1}>
        Appointment
      </h1>
      {actions.feedback}
      {appointment.data && (
        <>
          <p data-testid="status">{appointment.data.status}</p>
          <AppointmentButtons
            appointment={appointment.data}
            timeZone="Asia/Manila"
            actions={actions}
          />
        </>
      )}
    </main>
  );
}

const button = (name: string) => screen.findByRole('button', { name });
const status = () => screen.getByTestId('status').textContent;
const press = async (name: string) => userEvent.click(await button(name));
const STALE = 'This appointment was changed by someone else. Here is what it shows now.';

/** The confirmations shown. */
let confirmed: MockInstance<typeof notify.success>;

beforeEach(() => {
  // 8:00 AM on 7 December in Manila: before the 9:00 AM start.
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-07T00:00:00.000Z') });
  confirmed = vi.spyOn(notify, 'success');
  signIn();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStore.set({ status: 'signed-out' });
});

describe('AppointmentButtons', () => {
  it('names each button with the patient, and offers no No-show before the start', async () => {
    const { container } = setup();
    expect(await button(`Check in ${JUAN}`)).toHaveTextContent('Check in');
    expect(screen.getByRole('button', { name: `Cancel appointment for ${JUAN}` })).toBeVisible();
    expect(screen.queryByRole('button', { name: /No-show/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: `Edit appointment of ${JUAN}` })).toHaveAttribute(
      'href',
      `/appointments/${ID}/edit`,
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('offers No-show when the minute ticks past the start', async () => {
    vi.setSystemTime(new Date('2026-12-07T00:59:30.000Z'));
    setup();
    await button(`Check in ${JUAN}`);
    expect(screen.queryByRole('button', { name: /No-show/ })).not.toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(await button(`No-show for ${JUAN}`)).toBeVisible();
  });

  it.each([
    ['cancelled', 'scheduled'],
    ['completed', 'scheduled'],
    ['no_show', 'scheduled'],
  ])('offers nothing for a %s appointment', async (state) => {
    setup({ initial: { status: state } });
    await screen.findByTestId('status');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it.each([
    ['a walk-in', { kind: 'walk_in', status: 'checked_in' }],
    ['a checked-in appointment', { status: 'checked_in' }],
  ])('offers no Edit for %s', async (_name, initial) => {
    setup({ initial });
    await button(`Cancel appointment for ${JUAN}`);
    expect(screen.queryByRole('link', { name: /Edit/ })).not.toBeInTheDocument();
  });

  it('offers Start consultation on a checked-in appointment to someone who does intake', async () => {
    signIn({ permissions: ['appointments.read', 'encounters.intake'] });
    const { container } = setup({ initial: { status: 'checked_in' } });
    const link = await screen.findByRole('link', { name: `Start consultation for ${JUAN}` });
    expect(link).toHaveAttribute('href', `/consultations/new?appointment=${ID}`);
    // Without appointments.manage there is nothing else.
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(await axe(container)).toHaveNoViolations();
  });

  it.each([
    [
      'a scheduled appointment',
      { status: 'scheduled' },
      ['appointments.manage', 'encounters.intake'],
    ],
    ['someone without encounters.intake', { status: 'checked_in' }, ['appointments.manage']],
  ])('offers no Start consultation for %s', async (_name, initial, extra) => {
    signIn({ permissions: ['appointments.read', ...extra] });
    setup({ initial });
    await screen.findByTestId('status');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole('link', { name: /Start consultation/ })).not.toBeInTheDocument();
  });

  it('offers nothing without appointments.manage', async () => {
    signIn({ permissions: ['appointments.read'] });
    setup();
    await screen.findByTestId('status');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('checks in at once, with the version and the clinic, and shows the answer', async () => {
    const { sent, reads } = setup({ initial: { version: 4 } });
    await press(`Check in ${JUAN}`);
    await waitFor(() => {
      expect(status()).toBe('checked_in');
    });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(sent).toEqual([{ action: 'check-in', body: { version: 4 }, tenant: 'clinic-a' }]);
    expect(confirmed).toHaveBeenCalledWith(`${JUAN} is checked in.`);
    await waitFor(() => {
      expect(reads()).toBeGreaterThan(1);
    });
    expect(screen.queryByRole('button', { name: /Check in/ })).not.toBeInTheDocument();
    // The pressed button is gone: focus goes where the screen says, not to the page body.
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
    });
  });

  it('shows that it is working and sends nothing on a second press', async () => {
    let release: () => void = () => undefined;
    const held = () =>
      new Promise<Response>((resolve) => {
        release = () => {
          resolve(HttpResponse.json({ data: appointmentAnswer({ id: ID }) }));
        };
      });
    const { sent } = setup({ reply: held });
    await press(`Check in ${JUAN}`);
    const working = await button(`Checking in… ${JUAN}`);
    expect(working).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(working);
    await userEvent.click(screen.getByRole('button', { name: `Cancel appointment for ${JUAN}` }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sent).toHaveLength(1);
    await act(async () => {
      release();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(await button(`Check in ${JUAN}`)).not.toHaveAttribute('aria-busy');
  });

  it.each(['VERSION_CONFLICT', 'CONFLICT'])(
    'reads the appointment again after %s and says what it shows now',
    async (code) => {
      const { sent, container } = setup({
        reply: () => errorBody(409, code),
        then: { status: 'checked_in', version: 2 },
      });
      await press(`Check in ${JUAN}`);
      expect(await screen.findByText(STALE, { exact: false })).toBeInTheDocument();
      const notice = screen.getByTestId('action-problem');
      expect(notice).toHaveTextContent(JUAN);
      expect(await within(notice).findByText('Checked in')).toBeInTheDocument();
      expect(status()).toBe('checked_in');
      // Nothing is tried again by itself.
      expect(sent).toHaveLength(1);
      expect(confirmed).not.toHaveBeenCalled();
      expect(await axe(container)).toHaveNoViolations();
      await userEvent.click(within(notice).getByRole('button', { name: 'Close' }));
      expect(screen.queryByTestId('action-problem')).not.toBeInTheDocument();
    },
  );

  it('says it could not find an appointment that is gone', async () => {
    setup({ reply: () => errorBody(404, 'NOT_FOUND') });
    await press(`Check in ${JUAN}`);
    expect(await screen.findByText(/We could not find this appointment/)).toBeInTheDocument();
  });

  it('shows another failure with its request id, and can be pressed again', async () => {
    const { sent } = setup({ reply: () => errorBody(500, 'INTERNAL_ERROR') });
    await press(`Check in ${JUAN}`);
    expect(await screen.findByText('Reference: req-b')).toBeInTheDocument();
    await press(`Check in ${JUAN}`);
    await waitFor(() => {
      expect(sent).toHaveLength(2);
    });
  });

  it('names the clinic when another was chosen meanwhile', async () => {
    const { sent } = setup({ reply: () => errorBody(409, 'TENANT_MISMATCH') });
    await press(`Cancel appointment for ${JUAN}`);
    act(() => {
      signIn({ activeTenantId: 'clinic-b' });
    });
    await userEvent.click(screen.getByRole('radio', { name: 'Booked by mistake' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel appointment' }));
    expect(
      await screen.findByText(
        'This page was opened for Sunrise Clinic. You are now working in Lakeside Clinic. Nothing was saved.',
      ),
    ).toBeInTheDocument();
    expect(sent[0]?.tenant).toBe('clinic-a');
  });

  it('asks before marking a no-show, then sends the version', async () => {
    vi.setSystemTime(new Date('2026-12-07T02:00:00.000Z'));
    const { sent } = setup({ initial: { version: 2 } });
    await press(`No-show for ${JUAN}`);
    const dialog = screen.getByRole('alertdialog', { name: `Mark ${JUAN} as a no-show?` });
    expect(dialog).toHaveTextContent('This cannot be undone. The time becomes free again.');
    expect(screen.getByRole('button', { name: 'Go back' })).toHaveFocus();
    expect(sent).toEqual([]);
    expect(
      await axe(document.body, { rules: { region: { enabled: false } } }),
    ).toHaveNoViolations();
    await userEvent.click(screen.getByRole('button', { name: 'Mark as no-show' }));
    await waitFor(() => {
      expect(status()).toBe('no_show');
    });
    expect(sent).toEqual([{ action: 'no-show', body: { version: 2 }, tenant: 'clinic-a' }]);
    expect(confirmed).toHaveBeenCalledWith(`${JUAN} is marked as a no-show.`);
  });

  it('does nothing when the no-show question is dismissed, and returns focus', async () => {
    vi.setSystemTime(new Date('2026-12-07T02:00:00.000Z'));
    const { sent } = setup();
    await press(`No-show for ${JUAN}`);
    await userEvent.click(screen.getByRole('button', { name: 'Go back' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: `No-show for ${JUAN}` })).toHaveFocus();
    });
    expect(sent).toEqual([]);
  });

  it('handles a stale no-show like the others', async () => {
    vi.setSystemTime(new Date('2026-12-07T02:00:00.000Z'));
    setup({
      reply: () => errorBody(409, 'VERSION_CONFLICT'),
      then: { status: 'cancelled', cancelledAt: '2026-12-07T01:00:00.000Z', cancelReason: 'x' },
    });
    await press(`No-show for ${JUAN}`);
    await userEvent.click(screen.getByRole('button', { name: 'Mark as no-show' }));
    expect(await screen.findByText(STALE, { exact: false })).toBeInTheDocument();
    expect(
      await within(screen.getByTestId('action-problem')).findByText('Cancelled'),
    ).toBeInTheDocument();
  });

  it('cancels with the reason and confirms', async () => {
    const { sent } = setup();
    await press(`Cancel appointment for ${JUAN}`);
    await userEvent.click(screen.getByRole('radio', { name: 'Practitioner unavailable' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel appointment' }));
    await waitFor(() => {
      expect(status()).toBe('cancelled');
    });
    expect(sent).toEqual([
      {
        action: 'cancel',
        body: { version: 1, reason: 'Practitioner unavailable' },
        tenant: 'clinic-a',
      },
    ]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(confirmed).toHaveBeenCalledWith(`The appointment for ${JUAN} is cancelled.`);
  });

  it('closes the cancel dialog on a stale answer and says what happened', async () => {
    setup({
      reply: () => errorBody(409, 'CONFLICT'),
      then: { status: 'no_show' },
    });
    await press(`Cancel appointment for ${JUAN}`);
    await userEvent.click(screen.getByRole('radio', { name: 'Booked by mistake' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel appointment' }));
    expect(await screen.findByText(STALE, { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
