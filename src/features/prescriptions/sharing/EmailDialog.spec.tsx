import { screen, waitFor, within, type BoundFunctions, type queries } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import { notify } from '@/design-system/components/toast.tsx';
import {
  API,
  apiRefusal,
  ENCOUNTER_ID,
  renderConsultationPage,
  serveConsultation,
  signInWith,
} from '@/test/consultation-page.tsx';
import { encounterAnswer, prescriptionAnswer } from '@/test/encounters.ts';
import { server } from '@/test/msw/server.ts';

const EMAIL_PATH = `${API}/encounters/${ENCOUNTER_ID}/prescription/email`;
const NURSE = ['encounters.read', 'encounters.intake', 'patients.read'];

const signed = () =>
  encounterAnswer({
    id: ENCOUNTER_ID,
    status: 'finalized',
    finalizedAt: '2026-12-07T02:15:00.000Z',
    finalizedBy: { membershipId: 'm1', fullName: 'Dr. Dan Doctor' },
    prescription: prescriptionAnswer({
      prescriptionNumber: 'RX-000001',
      issuedAt: '2026-12-07T02:15:00.000Z',
    }),
  });

/** The patient (`p1` in `encounterAnswer`); each read is counted. */
function servePatient(email: string | null = 'juan@example.com') {
  let reads = 0;
  server.use(
    http.get(`${API}/patients/p1`, () => {
      reads += 1;
      return HttpResponse.json({
        data: { id: 'p1', firstName: 'Juan', lastName: 'Dela Cruz', email },
      });
    }),
  );
  return () => reads;
}

interface Sent {
  body: unknown;
  key: string | null;
  tenant: string | null;
}

/** Answers each email request in turn with `answers` (the last one again), queued by default. */
function serveEmail(...answers: ((body: { to?: string }) => Response)[]) {
  const sent: Sent[] = [];
  server.use(
    http.post(EMAIL_PATH, async ({ request }) => {
      const body = (await request.json()) as { to?: string };
      sent.push({
        body,
        key: request.headers.get('idempotency-key'),
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      const answer = answers[Math.min(sent.length - 1, answers.length - 1)];
      return (
        answer?.(body) ??
        HttpResponse.json(
          { data: { queuedAt: '2026-12-07T03:00:00.000Z', to: (body.to ?? '').toLowerCase() } },
          { status: 202 },
        )
      );
    }),
  );
  return sent;
}

async function openDialog(user: ReturnType<typeof userEvent.setup>): Promise<Scope> {
  await user.click(await screen.findByRole('button', { name: 'Email to patient' }));
  return within(await screen.findByRole('dialog', { name: 'Email prescription RX-000001' }));
}

type Scope = BoundFunctions<typeof queries>;
const toField = (dialog: Scope) => dialog.getByRole('textbox', { name: 'To' });

afterEach(() => {
  sessionStore.set({ status: 'signed-out' });
  vi.restoreAllMocks();
});

describe('EmailDialog: the clinic emails a signed prescription (10.19)', () => {
  it('offers Email to patient, and reads the patient only when the dialog opens', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    const patientReads = servePatient();
    renderConsultationPage();
    await screen.findByRole('button', { name: 'Email to patient' });
    expect(patientReads()).toBe(0);

    const dialog = await openDialog(user);
    await waitFor(() => {
      expect(toField(dialog)).toHaveValue('juan@example.com');
    });
    expect(patientReads()).toBe(1);
    expect(dialog.getByText('Check the address before sending.')).toBeInTheDocument();
    expect(dialog.getByRole('textbox', { name: /^Message/ })).toHaveValue('');
    expect(await axe(screen.getByRole('dialog'))).toHaveNoViolations();
  });

  it('sends to the address shown, with the message, the clinic and a key, then says where it went', async () => {
    const user = userEvent.setup();
    const success = vi.spyOn(notify, 'success');
    signInWith(NURSE);
    serveConsultation(signed());
    servePatient();
    const sent = serveEmail();
    renderConsultationPage();
    const dialog = await openDialog(user);
    await waitFor(() => {
      expect(toField(dialog)).toHaveValue('juan@example.com');
    });
    await user.clear(toField(dialog));
    await user.type(toField(dialog), 'Maria.Cruz@Example.com');
    await user.type(
      dialog.getByRole('textbox', { name: /^Message/ }),
      'Please take the first dose tonight.',
    );
    await user.click(dialog.getByRole('button', { name: 'Send email' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toEqual({
      to: 'Maria.Cruz@Example.com',
      message: 'Please take the first dose tonight.',
    });
    expect(sent[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent[0]?.tenant).toBe('clinic-a');
    expect(success).toHaveBeenCalledWith('Sent to maria.cruz@example.com.');
  });

  it('leaves the message out when none was typed', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    servePatient();
    const sent = serveEmail();
    renderConsultationPage();
    const dialog = await openDialog(user);
    await waitFor(() => {
      expect(toField(dialog)).toHaveValue('juan@example.com');
    });
    await user.click(dialog.getByRole('button', { name: 'Send email' }));
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]?.body).toEqual({ to: 'juan@example.com' });
  });

  it('says when the patient has no email, and asks for an address before sending', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    servePatient(null);
    const sent = serveEmail();
    renderConsultationPage();
    const dialog = await openDialog(user);
    expect(await dialog.findByText('This patient has no email address.')).toBeInTheDocument();
    expect(toField(dialog)).toHaveValue('');
    await user.click(dialog.getByRole('button', { name: 'Send email' }));
    expect(await dialog.findAllByText('Enter the email address to send to.')).not.toHaveLength(0);
    expect(toField(dialog)).toHaveAccessibleDescription(
      expect.stringContaining('Enter the email address to send to.') as string,
    );
    expect(sent).toEqual([]);
  });

  it('refuses an address that is not one, without sending', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    servePatient(null);
    const sent = serveEmail();
    renderConsultationPage();
    const dialog = await openDialog(user);
    await user.type(toField(dialog), 'juan at example');
    await user.click(dialog.getByRole('button', { name: 'Send email' }));
    expect(await dialog.findAllByText('Enter a valid email address.')).not.toHaveLength(0);
    expect(sent).toEqual([]);
  });

  it('limits the message to 500 characters', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    servePatient();
    renderConsultationPage();
    const dialog = await openDialog(user);
    expect(dialog.getByRole('textbox', { name: /^Message/ })).toHaveAttribute('maxlength', '500');
  });

  it('puts the API’s field problems and a missing patient email at the field', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    servePatient();
    const sent = serveEmail(
      () =>
        apiRefusal({
          status: 400,
          code: 'VALIDATION_FAILED',
          details: [{ field: 'message', code: 'TOO_LONG', message: 'Too long.' }],
        }),
      () => apiRefusal({ status: 422, code: 'PATIENT_EMAIL_MISSING' }),
    );
    renderConsultationPage();
    const dialog = await openDialog(user);
    await waitFor(() => {
      expect(toField(dialog)).toHaveValue('juan@example.com');
    });
    await user.click(dialog.getByRole('button', { name: 'Send email' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Message');
    expect(dialog.getByRole('textbox', { name: /^Message/ })).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    await user.click(dialog.getByRole('button', { name: 'Send email' }));
    await waitFor(() => {
      expect(toField(dialog)).toHaveAccessibleDescription(
        expect.stringContaining(
          'This patient has no email address. Add one to the patient',
        ) as string,
      );
    });
    expect(sent).toHaveLength(2);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('waits as long as the API says after too many emails', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    servePatient();
    serveEmail(() =>
      HttpResponse.json(
        {
          error: {
            status: 429,
            code: 'RATE_LIMITED',
            message: 'Slow.',
            requestId: 'r',
            details: [],
          },
        },
        { status: 429, headers: { 'Retry-After': '60' } },
      ),
    );
    renderConsultationPage();
    const dialog = await openDialog(user);
    await waitFor(() => {
      expect(toField(dialog)).toHaveValue('juan@example.com');
    });
    await user.click(dialog.getByRole('button', { name: 'Send email' }));
    expect(
      await dialog.findByText('Please wait 1 minute before trying again.'),
    ).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Send email' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('sends the same key again after a network failure, so the patient gets one email', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    servePatient();
    const sent = serveEmail(() => HttpResponse.error());
    renderConsultationPage();
    const dialog = await openDialog(user);
    await waitFor(() => {
      expect(toField(dialog)).toHaveValue('juan@example.com');
    });
    await user.click(dialog.getByRole('button', { name: 'Send email' }));
    expect(await dialog.findByRole('alert')).toBeInTheDocument();
    const again = serveEmail();
    await user.click(dialog.getByRole('button', { name: 'Send email' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(sent).toHaveLength(1);
    expect(again).toHaveLength(1);
    expect(again[0]?.key).toBe(sent[0]?.key);
  });

  it('uses a new key for the next email', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    servePatient();
    const sent = serveEmail();
    renderConsultationPage();
    for (let round = 0; round < 2; round += 1) {
      const dialog = await openDialog(user);
      await waitFor(() => {
        expect(toField(dialog)).toHaveValue('juan@example.com');
      });
      await user.click(dialog.getByRole('button', { name: 'Send email' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });
    }
    expect(sent).toHaveLength(2);
    expect(sent[0]?.key).not.toBe(sent[1]?.key);
  });

  it('does not read the patient without patients.read: the address is typed', async () => {
    const user = userEvent.setup();
    signInWith(['encounters.read']);
    serveConsultation(signed());
    const patientReads = servePatient();
    renderConsultationPage();
    const dialog = await openDialog(user);
    expect(toField(dialog)).toHaveValue('');
    expect(dialog.queryByText('This patient has no email address.')).toBeNull();
    expect(patientReads()).toBe(0);
  });
});
