import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import { server } from '@/test/msw/server.ts';
import { templateAnswer } from '@/test/prescription-print.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { SigningReadiness } from './SigningReadiness.tsx';

const API = 'http://localhost:3000/api/v1';
const SIGNATURE_TEXT = 'Store a signature, or choose to sign by hand in the prescription settings.';
const PRC_TEXT = 'This prescription needs the PRC licence number on the practitioner profile.';

function signIn(permissions: string[] = ['encounters.sign']) {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'me@example.com', fullName: 'Me' },
    memberships: [],
    activeTenantId: 'clinic-a',
    permissions,
    platformRole: 'none',
    practitionerProfileId: 'pr1',
    membershipId: 'm1',
  });
}
afterEach(() => {
  sessionStore.set({ status: 'signed-out' });
});

function serve({
  template = templateAnswer(),
  prc = '0000001',
  templateFails = false,
}: {
  template?: Record<string, unknown>;
  prc?: string | null;
  templateFails?: boolean;
} = {}) {
  const reads = { template: 0, practitioner: 0, others: [] as string[] };
  server.use(
    http.get(`${API}/practitioners/pr1/prescription-template`, () => {
      reads.template += 1;
      return templateFails
        ? HttpResponse.json(
            { error: { status: 500, code: 'INTERNAL', message: 'x', requestId: 'r' } },
            { status: 500 },
          )
        : HttpResponse.json({ data: template });
    }),
    http.get(`${API}/practitioners/pr1`, () => {
      reads.practitioner += 1;
      return HttpResponse.json({
        data: { id: 'pr1', displayName: 'Dr. Dan Doctor, MD', prcLicenseNumber: prc, schedule: [] },
      });
    }),
  );
  return reads;
}
const show = (hasPrescription = true) =>
  renderWithProviders(<SigningReadiness profileId="pr1" hasPrescription={hasPrescription} />);

describe('SigningReadiness: the warning before Sign (P10-62)', () => {
  it('asks for nothing and shows nothing without a saved prescription', async () => {
    signIn();
    const reads = serve();
    const { container } = show(false);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(container).toBeEmptyDOMElement();
    expect(reads.template + reads.practitioner).toBe(0);
  });

  it('shows nothing when a signature is stored and the profile has its PRC number', async () => {
    signIn();
    const reads = serve();
    const { container } = show();
    await vi_waitFor(() => reads.template + reads.practitioner === 2);
    expect(screen.queryByText(SIGNATURE_TEXT)).toBeNull();
    expect(screen.queryByText(PRC_TEXT)).toBeNull();
    expect(container).toBeEmptyDOMElement();
  });

  it('warns that no signature is stored, with a link to the prescription settings', async () => {
    signIn();
    serve({ template: templateAnswer({ hasActiveSignature: false }) });
    const { container } = show();
    expect(await screen.findByText(SIGNATURE_TEXT)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Prescription settings' })).toHaveAttribute(
      'href',
      '/practitioners/pr1/prescriptions',
    );
    // A warning, not a refusal: nothing was tried yet.
    expect(screen.queryByText(/Nothing was signed/)).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('does not warn when the hand line is chosen, even with no signature stored', async () => {
    signIn();
    const reads = serve({
      template: templateAnswer({ hasActiveSignature: false, embedSignature: false }),
    });
    show();
    await vi_waitFor(() => reads.template + reads.practitioner === 2);
    expect(screen.queryByText(SIGNATURE_TEXT)).toBeNull();
  });

  it('warns about a missing PRC number, with a link for someone who manages practitioners', async () => {
    signIn(['encounters.sign', 'practitioners.manage']);
    serve({ prc: null });
    show();
    expect(await screen.findByText(PRC_TEXT)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit practitioner profile' })).toHaveAttribute(
      'href',
      '/practitioners/pr1/edit',
    );
  });

  it('tells a doctor who cannot edit the profile to ask a clinic admin', async () => {
    signIn(['encounters.sign']);
    serve({ prc: null });
    show();
    expect(await screen.findByText(PRC_TEXT)).toBeInTheDocument();
    expect(screen.getByText('Ask a clinic admin to add it.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit practitioner profile' })).toBeNull();
  });

  it('shows both when both are missing', async () => {
    signIn();
    serve({ prc: '  ', template: templateAnswer({ hasActiveSignature: false }) });
    show();
    const box = (await screen.findByText(PRC_TEXT)).closest<HTMLElement>('[role="status"]');
    if (!box) throw new Error('no warning');
    expect(within(box).getByText(SIGNATURE_TEXT)).toBeInTheDocument();
  });

  it('is only a hint: when a read fails nothing is shown and nothing breaks', async () => {
    signIn();
    const reads = serve({ templateFails: true });
    const { container } = show();
    await vi_waitFor(() => reads.template >= 1 && reads.practitioner >= 1);
    expect(container).toBeEmptyDOMElement();
  });
});

/** Waits until `done()` is true (the reads happened), without a fixed pause. */
async function vi_waitFor(done: () => boolean): Promise<void> {
  const until = Date.now() + 2000;
  while (!done() && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 10));
  await new Promise((resolve) => setTimeout(resolve, 30));
}
