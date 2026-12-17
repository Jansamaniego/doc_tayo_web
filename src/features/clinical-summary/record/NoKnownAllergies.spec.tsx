import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { createQueryClient } from '@/app/query-client.ts';
import { sessionStore } from '@/api/session/session-store.ts';
import { notify } from '@/design-system/components/toast.tsx';
import { allergy, serveSummary, summaryAnswer } from '@/test/clinical-summary.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { ClinicalSummary } from '../ClinicalSummary.tsx';

const API = 'http://localhost:3000/api/v1';

function signIn(permissions = ['encounters.read', 'encounters.intake']) {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'me@example.com', fullName: 'Me' },
    memberships: [],
    activeTenantId: 'clinic-a',
    permissions,
    platformRole: 'none',
    practitionerProfileId: null,
    membershipId: null,
  });
}
const state = (over: Record<string, unknown>) => () =>
  HttpResponse.json({ data: summaryAnswer(over) });
function serveConfirm(answer?: () => Response) {
  const sent: { body: string; tenant: string | null }[] = [];
  server.use(
    http.post(`${API}/patients/p1/allergies/no-known`, async ({ request }) => {
      sent.push({
        body: await request.text(),
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      return (
        answer?.() ??
        HttpResponse.json({
          data: {
            patientId: 'p1',
            allergyState: 'no_known_allergies',
            noKnownAllergiesAt: '2026-12-17T02:00:00.000Z',
          },
        })
      );
    }),
  );
  return sent;
}
const render = () =>
  renderWithProviders(
    <ClinicalSummary patientId="p1" patientName="Juan Dela Cruz" timeZone="Asia/Manila" />,
    {
      queryClient: createQueryClient({
        onForbidden: () => undefined,
        onClinicLost: () => undefined,
        onTenantMismatch: () => undefined,
      }),
    },
  );
const loaded = () => screen.findByRole('region', { name: 'Allergies' });

beforeEach(() => {
  vi.spyOn(notify, 'success');
  signIn();
});
afterEach(() => {
  vi.restoreAllMocks();
  sessionStore.set({ status: 'signed-out' });
});

describe('No known allergies (a clinical statement: asked first)', () => {
  it('is offered when allergies were never asked, asks naming the patient, then reads again', async () => {
    const reads = serveSummary();
    const sent = serveConfirm();
    const user = userEvent.setup();
    const { container } = render();
    await loaded();
    await user.click(screen.getByRole('button', { name: 'No known allergies' }));
    const confirm = screen.getByRole('alertdialog', {
      name: 'Confirm that Juan Dela Cruz has no known allergies?',
    });
    expect(await axe(document.body)).toHaveNoViolations();
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(sent).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'No known allergies' }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Confirm' }),
    );
    await waitFor(() => {
      expect(sent).toEqual([{ body: '', tenant: 'clinic-a' }]);
    });
    await waitFor(() => {
      expect(reads()).toBe(2);
    });
    expect(vi.spyOn(notify, 'success')).toHaveBeenCalledWith('No known allergies confirmed.');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('is offered again as "Confirm again" once confirmed', async () => {
    serveSummary({
      answer: state({
        allergyState: 'no_known_allergies',
        noKnownAllergiesAt: '2026-12-14T17:00:00.000Z',
      }),
    });
    render();
    await loaded();
    expect(screen.getByRole('button', { name: 'Confirm again' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'No known allergies' })).toBeNull();
  });

  it('is never offered while an allergy is active, or to someone who only reads', async () => {
    serveSummary({
      answer: state({ allergyState: 'has_allergies', allergies: [allergy('a1')] }),
    });
    const first = render();
    await loaded();
    expect(screen.queryByRole('button', { name: /No known allergies|Confirm again/ })).toBeNull();
    first.unmount();

    signIn(['encounters.read']);
    serveSummary();
    render();
    await loaded();
    expect(screen.queryByRole('button', { name: 'No known allergies' })).toBeNull();
  });

  it('refused because an allergy was recorded meanwhile: reads again and says so', async () => {
    const reads = serveSummary();
    serveConfirm(() =>
      HttpResponse.json(
        { error: { status: 409, code: 'CONFLICT', message: 'x', requestId: 'r' } },
        { status: 409 },
      ),
    );
    const user = userEvent.setup();
    render();
    await loaded();
    await user.click(screen.getByRole('button', { name: 'No known allergies' }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Confirm' }),
    );
    expect(
      await screen.findByText(
        'An allergy is on the list. Take it off the list before confirming no known allergies.',
      ),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(reads()).toBe(2);
    });
  });
});
