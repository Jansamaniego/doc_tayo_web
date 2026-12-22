import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import { server } from '@/test/msw/server.ts';
import { printDocument } from '@/test/prescription-print.ts';
import { released } from '@/test/released-languages.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { SharedPrescriptionPage } from './SharedPrescriptionPage.tsx';

vi.mock('@/i18n/locale.ts', async (importOriginal) =>
  (await import('@/test/released-languages.ts')).releasingLanguages(await importOriginal()),
);

const EXPIRY_IN_RUNNER_ZONE: Record<string, string> = {
  'America/New_York': 'Jan 5, 2027, 9:15 PM GMT-5',
  'Asia/Manila': 'Jan 6, 2027, 10:15 AM GMT+8',
};

const API = 'http://localhost:3000/api/v1';
const TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCdE';
const NOT_VALID = 'This link is not valid. Ask the clinic for a new one.';

interface Seen {
  path: string;
  authorization: string | null;
  tenant: string | null;
}

/** The shared prescription (or `answer`), and its PDF; every request is noted. */
function serveShared(answer?: () => Response) {
  const seen: Seen[] = [];
  const note = (request: Request) => {
    seen.push({
      path: new URL(request.url).pathname,
      authorization: request.headers.get('authorization'),
      tenant: request.headers.get('x-expected-tenant-id'),
    });
  };
  server.use(
    http.get(`${API}/public/prescriptions/:token`, ({ request }) => {
      note(request);
      return (
        answer?.() ??
        HttpResponse.json({
          data: {
            status: 'valid',
            expiresAt: '2027-01-06T02:15:00.000Z',
            prescription: printDocument({ verificationUrl: `http://localhost:5173/rx/${TOKEN}` }),
          },
        })
      );
    }),
    http.get(`${API}/public/prescriptions/:token/pdf`, ({ request }) => {
      note(request);
      return new HttpResponse(new Blob(['%PDF-1.7'], { type: 'application/pdf' }), {
        headers: { 'Content-Type': 'application/pdf' },
      });
    }),
  );
  return seen;
}

const refusal = (status: number, code: string) =>
  HttpResponse.json(
    { error: { status, code, message: 'Refused.', requestId: 'req-1', details: [] } },
    { status, headers: status === 429 ? { 'Retry-After': '60' } : {} },
  );

let saved: { url: string; download: string }[] = [];

beforeEach(() => {
  saved = [];
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: () => 'blob:test/1' });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => undefined });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push({ url: this.href, download: this.download });
  });
});

afterEach(() => {
  sessionStore.set({ status: 'signed-out' });
  vi.restoreAllMocks();
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('SharedPrescriptionPage: a prescription opened from its link, signed out (10.21)', () => {
  // plans/16-filipino.md Q83: the patient chooses the language here too (kept on that device); it is
  // not printed.
  it('offers the language once Filipino is released, and leaves it off the printout', async () => {
    serveShared();
    const { unmount } = renderWithProviders(<SharedPrescriptionPage token={TOKEN} />);
    await screen.findByRole('heading', { level: 1, name: 'Prescription RX-000123' });
    expect(screen.queryByRole('combobox', { name: 'Language · Wika' })).not.toBeInTheDocument();
    unmount();
    released.value = ['en', 'fil'];
    renderWithProviders(<SharedPrescriptionPage token={TOKEN} />);
    await screen.findByRole('heading', { level: 1, name: 'Prescription RX-000123' });
    const language = screen.getByRole('combobox', { name: 'Language · Wika' });
    expect(language.closest('.print\\:hidden')).not.toBeNull();
    released.value = ['en'];
  });

  it('shows who issued it, the prescription and until when the link works', async () => {
    const seen = serveShared();
    const { container } = renderWithProviders(<SharedPrescriptionPage token={TOKEN} />);
    expect(
      await screen.findByText('Verified: issued by Sunrise Clinic on Dec 7, 2026'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Prescription RX-000123' }),
    ).toBeInTheDocument();
    // A phone must not break the number at its hyphen.
    expect(within(screen.getByRole('heading', { level: 1 })).getByText('RX-000123')).toHaveClass(
      'whitespace-nowrap',
    );
    expect(screen.getByRole('region', { name: 'Prescription sheet' })).toBeInTheDocument();
    // The answer has no time zone: the device's, named. The runner is New York, or Manila in CI's second pass.
    const expiry = EXPIRY_IN_RUNNER_ZONE[Intl.DateTimeFormat().resolvedOptions().timeZone];
    expect(expiry).toBeDefined();
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === 'P' &&
          element.textContent === `This link works until ${String(expiry)}.`,
      ),
    ).toBeInTheDocument();
    // Nor split the time from its AM/PM.
    expect(screen.getByText(String(expiry))).toHaveClass('whitespace-nowrap');
    expect(seen).toEqual([
      { path: `/api/v1/public/prescriptions/${TOKEN}`, authorization: null, tenant: null },
    ]);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('sends neither a staff session’s token nor its clinic', async () => {
    sessionStore.set({
      status: 'signed-in',
      user: { id: 'me', email: 'me@example.com', fullName: 'Me' },
      memberships: [],
      activeTenantId: 'clinic-a',
      permissions: ['encounters.read'],
      platformRole: 'none',
      practitionerProfileId: null,
      membershipId: null,
    });
    const seen = serveShared();
    renderWithProviders(<SharedPrescriptionPage token={TOKEN} />);
    await screen.findByText(/^Verified:/);
    expect(seen[0]?.tenant).toBeNull();
  });

  it('keeps the link out of the title, and asks for no referrer and no indexing while shown', async () => {
    serveShared();
    const { unmount } = renderWithProviders(<SharedPrescriptionPage token={TOKEN} />);
    await screen.findByText(/^Verified:/);
    expect(document.title).toBe('Prescription');
    expect(document.head.querySelector('meta[name="referrer"]')).toHaveAttribute(
      'content',
      'no-referrer',
    );
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex',
    );
    unmount();
    expect(document.head.querySelector('meta[name="referrer"]')).toBeNull();
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });

  it.each([
    ['unknown, expired, revoked or voided', 404, 'NOT_FOUND'],
    ['a malformed token', 400, 'VALIDATION_FAILED'],
  ])(
    'says one thing for every refusal (%s), and does not ask again',
    async (_case, status, code) => {
      const seen = serveShared(() => refusal(status, code));
      renderWithProviders(<SharedPrescriptionPage token={TOKEN} />);
      expect(await screen.findByText(NOT_VALID)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Download PDF' })).toBeNull();
      expect(seen).toHaveLength(1);
    },
  );

  it('asks to wait after too many tries', async () => {
    serveShared(() => refusal(429, 'RATE_LIMITED'));
    renderWithProviders(<SharedPrescriptionPage token={TOKEN} />);
    expect(
      await screen.findByText('Too many tries. Wait a minute and try again.'),
    ).toBeInTheDocument();
  });

  it('offers to try again when the server failed', async () => {
    const user = userEvent.setup();
    let fail = true;
    const seen = serveShared(() =>
      fail
        ? refusal(500, 'INTERNAL_ERROR')
        : HttpResponse.json({
            data: {
              status: 'valid',
              expiresAt: '2027-01-06T02:15:00.000Z',
              prescription: printDocument(),
            },
          }),
    );
    renderWithProviders(<SharedPrescriptionPage token={TOKEN} />);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(seen).toHaveLength(1);
    fail = false;
    await user.click(retry);
    expect(await screen.findByText(/^Verified:/)).toBeInTheDocument();
    expect(seen).toHaveLength(2);
  });

  it('downloads the PDF only when asked, named after the number', async () => {
    const user = userEvent.setup();
    const seen = serveShared();
    renderWithProviders(<SharedPrescriptionPage token={TOKEN} />);
    await user.click(await screen.findByRole('button', { name: 'Download PDF' }));
    await waitFor(() => {
      expect(saved).toEqual([{ url: 'blob:test/1', download: 'RX-000123.pdf' }]);
    });
    expect(seen.map((entry) => entry.path)).toEqual([
      `/api/v1/public/prescriptions/${TOKEN}`,
      `/api/v1/public/prescriptions/${TOKEN}/pdf`,
    ]);
    expect(seen[1]?.authorization).toBeNull();
  });

  it('prints with the browser’s print dialog', async () => {
    const user = userEvent.setup();
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    serveShared();
    renderWithProviders(<SharedPrescriptionPage token={TOKEN} />);
    await user.click(await screen.findByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalledOnce();
  });
});
