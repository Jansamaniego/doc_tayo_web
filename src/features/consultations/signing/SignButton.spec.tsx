import { screen, waitFor, within } from '@testing-library/react';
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
  signInAsItsPractitioner,
  signInWith,
} from '@/test/consultation-page.tsx';
import { encounterAnswer, prescriptionAnswer } from '@/test/encounters.ts';
import { templateAnswer } from '@/test/prescription-print.ts';
import { server } from '@/test/msw/server.ts';

const record = (over: Record<string, unknown> = {}) =>
  encounterAnswer({ id: ENCOUNTER_ID, assessment: 'Viral infection.', ...over });
const signed = (over: Record<string, unknown> = {}) =>
  record({
    status: 'finalized',
    finalizedAt: '2026-12-07T02:00:00.000Z',
    finalizedBy: { membershipId: 'm1', fullName: 'Dr. Dan Doctor' },
    ...over,
  });

/** Every write, in order, with its body; signing answers with `answer`. */
function serveWrites(
  answer: () => Response = () => HttpResponse.json({ data: signed({ version: 2 }) }),
) {
  const sent: { what: string; body: Record<string, unknown>; tenant: string | null }[] = [];
  const keep = async (what: string, request: Request) => {
    sent.push({
      what,
      body: (await request.json()) as Record<string, unknown>,
      tenant: request.headers.get('x-expected-tenant-id'),
    });
  };
  server.use(
    http.post(`${API}/encounters/${ENCOUNTER_ID}/sign`, async ({ request }) => {
      await keep('sign', request);
      return answer();
    }),
    http.patch(`${API}/encounters/${ENCOUNTER_ID}`, async ({ request }) => {
      await keep('save', request);
      const { version, ...changes } = sent.at(-1)?.body ?? {};
      return HttpResponse.json({ data: record({ ...changes, version: Number(version) + 1 }) });
    }),
  );
  return sent;
}

const signButton = () => screen.findByRole('button', { name: 'Sign consultation' });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-07T02:00:00.000Z') });
  vi.spyOn(notify, 'success');
  signInAsItsPractitioner();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStore.set({ status: 'signed-out' });
});

describe('SignButton: the consultation’s own practitioner signs', () => {
  it('asks first, then signs with the version in the opened clinic and shows it read-only', async () => {
    const reads = serveConsultation(record());
    const sent = serveWrites();
    const user = userEvent.setup();
    const { container } = renderConsultationPage();
    await user.click(await signButton());
    const confirm = screen.getByRole('alertdialog', {
      name: 'Sign the consultation of Juan Dela Cruz?',
    });
    expect(confirm).toHaveTextContent(
      'Signing cannot be undone. The record can then only be corrected with an amendment.',
    );
    expect(await axe(document.body)).toHaveNoViolations();
    await user.click(within(confirm).getByRole('button', { name: 'Sign' }));
    expect(await screen.findByText(/Signed by Dr. Dan Doctor/)).toBeInTheDocument();
    expect(sent).toEqual([{ what: 'sign', body: { version: 1 }, tenant: 'clinic-a' }]);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign consultation' })).not.toBeInTheDocument();
    expect(vi.spyOn(notify, 'success')).toHaveBeenCalledWith('Consultation signed.');
    expect(reads()).toBe(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('saves what is being typed first, then signs with the version of that answer', async () => {
    serveConsultation(record());
    const sent = serveWrites();
    const user = userEvent.setup();
    renderConsultationPage();
    await user.type(await screen.findByRole('textbox', { name: 'Plan' }), 'Rest.');
    await user.click(await signButton());
    const confirm = await screen.findByRole('alertdialog');
    expect(sent.map(({ what }) => what)).toEqual(['save']);
    await user.click(within(confirm).getByRole('button', { name: 'Sign' }));
    await waitFor(() => {
      expect(sent[1]).toEqual({ what: 'sign', body: { version: 2 }, tenant: 'clinic-a' });
    });
  });

  it('does not ask while something typed could not be saved', async () => {
    serveConsultation(record());
    server.use(
      http.patch(`${API}/encounters/${ENCOUNTER_ID}`, () =>
        apiRefusal({ status: 500, code: 'INTERNAL_ERROR' }),
      ),
    );
    const user = userEvent.setup();
    renderConsultationPage();
    await user.type(await screen.findByRole('textbox', { name: 'Plan' }), 'Rest.');
    await user.click(await signButton());
    expect(
      await screen.findByText('Some of what you typed is not saved. Save it again before signing.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('cancelling signs nothing', async () => {
    serveConsultation(record());
    const sent = serveWrites();
    const user = userEvent.setup();
    renderConsultationPage();
    await user.click(await signButton());
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }),
    );
    expect(sent).toEqual([]);
    expect(await signButton()).toBeInTheDocument();
  });

  it('says why it cannot be signed without an assessment or a diagnosis, and does not ask', async () => {
    serveConsultation(record({ assessment: '   ' }));
    const sent = serveWrites();
    const user = userEvent.setup();
    renderConsultationPage();
    const button = await signButton();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription('Add an assessment or a diagnosis to sign.');
    await user.click(button);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('can be signed with a diagnosis and no assessment', async () => {
    serveConsultation(
      record({
        assessment: null,
        diagnoses: [{ id: 'd1', icd10Code: null, description: 'Cough', isPrimary: true }],
      }),
    );
    serveWrites();
    renderConsultationPage();
    expect(await signButton()).not.toHaveAttribute('aria-disabled');
  });

  it('is not offered to another doctor or a nurse, who see who can sign', async () => {
    signInWith(DOCTOR);
    serveConsultation(record());
    const first = renderConsultationPage();
    expect(
      await screen.findByText('Only Dr. Dan Doctor, MD can sign this consultation.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign consultation' })).toBeNull();
    first.unmount();

    signInWith();
    serveConsultation(record());
    renderConsultationPage();
    await screen.findByText('Main');
    expect(screen.queryByRole('button', { name: 'Sign consultation' })).toBeNull();
  });
});

describe('SignButton: a prescription that cannot be signed yet (P10-61, P10-62)', () => {
  const PRC_REFUSED =
    'This prescription needs the PRC licence number on the practitioner profile. Nothing was signed.';
  const SIGNATURE_REFUSED =
    'Store a signature, or choose to sign by hand in the prescription settings. Nothing was signed.';
  const withPrescription = () => record({ prescription: prescriptionAnswer() });
  const confirmSigning = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await signButton());
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sign' }));
  };
  function serveReadiness({ ready = true }: { ready?: boolean } = {}) {
    server.use(
      http.get(`${API}/practitioners/pr1/prescription-template`, () =>
        HttpResponse.json({ data: templateAnswer({ hasActiveSignature: ready }) }),
      ),
      http.get(`${API}/practitioners/pr1`, () =>
        HttpResponse.json({
          data: {
            id: 'pr1',
            displayName: 'Dr. Dan Doctor, MD',
            prcLicenseNumber: ready ? '0000001' : null,
            schedule: [],
          },
        }),
      ),
    );
  }

  it('says nothing was signed when the PRC number is missing, and leaves a draft with the same version', async () => {
    const reads = serveConsultation(withPrescription());
    const sent = serveWrites(() => apiRefusal({ status: 422, code: 'PRESCRIBER_DETAILS_MISSING' }));
    serveReadiness();
    const user = userEvent.setup();
    renderConsultationPage();
    await confirmSigning(user);
    expect(await screen.findByText(PRC_REFUSED)).toBeInTheDocument();
    expect(screen.getByText('Ask a clinic admin to add it.')).toBeInTheDocument();
    expect(await signButton()).toBeInTheDocument();
    // Nothing was signed, so the consultation is not read again.
    expect(reads()).toBe(1);
    expect(sent.map((write) => write.what)).toEqual(['sign']);
  });

  it('links to the profile for someone who manages practitioners', async () => {
    signInWith([...DOCTOR, 'practitioners.manage']);
    sessionStore.set({
      ...(sessionStore.get() as Extract<
        ReturnType<typeof sessionStore.get>,
        { status: 'signed-in' }
      >),
      practitionerProfileId: 'pr1',
      membershipId: 'm1',
    });
    serveConsultation(withPrescription());
    serveWrites(() => apiRefusal({ status: 422, code: 'PRESCRIBER_DETAILS_MISSING' }));
    serveReadiness();
    const user = userEvent.setup();
    renderConsultationPage();
    await confirmSigning(user);
    await screen.findByText(PRC_REFUSED);
    expect(screen.getByRole('link', { name: 'Edit practitioner profile' })).toHaveAttribute(
      'href',
      '/practitioners/pr1/edit',
    );
  });

  it('says nothing was signed when no signature is stored, with the way to fix it', async () => {
    serveConsultation(withPrescription());
    serveWrites(() => apiRefusal({ status: 422, code: 'SIGNATURE_MISSING' }));
    serveReadiness();
    const user = userEvent.setup();
    renderConsultationPage();
    await confirmSigning(user);
    expect(await screen.findByText(SIGNATURE_REFUSED)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Prescription settings' })).toHaveAttribute(
      'href',
      '/practitioners/pr1/prescriptions',
    );
  });

  it('signs on the same version once it is fixed', async () => {
    serveConsultation(withPrescription());
    let refuse = true;
    const sent = serveWrites(() =>
      refuse
        ? apiRefusal({ status: 422, code: 'SIGNATURE_MISSING' })
        : HttpResponse.json({ data: signed({ version: 2 }) }),
    );
    serveReadiness();
    const user = userEvent.setup();
    renderConsultationPage();
    await confirmSigning(user);
    await screen.findByText(SIGNATURE_REFUSED);
    refuse = false;
    await confirmSigning(user);
    await waitFor(() => {
      expect(
        sent.filter((write) => write.what === 'sign').map((write) => write.body.version),
      ).toEqual([1, 1]);
    });
    await waitFor(() => {
      expect(screen.queryByText(SIGNATURE_REFUSED)).toBeNull();
    });
  });

  it('warns above the button before anything is tried, and the button stays usable', async () => {
    serveConsultation(withPrescription());
    serveWrites();
    serveReadiness({ ready: false });
    renderConsultationPage();
    expect(
      await screen.findByText(
        'Store a signature, or choose to sign by hand in the prescription settings.',
      ),
    ).toBeInTheDocument();
    expect(await signButton()).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('does not read the template or the profile for a consultation with no prescription', async () => {
    serveConsultation(record());
    serveWrites();
    let reads = 0;
    server.use(
      http.get(`${API}/practitioners/pr1/prescription-template`, () => {
        reads += 1;
        return HttpResponse.json({ data: templateAnswer() });
      }),
    );
    renderConsultationPage();
    await signButton();
    expect(reads).toBe(0);
  });
});

describe('SignButton: refusals', () => {
  const confirmSigning = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await signButton());
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sign' }));
  };

  it('incomplete: says what is missing, and stays a draft', async () => {
    serveConsultation(record());
    serveWrites(() => apiRefusal({ status: 422, code: 'ENCOUNTER_INCOMPLETE' }));
    const user = userEvent.setup();
    renderConsultationPage();
    await confirmSigning(user);
    expect(
      await screen.findByText('Add an assessment or a diagnosis before signing.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Plan' })).toBeInTheDocument();
  });

  it('handed to another doctor meanwhile: reads it again and names who can sign', async () => {
    const reads = serveConsultation(
      record(),
      record({
        version: 3,
        practitioner: { membershipId: 'm2', profileId: 'p2', displayName: 'Dr. Ben Lim' },
      }),
    );
    serveWrites(() => apiRefusal({ status: 403, code: 'NOT_ENCOUNTER_PRACTITIONER' }));
    const user = userEvent.setup();
    renderConsultationPage();
    await confirmSigning(user);
    expect(
      await screen.findByText('Only Dr. Ben Lim can sign this consultation.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign consultation' })).toBeNull();
    expect(reads()).toBe(2);
  });

  it('changed meanwhile: reads it again, lists what changed, and signs only when pressed again', async () => {
    const reads = serveConsultation(
      record(),
      record({
        version: 3,
        diagnoses: [{ id: 'd1', icd10Code: null, description: 'Cough', isPrimary: true }],
      }),
    );
    let refuse = true;
    const sent = serveWrites(() => {
      if (refuse) {
        refuse = false;
        return apiRefusal({ status: 409, code: 'VERSION_CONFLICT' });
      }
      return HttpResponse.json({ data: signed({ version: 4 }) });
    });
    const user = userEvent.setup();
    renderConsultationPage();
    await confirmSigning(user);
    const alert = await screen.findByRole('alert', { name: /Someone else changed/ });
    expect(within(alert).getByText('Diagnoses: none → 1 diagnosis')).toBeInTheDocument();
    expect(reads()).toBe(2);
    expect(sent).toHaveLength(1);
    await confirmSigning(user);
    await waitFor(() => {
      expect(sent[1]?.body).toEqual({ version: 3 });
    });
    expect(await screen.findByText(/Signed by/)).toBeInTheDocument();
  });

  it('already signed or voided: reads it again and shows it as it is', async () => {
    const reads = serveConsultation(record(), signed({ version: 5 }));
    serveWrites(() => apiRefusal({ status: 409, code: 'CONFLICT' }));
    const user = userEvent.setup();
    renderConsultationPage();
    await confirmSigning(user);
    expect(await screen.findByText(/Signed by Dr. Dan Doctor/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(reads()).toBe(2);
  });
});
