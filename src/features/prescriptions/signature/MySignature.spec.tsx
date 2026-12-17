import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import { notify, ToastRegion } from '@/design-system/components/toast.tsx';
import { server } from '@/test/msw/server.ts';
import { SIGNATURE_IMAGE, signatureAnswer } from '@/test/prescription-print.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { MySignature, RemoveSignature } from './MySignature.tsx';

const API = 'http://localhost:3000/api/v1';
const errorBody = (status: number, code: string) =>
  HttpResponse.json({ error: { status, code, message: 'x', requestId: 'req-ms' } }, { status });

beforeEach(() => {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'me@example.com', fullName: 'Me' },
    memberships: [
      {
        tenantId: 'clinic-a',
        tenantName: 'Sunrise Clinic',
        tenantStatus: 'active',
        membershipStatus: 'active',
        roles: [{ key: 'doctor', name: 'Doctor' }],
      },
    ],
    activeTenantId: 'clinic-a',
    permissions: ['encounters.sign', 'tenant.read'],
    platformRole: 'none',
    practitionerProfileId: 'pr1',
    membershipId: null,
  });
  server.use(
    http.get(`${API}/tenant`, () => HttpResponse.json({ data: { timezone: 'Asia/Manila' } })),
  );
});
afterEach(() => {
  sessionStore.set({ status: 'signed-out' });
  notify.clear();
});

function serve({
  stored = signatureAnswer(),
  readError,
  removeReply,
}: {
  stored?: Record<string, unknown> | null | undefined;
  readError?: () => Response;
  removeReply?: () => Response;
} = {}) {
  const state = { reads: 0, deletes: 0, headers: [] as (string | null)[] };
  server.use(
    http.get(`${API}/practitioners/pr1/signature`, () => {
      state.reads += 1;
      return readError ? readError() : HttpResponse.json({ data: stored });
    }),
    http.delete(`${API}/practitioners/pr1/signature`, ({ request }) => {
      state.deletes += 1;
      state.headers.push(request.headers.get('X-Expected-Tenant-Id'));
      return removeReply ? removeReply() : HttpResponse.json({ data: null });
    }),
    http.get(`${API}/practitioners/pr1/prescription-template`, () =>
      HttpResponse.json({ data: { profileId: 'pr1', hasActiveSignature: false } }),
    ),
  );
  return state;
}
const mine = () =>
  renderWithProviders(
    <>
      <MySignature profileId="pr1" />
      <ToastRegion />
    </>,
  );

describe('MySignature: the doctor’s own (P10-59)', () => {
  it('shows the stored signature and when it was stored, with Replace and Remove', async () => {
    serve();
    const { container } = mine();
    const image = await screen.findByRole('img', { name: 'Your stored signature' });
    expect(image).toHaveAttribute('src', SIGNATURE_IMAGE);
    expect(await screen.findByText('Stored Dec 1, 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace signature' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove signature' })).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('says when none is stored, and offers to store one', async () => {
    serve({ stored: null });
    mine();
    expect(await screen.findByText('No signature stored')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Store a signature' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove signature' })).toBeNull();
  });

  it('opens the dialog to store or replace', async () => {
    serve({ stored: null });
    mine();
    await userEvent.click(await screen.findByRole('button', { name: 'Store a signature' }));
    expect(await screen.findByRole('dialog', { name: 'Store a signature' })).toBeInTheDocument();
  });

  it('is read when it is opened and not kept after it is left (the image is the most sensitive one)', async () => {
    const state = serve();
    const first = mine();
    await screen.findByRole('img', { name: 'Your stored signature' });
    first.unmount();
    mine();
    await screen.findByRole('img', { name: 'Your stored signature' });
    expect(state.reads).toBe(2);
  });

  it('shows the failure with Try again', async () => {
    const state = serve({ readError: () => errorBody(500, 'INTERNAL') });
    mine();
    expect(await screen.findByText(/req-ms/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => {
      expect(state.reads).toBe(2);
    });
  });
});

describe('MySignature: removing (P10-60)', () => {
  it('asks first, naming what happens, and sends nothing when the person cancels', async () => {
    const state = serve();
    mine();
    await userEvent.click(await screen.findByRole('button', { name: 'Remove signature' }));
    const ask = await screen.findByRole('alertdialog');
    expect(ask).toHaveTextContent('Remove your signature?');
    expect(ask).toHaveTextContent('Prescriptions already issued keep theirs.');
    await userEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    expect(state.deletes).toBe(0);
  });

  it('removes it once confirmed, for the clinic it was opened in, and says so', async () => {
    const state = serve();
    mine();
    await userEvent.click(await screen.findByRole('button', { name: 'Remove signature' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Remove signature',
      }),
    );
    expect(await screen.findByText('Signature removed.')).toBeInTheDocument();
    expect(await screen.findByText('No signature stored')).toBeInTheDocument();
    expect(state.deletes).toBe(1);
    expect(state.headers).toEqual(['clinic-a']);
  });

  it('reads again when there was nothing to remove (404)', async () => {
    const state = serve({ removeReply: () => errorBody(404, 'NOT_FOUND') });
    mine();
    await userEvent.click(await screen.findByRole('button', { name: 'Remove signature' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Remove signature',
      }),
    );
    await waitFor(() => {
      expect(state.reads).toBe(2);
    });
  });
});

describe('RemoveSignature: for someone who manages practitioners', () => {
  it('removes a doctor’s signature without ever reading it', async () => {
    const state = serve();
    renderWithProviders(
      <>
        <RemoveSignature profileId="pr1" name="Dr. Dan Doctor, MD" />
        <ToastRegion />
      </>,
    );
    expect(screen.queryByRole('img')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Remove signature' }));
    const ask = await screen.findByRole('alertdialog');
    expect(ask).toHaveTextContent('Remove the signature of Dr. Dan Doctor, MD?');
    await userEvent.click(within(ask).getByRole('button', { name: 'Remove signature' }));
    expect(await screen.findByText('Signature removed.')).toBeInTheDocument();
    expect(state.deletes).toBe(1);
    expect(state.reads).toBe(0);
  });

  it('says so when there was none to remove (404)', async () => {
    serve({ removeReply: () => errorBody(404, 'NOT_FOUND') });
    renderWithProviders(<RemoveSignature profileId="pr1" name="Dr. Dan Doctor, MD" />);
    await userEvent.click(screen.getByRole('button', { name: 'Remove signature' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Remove signature',
      }),
    );
    expect(await screen.findByText('No signature was stored.')).toBeInTheDocument();
  });
});
