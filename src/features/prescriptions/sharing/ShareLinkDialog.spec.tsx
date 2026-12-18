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

const LINK_PATH = `${API}/encounters/${ENCOUNTER_ID}/prescription/share-link`;
const NURSE = ['encounters.read', 'encounters.intake', 'patients.read'];
const URL_OF_LINK = 'http://localhost:5173/rx/AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCdE';
// 30 days after the signing: Jan 6, 2027 at 10:15 AM in Manila.
const LINK = {
  url: URL_OF_LINK,
  createdAt: '2026-12-07T02:15:00.000Z',
  expiresAt: '2027-01-06T02:15:00.000Z',
};

type Scope = BoundFunctions<typeof queries>;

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

/** The share link as the API keeps it: `active` changes with POST and DELETE. Counts every call. */
function serveLink({
  active = null,
  read,
  revoke,
}: {
  active?: typeof LINK | null;
  read?: () => Response;
  revoke?: () => Response;
} = {}) {
  let current = active;
  const calls: { method: string; tenant: string | null }[] = [];
  const note = (method: string, request: Request) => {
    calls.push({ method, tenant: request.headers.get('x-expected-tenant-id') });
  };
  server.use(
    http.get(LINK_PATH, ({ request }) => {
      note('GET', request);
      return read?.() ?? HttpResponse.json({ data: current });
    }),
    http.post(LINK_PATH, ({ request }) => {
      note('POST', request);
      current ??= LINK;
      return HttpResponse.json({ data: current }, { status: 201 });
    }),
    http.delete(LINK_PATH, ({ request }) => {
      note('DELETE', request);
      const refused = revoke?.();
      if (refused) return refused;
      current = null;
      return HttpResponse.json({ data: null });
    }),
  );
  return calls;
}

async function openDialog(user: ReturnType<typeof userEvent.setup>): Promise<Scope> {
  await user.click(await screen.findByRole('button', { name: 'Share link' }));
  return within(await screen.findByRole('dialog', { name: 'Share link for RX-000001' }));
}

afterEach(() => {
  sessionStore.set({ status: 'signed-out' });
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'share');
});

describe('ShareLinkDialog: a link that opens the prescription without signing in (10.20)', () => {
  it('reads the link only when the dialog opens', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    const calls = serveLink();
    const { container } = renderConsultationPage();
    await screen.findByRole('button', { name: 'Share link' });
    expect(calls).toEqual([]);
    await openDialog(user);
    await waitFor(() => {
      expect(calls).toEqual([{ method: 'GET', tenant: 'clinic-a' }]);
    });
    expect(await axe(container)).toHaveNoViolations();
  });

  it('creates the link only when asked, copies it, and shows until when it works', async () => {
    const user = userEvent.setup();
    const success = vi.spyOn(notify, 'success');
    signInWith(NURSE);
    serveConsultation(signed());
    const calls = serveLink();
    renderConsultationPage();
    const dialog = await openDialog(user);
    expect(
      await dialog.findByText(
        'There is no link yet. A link opens this prescription without signing in, for 30 days.',
      ),
    ).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Create and copy link' }));
    expect(await dialog.findByText('Link active until Jan 6, 2027')).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(URL_OF_LINK);
    expect(success).toHaveBeenCalledWith('Link copied.');
    expect(calls.map((call) => call.method)).toEqual(['GET', 'POST']);
    expect(calls[1]?.tenant).toBe('clinic-a');
    expect(dialog.getByRole('textbox', { name: 'Link' })).toHaveValue(URL_OF_LINK);
    expect(await axe(screen.getByRole('dialog'))).toHaveNoViolations();
  });

  it('copies the active link without making a new one', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    const calls = serveLink({ active: LINK });
    renderConsultationPage();
    const dialog = await openDialog(user);
    expect(await dialog.findByText('Link active until Jan 6, 2027')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Copy link' }));
    expect(await navigator.clipboard.readText()).toBe(URL_OF_LINK);
    expect(calls.map((call) => call.method)).toEqual(['GET']);
  });

  it('never puts the link in a toast, the page title or the address', async () => {
    const user = userEvent.setup();
    const success = vi.spyOn(notify, 'success');
    const info = vi.spyOn(notify, 'info');
    signInWith(NURSE);
    serveConsultation(signed());
    serveLink({ active: LINK });
    renderConsultationPage();
    const before = window.location.href;
    const dialog = await openDialog(user);
    await user.click(await dialog.findByRole('button', { name: 'Copy link' }));
    const said = [...success.mock.calls, ...info.mock.calls].flat().join(' ');
    expect(said).not.toContain('/rx/');
    expect(document.title).not.toContain('/rx/');
    expect(window.location.href).toBe(before);
  });

  it('says what to do when the link cannot be copied', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    serveLink({ active: LINK });
    renderConsultationPage();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('Denied'));
    const dialog = await openDialog(user);
    await user.click(await dialog.findByRole('button', { name: 'Copy link' }));
    expect(
      await dialog.findByText(
        'The link could not be copied. Select it in the Link field and copy it.',
      ),
    ).toBeInTheDocument();
  });

  it('sends the link through the share sheet where there is one', async () => {
    const user = userEvent.setup();
    const shared: ShareData[] = [];
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: (data: ShareData) => {
        shared.push(data);
        return Promise.resolve();
      },
    });
    signInWith(NURSE);
    serveConsultation(signed());
    serveLink({ active: LINK });
    renderConsultationPage();
    const dialog = await openDialog(user);
    await user.click(await dialog.findByRole('button', { name: 'Send link…' }));
    expect(shared).toEqual([{ url: URL_OF_LINK, title: 'Prescription RX-000001' }]);
  });

  it('shows no Send link where there is no share sheet', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    serveLink({ active: LINK });
    renderConsultationPage();
    const dialog = await openDialog(user);
    await dialog.findByRole('button', { name: 'Copy link' });
    expect(dialog.queryByRole('button', { name: 'Send link…' })).toBeNull();
  });

  it('revokes the link after asking, and then offers a new one', async () => {
    const user = userEvent.setup();
    const success = vi.spyOn(notify, 'success');
    signInWith(NURSE);
    serveConsultation(signed());
    const calls = serveLink({ active: LINK });
    renderConsultationPage();
    const dialog = await openDialog(user);
    await user.click(await dialog.findByRole('button', { name: 'Revoke link' }));
    const confirm = within(await screen.findByRole('alertdialog', { name: 'Revoke this link?' }));
    expect(
      confirm.getByText(
        'Anyone who has this link will no longer be able to open the prescription.',
        { exact: false },
      ),
    ).toBeInTheDocument();
    expect(calls.map((call) => call.method)).toEqual(['GET']);
    await user.click(confirm.getByRole('button', { name: 'Revoke link' }));
    expect(await dialog.findByRole('button', { name: 'Create and copy link' })).toBeInTheDocument();
    expect(success).toHaveBeenCalledWith('Link revoked.');
    expect(calls.map((call) => call.method)).toEqual(['GET', 'DELETE']);
    expect(calls[1]?.tenant).toBe('clinic-a');
  });

  it('reads the link again when it was already gone', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    const calls = serveLink({
      active: LINK,
      revoke: () => apiRefusal({ status: 404, code: 'NOT_FOUND' }),
    });
    renderConsultationPage();
    const dialog = await openDialog(user);
    await user.click(await dialog.findByRole('button', { name: 'Revoke link' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Revoke link' }),
    );
    await waitFor(() => {
      expect(calls.map((call) => call.method)).toEqual(['GET', 'DELETE', 'GET']);
    });
  });

  it('shows a failed read with a way to try again', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    let fail = true;
    const calls = serveLink({
      active: LINK,
      read: () =>
        fail
          ? apiRefusal({ status: 500, code: 'INTERNAL_ERROR' })
          : HttpResponse.json({ data: LINK }),
    });
    renderConsultationPage();
    const dialog = await openDialog(user);
    expect(await dialog.findByRole('alert')).toHaveTextContent('req-1');
    fail = false;
    await user.click(dialog.getByRole('button', { name: 'Try again' }));
    expect(await dialog.findByText('Link active until Jan 6, 2027')).toBeInTheDocument();
    expect(calls).toHaveLength(2);
  });

  it('keeps nothing once closed: opening again reads again', async () => {
    const user = userEvent.setup();
    signInWith(NURSE);
    serveConsultation(signed());
    const calls = serveLink({ active: LINK });
    renderConsultationPage();
    const dialog = await openDialog(user);
    await dialog.findByText('Link active until Jan 6, 2027');
    await user.click(dialog.getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.queryByText(URL_OF_LINK)).toBeNull();
    const again = await openDialog(user);
    await again.findByText('Link active until Jan 6, 2027');
    expect(calls.map((call) => call.method)).toEqual(['GET', 'GET']);
  });
});
