import { screen, waitFor, within, type BoundFunctions, type queries } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  signInAsItsPractitioner,
  signInWith,
} from '@/test/consultation-page.tsx';
import { encounterAnswer, medicineAnswer, prescriptionAnswer } from '@/test/encounters.ts';
import { server } from '@/test/msw/server.ts';

const record = (over: Record<string, unknown> = {}) =>
  encounterAnswer({ id: ENCOUNTER_ID, ...over });
const PATH = `${API}/encounters/${ENCOUNTER_ID}/prescription`;

type Scope = BoundFunctions<typeof queries>;
const section = (): Scope => within(screen.getByRole('region', { name: 'Prescription' }));
const medicine = (n: number): Scope =>
  within(section().getByRole('group', { name: `Medicine ${n}` }));

/** Every prescription write, answered with the record carrying `after`. */
function servePrescriptionWrites({
  after = prescriptionAnswer(),
  answer,
}: { after?: unknown; answer?: () => Response | Promise<Response> } = {}) {
  const sent: { method: string; body: unknown; tenant: string | null }[] = [];
  server.use(
    http.put(PATH, async ({ request }) => {
      sent.push({
        method: 'PUT',
        body: await request.json(),
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      return (
        (await answer?.()) ??
        HttpResponse.json({ data: record({ version: 2, prescription: after }) })
      );
    }),
    http.delete(PATH, ({ request }) => {
      sent.push({
        method: 'DELETE',
        body: undefined,
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      return HttpResponse.json({ data: record({ version: 2, prescription: null }) });
    }),
  );
  return sent;
}

async function writeOne(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Write a prescription' }));
  await user.type(medicine(1).getByRole('textbox', { name: 'Generic name' }), 'Amoxicillin');
  await user.type(
    medicine(1).getByRole('textbox', { name: 'Instructions' }),
    'One capsule three times a day',
  );
}

afterEach(() => {
  sessionStore.set({ status: 'signed-out' });
  vi.restoreAllMocks();
});

describe('PrescriptionSection: writing the prescription of a draft (10.13)', () => {
  it('offers to write one, then saves the medicines in screen order with the notes', async () => {
    signInWith(DOCTOR);
    serveConsultation();
    const sent = servePrescriptionWrites();
    const saved = vi.spyOn(notify, 'success');
    const user = userEvent.setup();
    const { container } = renderConsultationPage();
    await screen.findByRole('region', { name: 'Prescription' });
    expect(section().getByText('No prescription')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();

    await writeOne(user);
    expect(medicine(1).getByRole('textbox', { name: 'Generic name' })).toHaveValue('Amoxicillin');
    await user.type(medicine(1).getByRole('textbox', { name: /Strength/ }), '500 mg');
    await user.click(section().getByRole('button', { name: 'Add medicine' }));
    expect(medicine(2).getByRole('textbox', { name: 'Generic name' })).toHaveFocus();
    await user.type(medicine(2).getByRole('textbox', { name: 'Generic name' }), 'Paracetamol');
    await user.type(medicine(2).getByRole('textbox', { name: 'Instructions' }), 'When needed');
    // The second goes first.
    await user.click(medicine(2).getByRole('button', { name: 'Move up medicine 2' }));
    expect(medicine(1).getByRole('textbox', { name: 'Generic name' })).toHaveValue('Paracetamol');
    await user.type(section().getByRole('textbox', { name: /Notes/ }), ' Back in a week');
    expect(await axe(container)).toHaveNoViolations();
    await user.click(section().getByRole('button', { name: 'Save prescription' }));

    await waitFor(() => {
      expect(saved).toHaveBeenCalledWith('Prescription saved.');
    });
    expect(sent).toEqual([
      {
        method: 'PUT',
        tenant: 'clinic-a',
        body: {
          items: [
            {
              genericName: 'Paracetamol',
              brandName: null,
              strength: null,
              dosageForm: null,
              quantity: null,
              instructions: 'When needed',
              duration: null,
            },
            {
              genericName: 'Amoxicillin',
              brandName: null,
              strength: '500 mg',
              dosageForm: null,
              quantity: null,
              instructions: 'One capsule three times a day',
              duration: null,
            },
          ],
          notes: ' Back in a week',
        },
      },
    ]);
    // The answer is what the editor now holds: nothing left to save.
    expect(medicine(1).getByRole('textbox', { name: 'Generic name' })).toHaveValue('Amoxicillin');
    expect(section().queryByRole('group', { name: 'Medicine 2' })).toBeNull();
    expect(section().queryByRole('button', { name: 'Discard changes' })).toBeNull();
  });

  it('asks for the generic name and instructions before sending anything', async () => {
    signInWith(DOCTOR);
    serveConsultation();
    const sent = servePrescriptionWrites();
    const user = userEvent.setup();
    renderConsultationPage();
    await user.click(await screen.findByRole('button', { name: 'Write a prescription' }));
    await user.click(section().getByRole('button', { name: 'Save prescription' }));
    const summary = await screen.findByRole('alert');
    expect(within(summary).getByText('2 things need fixing')).toBeInTheDocument();
    expect(within(summary).getByText('Medicine 1: Generic name')).toBeInTheDocument();
    expect(medicine(1).getByRole('textbox', { name: 'Generic name' })).toHaveAccessibleDescription(
      /Enter the generic name\./,
    );
    expect(medicine(1).getByRole('textbox', { name: 'Instructions' })).toHaveAccessibleDescription(
      /Enter how to take it\./,
    );
    expect(sent).toEqual([]);
  });

  it('refuses a field past its limit without cutting what was typed', async () => {
    signInWith(DOCTOR);
    serveConsultation();
    const sent = servePrescriptionWrites();
    const user = userEvent.setup();
    renderConsultationPage();
    await writeOne(user);
    const strength = medicine(1).getByRole('textbox', { name: /Strength/ });
    await user.click(strength);
    await user.paste('x'.repeat(51));
    expect(strength).toHaveValue('x'.repeat(51));
    await user.click(section().getByRole('button', { name: 'Save prescription' }));
    expect(await screen.findByText('Medicine 1: Strength')).toBeInTheDocument();
    expect(strength).toHaveAccessibleDescription(/At most 50 characters\./);
    expect(sent).toEqual([]);
  });

  it('removes a medicine while there are two or more, and says when 30 is the limit', async () => {
    signInWith(DOCTOR);
    serveConsultation(
      record({
        prescription: prescriptionAnswer({
          items: Array.from({ length: 30 }, (_, index) =>
            medicineAnswer({ position: index + 1, genericName: `Medicine ${String(index + 1)}` }),
          ),
        }),
      }),
    );
    const user = userEvent.setup();
    renderConsultationPage();
    await screen.findByRole('group', { name: 'Medicine 30' });
    expect(section().queryByRole('button', { name: 'Add medicine' })).toBeNull();
    expect(
      section().getByText('A prescription can have at most 30 medicines.'),
    ).toBeInTheDocument();
    await user.click(medicine(1).getByRole('button', { name: 'Remove medicine 1' }));
    expect(section().queryByRole('group', { name: 'Medicine 30' })).toBeNull();
    expect(section().getByRole('button', { name: 'Add medicine' })).toBeInTheDocument();
  });

  it('never offers to remove the only medicine: the prescription is removed instead, after asking', async () => {
    signInWith(DOCTOR);
    serveConsultation(record({ prescription: prescriptionAnswer() }));
    const sent = servePrescriptionWrites();
    const removed = vi.spyOn(notify, 'success');
    const user = userEvent.setup();
    renderConsultationPage();
    await screen.findByRole('group', { name: 'Medicine 1' });
    expect(medicine(1).queryByRole('button', { name: /Remove/ })).toBeNull();
    await user.click(section().getByRole('button', { name: 'Remove prescription' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Remove this prescription?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(sent).toEqual([]);
    await user.click(section().getByRole('button', { name: 'Remove prescription' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Remove prescription',
      }),
    );
    expect(await section().findByText('No prescription')).toBeInTheDocument();
    expect(sent).toEqual([{ method: 'DELETE', body: undefined, tenant: 'clinic-a' }]);
    expect(removed).toHaveBeenCalledWith('Prescription removed.');
  });

  it('discards changes back to what was saved', async () => {
    signInWith(DOCTOR);
    serveConsultation(record({ prescription: prescriptionAnswer() }));
    const user = userEvent.setup();
    renderConsultationPage();
    await screen.findByRole('group', { name: 'Medicine 1' });
    const name = medicine(1).getByRole('textbox', { name: 'Generic name' });
    await user.clear(name);
    await user.type(name, 'Cefalexin');
    await user.click(section().getByRole('button', { name: 'Discard changes' }));
    expect(medicine(1).getByRole('textbox', { name: 'Generic name' })).toHaveValue('Amoxicillin');
  });

  it('puts the API’s field problems under the right medicine', async () => {
    signInWith(DOCTOR);
    serveConsultation(
      record({
        prescription: prescriptionAnswer({
          items: [medicineAnswer(), medicineAnswer({ position: 2, genericName: 'Paracetamol' })],
        }),
      }),
    );
    servePrescriptionWrites({
      answer: () =>
        apiRefusal({
          status: 400,
          code: 'VALIDATION_FAILED',
          details: [{ field: 'items[1].instructions', code: 'TOO_LONG', message: 'Too long.' }],
        }),
    });
    const user = userEvent.setup();
    renderConsultationPage();
    await screen.findByRole('group', { name: 'Medicine 2' });
    await user.type(medicine(2).getByRole('textbox', { name: /Duration/ }), ' more');
    await user.click(section().getByRole('button', { name: 'Save prescription' }));
    expect(await screen.findByText('Medicine 2: Instructions')).toBeInTheDocument();
    expect(medicine(2).getByRole('textbox', { name: 'Instructions' })).toHaveAccessibleDescription(
      /\S/,
    );
    expect(medicine(1).getByRole('textbox', { name: 'Instructions' })).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('waits behind a note being saved, and is sent after it', async () => {
    signInWith(DOCTOR);
    serveConsultation();
    const order: string[] = [];
    server.use(
      http.patch(`${API}/encounters/${ENCOUNTER_ID}`, async () => {
        order.push('note sent');
        await delay(50);
        order.push('note saved');
        return HttpResponse.json({ data: record({ version: 2, plan: 'Fluids.' }) });
      }),
    );
    servePrescriptionWrites({
      answer: () => {
        order.push('prescription sent');
        return HttpResponse.json({
          data: record({ version: 3, plan: 'Fluids.', prescription: prescriptionAnswer() }),
        });
      },
    });
    const user = userEvent.setup();
    renderConsultationPage();
    await user.type(await screen.findByRole('textbox', { name: 'Plan' }), 'Fluids.');
    await writeOne(user);
    await user.click(section().getByRole('button', { name: 'Save prescription' }));
    await waitFor(() => {
      expect(order).toEqual(['note sent', 'note saved', 'prescription sent']);
    });
  });

  it('keeps what was typed to copy when the consultation was signed meanwhile', async () => {
    signInWith(DOCTOR);
    serveConsultation(
      record(),
      record({
        status: 'finalized',
        version: 2,
        finalizedAt: '2026-12-07T02:15:00.000Z',
        finalizedBy: { membershipId: 'm1', fullName: 'Dr. Dan Doctor' },
      }),
    );
    servePrescriptionWrites({
      answer: () => apiRefusal({ status: 409, code: 'RECORD_FINALIZED' }),
    });
    const user = userEvent.setup();
    renderConsultationPage();
    await writeOne(user);
    await user.click(section().getByRole('button', { name: 'Save prescription' }));
    const box = await screen.findByRole('region', {
      name: 'Not saved: this consultation was signed or voided',
    });
    expect(within(box).getByText(/Amoxicillin: One capsule three times a day/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Prescription' })).toBeNull();
  });

  it('stops signing while the prescription has unsaved changes', async () => {
    signInAsItsPractitioner();
    serveConsultation(record({ assessment: 'Pharyngitis.' }));
    let signs = 0;
    server.use(
      http.post(`${API}/encounters/${ENCOUNTER_ID}/sign`, () => {
        signs += 1;
        return HttpResponse.json({ data: record({ status: 'finalized' }) });
      }),
    );
    const user = userEvent.setup();
    renderConsultationPage();
    await writeOne(user);
    await user.click(screen.getByRole('button', { name: 'Sign consultation' }));
    expect(
      await screen.findByText('Some of what you typed is not saved. Save it again before signing.'),
    ).toBeInTheDocument();
    expect(signs).toBe(0);
  });
});

describe('PrescriptionSection: reading a prescription (10.13)', () => {
  it('shows a nurse the draft prescription as text, generic name above the brand', async () => {
    signInWith();
    serveConsultation(
      record({
        prescription: prescriptionAnswer({
          items: [
            medicineAnswer(),
            medicineAnswer({
              position: 2,
              genericName: 'Paracetamol',
              brandName: null,
              strength: null,
              dosageForm: null,
              quantity: null,
              duration: null,
              instructions: 'When needed',
            }),
          ],
          notes: 'Back in a week',
        }),
      }),
    );
    const { container } = renderConsultationPage();
    const shown = within(await screen.findByRole('region', { name: 'Prescription' }));
    expect(shown.queryByRole('textbox')).toBeNull();
    expect(shown.queryByRole('button')).toBeNull();
    expect(
      shown.getByText('Draft prescription: not issued until the consultation is signed.'),
    ).toBeInTheDocument();
    const items = shown.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    const [one, two] = items as [HTMLElement, HTMLElement];
    const first = within(one);
    expect(first.getByText('Amoxicillin')).toBeInTheDocument();
    expect(first.getByText('(Amoxil)')).toBeInTheDocument();
    expect(first.getByText('500 mg · capsule · #21')).toBeInTheDocument();
    expect(first.getByText('One capsule three times a day')).toBeInTheDocument();
    expect(first.getByText('Duration: 7 days')).toBeInTheDocument();
    expect(within(two).getByText('Paracetamol')).toBeInTheDocument();
    expect(within(two).queryByText(/Duration/)).toBeNull();
    expect(shown.getByText('Back in a week')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows no section to someone who cannot write one when there is none', async () => {
    signInWith();
    serveConsultation();
    renderConsultationPage();
    await screen.findByText('Main');
    expect(screen.queryByRole('region', { name: 'Prescription' })).toBeNull();
  });

  it('shows a signed prescription with its number and issue time in the branch’s zone', async () => {
    signInWith(DOCTOR);
    serveConsultation(
      record({
        status: 'finalized',
        finalizedAt: '2026-12-07T02:15:00.000Z',
        finalizedBy: { membershipId: 'm1', fullName: 'Dr. Dan Doctor' },
        prescription: prescriptionAnswer({
          prescriptionNumber: 'RX-000001',
          issuedAt: '2026-12-07T02:15:00.000Z',
        }),
      }),
    );
    renderConsultationPage();
    const shown = within(await screen.findByRole('region', { name: 'Prescription' }));
    expect(shown.getByText('RX-000001')).toBeInTheDocument();
    expect(shown.getByText('Issued Dec 7, 2026 at 10:15 AM')).toBeInTheDocument();
    expect(shown.queryByText(/Draft prescription/)).toBeNull();
    expect(shown.queryByRole('textbox')).toBeNull();
  });
});

describe('PrescriptionSection: printing (10.14)', () => {
  const PRINT_PATH = `/consultations/${ENCOUNTER_ID}/prescription`;
  const saved = prescriptionAnswer();

  it('offers Print prescription to a nurse, as a link that reads nothing by itself', async () => {
    signInWith();
    serveConsultation(record({ prescription: saved }));
    renderConsultationPage();
    const shown = within(await screen.findByRole('region', { name: 'Prescription' }));
    expect(shown.getByRole('link', { name: 'Print prescription' })).toHaveAttribute(
      'href',
      PRINT_PATH,
    );
    // Any request to the print address would fail the spec: no read until the page is opened.
  });

  it('offers it on a signed consultation too', async () => {
    signInWith(DOCTOR);
    serveConsultation(
      record({
        status: 'finalized',
        finalizedAt: '2026-12-07T02:15:00.000Z',
        finalizedBy: { membershipId: 'm1', fullName: 'Dr. Dan Doctor' },
        prescription: prescriptionAnswer({
          prescriptionNumber: 'RX-000001',
          issuedAt: '2026-12-07T02:15:00.000Z',
        }),
      }),
    );
    renderConsultationPage();
    const shown = within(await screen.findByRole('region', { name: 'Prescription' }));
    expect(shown.getByRole('link', { name: 'Print prescription' })).toHaveAttribute(
      'href',
      PRINT_PATH,
    );
  });

  it('does not offer it for a voided consultation', async () => {
    signInWith();
    serveConsultation(
      record({
        status: 'voided',
        voidedAt: '2026-12-07T03:00:00.000Z',
        voidReason: 'Wrong patient',
        prescription: saved,
      }),
    );
    renderConsultationPage();
    const shown = within(await screen.findByRole('region', { name: 'Prescription' }));
    expect(shown.getByText('Amoxicillin')).toBeInTheDocument();
    expect(shown.queryByRole('link', { name: 'Print prescription' })).toBeNull();
  });

  it('offers it to the doctor once the prescription is saved, not before', async () => {
    signInWith(DOCTOR);
    serveConsultation();
    servePrescriptionWrites();
    const user = userEvent.setup();
    renderConsultationPage();
    await screen.findByRole('region', { name: 'Prescription' });
    expect(section().queryByRole('link', { name: 'Print prescription' })).toBeNull();
    await writeOne(user);
    expect(section().queryByRole('link', { name: 'Print prescription' })).toBeNull();
    expect(section().queryByRole('button', { name: 'Print prescription' })).toBeNull();
    await user.click(section().getByRole('button', { name: 'Save prescription' }));
    expect(await section().findByRole('link', { name: 'Print prescription' })).toHaveAttribute(
      'href',
      PRINT_PATH,
    );
  });

  it('asks the doctor to save first when there are unsaved changes, because the printout is the saved one', async () => {
    signInWith(DOCTOR);
    serveConsultation(record({ prescription: saved }));
    const user = userEvent.setup();
    renderConsultationPage();
    await screen.findByRole('group', { name: 'Medicine 1' });
    expect(section().getByRole('link', { name: 'Print prescription' })).toBeInTheDocument();
    await user.type(medicine(1).getByRole('textbox', { name: /Strength/ }), '0');
    expect(section().queryByRole('link', { name: 'Print prescription' })).toBeNull();
    await user.click(section().getByRole('button', { name: 'Print prescription' }));
    expect(
      await section().findByText('Save the prescription first. The printout shows what is saved.'),
    ).toBeInTheDocument();
    // Going back to what is saved offers the link again.
    await user.click(section().getByRole('button', { name: 'Discard changes' }));
    expect(section().getByRole('link', { name: 'Print prescription' })).toBeInTheDocument();
    expect(
      section().queryByText('Save the prescription first. The printout shows what is saved.'),
    ).toBeNull();
  });
});
