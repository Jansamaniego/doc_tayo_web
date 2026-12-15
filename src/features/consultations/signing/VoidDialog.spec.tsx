import { screen, waitFor, within, type BoundFunctions, type queries } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import { notify } from '@/design-system/components/toast.tsx';
import {
  API,
  apiRefusal,
  DOCTOR,
  ENCOUNTER_ID,
  renderConsultationPage,
  serveConsultation,
  signInWith,
} from '@/test/consultation-page.tsx';
import { encounterAnswer } from '@/test/encounters.ts';
import { server } from '@/test/msw/server.ts';

const record = (over: Record<string, unknown> = {}) =>
  encounterAnswer({ id: ENCOUNTER_ID, ...over });
const voided = (over: Record<string, unknown> = {}) =>
  record({
    status: 'voided',
    voidedAt: '2026-12-07T02:00:00.000Z',
    voidReason: 'Started for the wrong patient',
    version: 2,
    ...over,
  });

/** Every write, in order; voiding answers with `answer`. */
function serveWrites(answer: () => Response = () => HttpResponse.json({ data: voided() })) {
  const sent: { what: string; body: Record<string, unknown>; tenant: string | null }[] = [];
  server.use(
    http.post(`${API}/encounters/${ENCOUNTER_ID}/void`, async ({ request }) => {
      sent.push({
        what: 'void',
        body: (await request.json()) as Record<string, unknown>,
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      return answer();
    }),
    http.patch(`${API}/encounters/${ENCOUNTER_ID}`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push({ what: 'save', body, tenant: request.headers.get('x-expected-tenant-id') });
      const { version, ...changes } = body;
      return HttpResponse.json({ data: record({ ...changes, version: Number(version) + 1 }) });
    }),
  );
  return sent;
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Void consultation' }));
  return within(screen.getByRole('dialog', { name: 'Void this consultation?' }));
}
const submit = (user: ReturnType<typeof userEvent.setup>, dialog: BoundFunctions<typeof queries>) =>
  user.click(dialog.getByRole('button', { name: 'Void consultation' }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-07T02:00:00.000Z') });
  vi.spyOn(notify, 'success');
  signInWith(DOCTOR);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStore.set({ status: 'signed-out' });
});

describe('VoidDialog: a draft started by mistake', () => {
  it('says what voiding keeps, then voids with the version and reason and shows why', async () => {
    const reads = serveConsultation();
    const sent = serveWrites();
    const user = userEvent.setup();
    const { container } = renderConsultationPage();
    const dialog = await openDialog(user);
    expect(
      dialog.getByText(
        'The record is kept and marked voided. Its appointment stays checked in, so a new consultation can be started.',
      ),
    ).toBeInTheDocument();
    expect(dialog.getByText('For example: Started for the wrong patient')).toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
    await user.type(dialog.getByLabelText('Reason'), 'Started for the wrong patient');
    await submit(user, dialog);
    expect(
      await screen.findByText(/Voided on Dec 7, 2026 at 10:00 AM: Started for the wrong patient/),
    ).toBeInTheDocument();
    expect(sent).toEqual([
      {
        what: 'void',
        body: { version: 1, reason: 'Started for the wrong patient' },
        tenant: 'clinic-a',
      },
    ]);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Void consultation' })).toBeNull();
    expect(vi.spyOn(notify, 'success')).toHaveBeenCalledWith('Consultation voided.');
    expect(reads()).toBe(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('needs a reason of at most 500 characters', async () => {
    serveConsultation();
    const sent = serveWrites();
    const user = userEvent.setup();
    renderConsultationPage();
    const dialog = await openDialog(user);
    await submit(user, dialog);
    expect(dialog.getByLabelText('Reason')).toHaveAccessibleDescription(
      /Say why this consultation is voided\./,
    );
    await user.click(dialog.getByLabelText('Reason'));
    await user.paste('r'.repeat(501));
    await submit(user, dialog);
    expect(dialog.getByLabelText('Reason')).toHaveAccessibleDescription(
      /A reason can have at most 500 characters\./,
    );
    expect(sent).toEqual([]);
  });

  it('saves what is being typed first, then voids with the version of that answer', async () => {
    serveConsultation();
    const sent = serveWrites();
    const user = userEvent.setup();
    renderConsultationPage();
    await user.type(await screen.findByRole('textbox', { name: 'Plan' }), 'Rest.');
    const dialog = await openDialog(user);
    await user.type(dialog.getByLabelText('Reason'), 'Wrong patient');
    await submit(user, dialog);
    await waitFor(() => {
      expect(sent.map(({ what, body }) => [what, body.version])).toEqual([
        ['save', 1],
        ['void', 2],
      ]);
    });
  });

  it('signed meanwhile: reads it again and shows it signed', async () => {
    const reads = serveConsultation(
      record(),
      record({
        status: 'finalized',
        version: 3,
        finalizedAt: '2026-12-07T01:59:00.000Z',
        finalizedBy: { membershipId: 'm1', fullName: 'Dr. Dan Doctor' },
      }),
    );
    serveWrites(() => apiRefusal({ status: 409, code: 'CONFLICT' }));
    const user = userEvent.setup();
    renderConsultationPage();
    const dialog = await openDialog(user);
    await user.type(dialog.getByLabelText('Reason'), 'Wrong patient');
    await submit(user, dialog);
    expect(await screen.findByText(/Signed by Dr. Dan Doctor/)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(reads()).toBe(2);
  });

  it('is not offered on a signed record, or to a nurse', async () => {
    serveConsultation(record({ status: 'finalized' }));
    const first = renderConsultationPage();
    await screen.findByText('Main');
    expect(screen.queryByRole('button', { name: 'Void consultation' })).toBeNull();
    first.unmount();

    signInWith();
    serveConsultation();
    renderConsultationPage();
    await screen.findByText('Main');
    expect(screen.queryByRole('button', { name: 'Void consultation' })).toBeNull();
  });
});
