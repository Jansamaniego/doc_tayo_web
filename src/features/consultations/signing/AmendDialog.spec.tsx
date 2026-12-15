import { screen, waitFor, within, type BoundFunctions, type queries } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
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

const signed = (over: Record<string, unknown> = {}) =>
  encounterAnswer({
    id: ENCOUNTER_ID,
    status: 'finalized',
    assessment: 'Viral infection.',
    finalizedAt: '2026-12-07T01:30:00.000Z',
    finalizedBy: { membershipId: 'm1', fullName: 'Dr. Dan Doctor' },
    version: 2,
    ...over,
  });
const amendment = {
  id: 'a1',
  text: 'Patient also reports a sore throat.',
  reason: 'Patient corrected the history',
  author: { membershipId: 'm-me', fullName: 'Me' },
  createdAt: '2026-12-07T02:00:00.000Z',
};

/** The amendments sent, answered with `answer` (or the record with the new amendment). */
function serveAmendments(answer?: () => Response | undefined) {
  const sent: { body: unknown; key: string | null; tenant: string | null }[] = [];
  server.use(
    http.post(`${API}/encounters/${ENCOUNTER_ID}/amendments`, async ({ request }) => {
      sent.push({
        body: await request.json(),
        key: request.headers.get('idempotency-key'),
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      return (
        answer?.() ??
        HttpResponse.json({ data: signed({ amendments: [amendment] }) }, { status: 201 })
      );
    }),
  );
  return sent;
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Add an amendment' }));
  return within(screen.getByRole('dialog', { name: 'Add an amendment' }));
}
const submit = (user: ReturnType<typeof userEvent.setup>, dialog: BoundFunctions<typeof queries>) =>
  user.click(dialog.getByRole('button', { name: 'Add amendment' }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-07T02:00:00.000Z') });
  // Any doctor may amend, not only the one who signed.
  signInWith(DOCTOR);
});
afterEach(() => {
  vi.useRealTimers();
  sessionStore.set({ status: 'signed-out' });
});

describe('AmendDialog: correcting a signed consultation', () => {
  it('adds an amendment with a key in the opened clinic, listed beside the note with its author', async () => {
    const reads = serveConsultation(signed());
    const sent = serveAmendments();
    const user = userEvent.setup();
    const { container } = renderConsultationPage();
    const dialog = await openDialog(user);
    expect(dialog.getByText('For example: Patient corrected the history')).toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
    await user.type(dialog.getByLabelText('Correction'), 'Patient also reports a sore throat.');
    await user.type(dialog.getByLabelText('Reason'), 'Patient corrected the history');
    await submit(user, dialog);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toEqual({
      text: 'Patient also reports a sore throat.',
      reason: 'Patient corrected the history',
    });
    expect(sent[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent[0]?.tenant).toBe('clinic-a');
    const amendments = within(screen.getByRole('region', { name: 'Amendments' }));
    expect(amendments.getByText('Patient also reports a sore throat.')).toBeInTheDocument();
    expect(amendments.getByText('Reason: Patient corrected the history')).toBeInTheDocument();
    expect(amendments.getByText('Me, Dec 7, 2026 at 10:00 AM')).toBeInTheDocument();
    expect(reads()).toBe(1);
    expect(screen.getByRole('button', { name: 'Add an amendment' })).toHaveFocus();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('needs both, the reason at most 500 characters, and sends nothing until then', async () => {
    serveConsultation(signed());
    const sent = serveAmendments();
    const user = userEvent.setup();
    renderConsultationPage();
    const dialog = await openDialog(user);
    await submit(user, dialog);
    expect(dialog.getByLabelText('Correction')).toHaveAccessibleDescription(
      /Write the correction\./,
    );
    expect(dialog.getByLabelText('Reason')).toHaveAccessibleDescription(
      /Say why it is corrected\./,
    );
    await user.click(dialog.getByLabelText('Correction'));
    await user.paste('a'.repeat(5001));
    await user.click(dialog.getByLabelText('Reason'));
    await user.paste('r'.repeat(501));
    await submit(user, dialog);
    expect(dialog.getByLabelText('Reason')).toHaveAccessibleDescription(
      /A reason can have at most 500 characters\./,
    );
    expect(dialog.getByText('5000 of 5000 characters')).toBeInTheDocument();
    expect(sent).toEqual([]);
    await user.click(dialog.getByLabelText('Reason'));
    await user.keyboard('{End}{Backspace}');
    await submit(user, dialog);
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]?.body).toEqual({ text: 'a'.repeat(5000), reason: 'r'.repeat(500) });
  });

  it('adds one for a double press, and sends a retry with the same key', async () => {
    serveConsultation(signed());
    let refuse = true;
    const sent = serveAmendments(() => {
      if (!refuse) return undefined;
      refuse = false;
      return apiRefusal({ status: 500, code: 'INTERNAL_ERROR' });
    });
    const user = userEvent.setup();
    renderConsultationPage();
    const dialog = await openDialog(user);
    await user.type(dialog.getByLabelText('Correction'), 'Sore throat.');
    await user.type(dialog.getByLabelText('Reason'), 'History');
    await submit(user, dialog);
    expect(await dialog.findByText('Details for support')).toBeInTheDocument();
    await user.dblClick(dialog.getByRole('button', { name: 'Add amendment' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(sent).toHaveLength(2);
    expect(sent[1]?.key).toBe(sent[0]?.key);
  });

  it('is offered on signed records only, and only with the right to sign', async () => {
    serveConsultation(encounterAnswer({ id: ENCOUNTER_ID }));
    const first = renderConsultationPage();
    await screen.findByText('Main');
    expect(screen.queryByRole('button', { name: 'Add an amendment' })).toBeNull();
    first.unmount();

    serveConsultation(
      signed({
        status: 'voided',
        finalizedAt: null,
        finalizedBy: null,
        voidedAt: '2026-12-07T01:30:00.000Z',
        voidReason: 'Wrong patient',
      }),
    );
    const second = renderConsultationPage();
    await screen.findByText('Main');
    expect(screen.queryByRole('button', { name: 'Add an amendment' })).toBeNull();
    second.unmount();

    signInWith();
    serveConsultation(signed());
    renderConsultationPage();
    await screen.findByText('Main');
    expect(screen.queryByRole('button', { name: 'Add an amendment' })).toBeNull();
  });

  it('turns text that could not be saved into an amendment', async () => {
    serveConsultation(encounterAnswer({ id: ENCOUNTER_ID, plan: null }), signed());
    server.use(
      http.patch(`${API}/encounters/${ENCOUNTER_ID}`, () =>
        apiRefusal({ status: 409, code: 'RECORD_FINALIZED' }),
      ),
    );
    serveAmendments();
    const user = userEvent.setup();
    renderConsultationPage();
    await user.type(await screen.findByRole('textbox', { name: 'Plan' }), 'Paracetamol.');
    await user.tab();
    const box = await screen.findByRole('region', {
      name: 'Not saved: this consultation was signed or voided',
    });
    await user.click(within(box).getByRole('button', { name: 'Add an amendment' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add an amendment' }));
    expect(dialog.getByLabelText('Correction')).toHaveValue('Plan:\nParacetamol.');
  });
});
